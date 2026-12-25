import { env } from "cloudflare:workers";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { toWav } from "@/client/voice/wav.ts";
import { z } from "zod";

import {
  onlyJson,
  parseEvents,
  raced,
  readTranscript,
  transcribe,
  repaired,
  streamReply,
  structured,
  withQuoteRule,
} from "@/worker/lib/ai.ts";
import { endpoint } from "@/worker/lib/ai-endpoint.ts";

import { aiSettings } from "../scripts/lib/ai-settings.mjs";
import { signedInUser } from "./helpers.ts";

const secrets = vi.hoisted(() => ({ key: "" }));
const events = vi.hoisted(() => [] as { properties: Record<string, unknown> }[]);
vi.mock("@/worker/lib/posthog.ts", async (original) => ({
  ...(await original<typeof import("@/worker/lib/posthog.ts")>()),
  posthog: () => ({ captureAi: (event: (typeof events)[number]) => events.push(event) }),
}));
vi.mock("@/worker/lib/secrets.ts", async (original) => {
  const real = await original<typeof import("@/worker/lib/secrets.ts")>();
  return {
    ...real,
    secret: (name: Parameters<typeof real.secret>[0]) =>
      name === "AI_API_KEY" ? secrets.key : real.secret(name),
  };
});

const segment = (text: string, silence = 0.01, confidence = -0.2) => ({
  text,
  no_speech_prob: silence,
  avg_logprob: confidence,
  words: [{ start: 0.4, end: 2.9 }],
});

describe("a slow answer", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());
  const after = (seconds: number, value: string, fails = false) =>
    new Promise<string>((resolve, reject) => {
      setTimeout(() => (fails ? reject(new Error(value)) : resolve(value)), seconds * 1000);
    });
  const race = async (...tries: Parameters<typeof after>[]) => {
    let started = 0;
    const from = Date.now();
    const answer = raced(() => after(...tries[started++]!)).then(
      (value) => ({ value, started, seconds: (Date.now() - from) / 1000 }),
      (error: Error) => ({ value: error.message, started, seconds: (Date.now() - from) / 1000 }),
    );
    await vi.runAllTimersAsync();
    return answer;
  };

  it("is asked for once more, and the first one there wins", async () => {
    expect(await race([5, "quick"])).toEqual({ value: "quick", started: 1, seconds: 5 });
    expect(await race([40, "slow"], [6, "second"])).toEqual({
      value: "second",
      started: 2,
      seconds: 14,
    });
    expect(await race([10, "slow"], [6, "second"])).toMatchObject({ value: "slow", seconds: 10 });
    expect(await race([40, "slow"], [40, "too"], [3, "third"])).toEqual({
      value: "third",
      started: 3,
      seconds: 19,
    });
  });

  it("only fails once nobody is left", async () => {
    expect(await race([1, "refused", true])).toEqual({ value: "refused", started: 1, seconds: 1 });
    expect(await race([9, "broke", true], [6, "second"])).toMatchObject({ value: "second" });
    expect(await race([9, "broke", true], [6, "too", true])).toMatchObject({ value: "too" });
    expect(await race([9, "broke", true], [40, "slow"], [2, "third"])).toMatchObject({
      value: "third",
      seconds: 18,
    });
  });
});

describe("quotes in explanations", () => {
  it("asks for single quotes, once, in the instructions", () => {
    const [system, user] = withQuoteRule([
      { role: "system", content: "Explain." },
      { role: "user", content: "Hallo" },
    ]);
    expect(system!.content).toContain("Never use double quotes");
    expect(user!.content).toBe("Hallo");
  });
});

describe("what Whisper hears", () => {
  it("keeps the learner's mistakes and measures the speaking time", () => {
    expect(readTranscript({ segments: [segment(" weil ich habe  keine Zeit. ")] })).toEqual({
      text: "weil ich habe keine Zeit.",
      seconds: 2.5,
    });
  });

  it("hears nothing in silence, noise and phantom subtitles", () => {
    expect(readTranscript({ segments: [segment("Vielen Dank.", 0.9, -1.1)] }).text).toBe("");
    expect(
      readTranscript({ segments: [segment("Untertitel der Amara.org-Community", 0.4)] }).text,
    ).toBe("");
    expect(readTranscript({ segments: [segment("...")] }).text).toBe("");
    expect(readTranscript({}).text).toBe("");
  });

  it("believes a clear thank you", () => {
    expect(readTranscript({ segments: [segment("Vielen Dank.")] }).text).toBe("Vielen Dank.");
  });
});

describe("what the model sends", () => {
  it("reads a stream that is cut in the middle of an event", async () => {
    const chunks = [
      'data: {"choices":[{"delta":{"content":"Guten"}}]}\n\nda',
      'ta: {"choices":[{"delta":{"con',
      'tent":" Tag"}}]}\n\ndata: {"choices":[],"usage":{"prompt_tokens":3}}\n\ndata: [DONE]',
    ];
    const usage: unknown[] = [];
    const stream = new ReadableStream<string>({
      start(c) {
        for (const chunk of chunks) c.enqueue(chunk);
        c.close();
      },
    }).pipeThrough(parseEvents((event) => event.usage && usage.push(event.usage)));
    expect((await Array.fromAsync(stream)).join("")).toBe("Guten Tag");
    expect(usage).toEqual([{ prompt_tokens: 3 }]);
  });

  it("drops a stray n after a line break and nothing else", () => {
    const read = (text: string) => (JSON.parse(repaired(text)) as { m: string }).m;
    expect(read('{"m":"Liebe Anna,\\n\\nn wie geht es dir?"}')).toBe(
      "Liebe Anna,\n\nwie geht es dir?",
    );
    expect(read('{"m":"Hallo,\\n\\nnein, danke.\\nnur so"}')).toBe(
      "Hallo,\n\nnein, danke.\nnur so",
    );
  });
});

describe("where model calls go", () => {
  const to = (AI_BASE_URL: string, key = "", ACCOUNT_ID = "ours") =>
    endpoint({ AI_BASE_URL, ACCOUNT_ID, APP_NAME: "app", APP_ENV: "test" }, key);
  const gateway = "https://gateway.ai.cloudflare.com/v1";
  const names = (headers: Record<string, string>) => Object.keys(headers).sort();

  it("adds the path, with or without a slash at the end", () => {
    const url = "https://ai.example.com/v1/chat/completions";
    expect(to("https://ai.example.com/v1").url).toBe(url);
    expect(to("https://ai.example.com/v1/").url).toBe(url);
    expect(to("http://localhost:1234/v1//").url).toBe("http://localhost:1234/v1/chat/completions");
  });

  it("sends the key as a bearer token, and no header without one", () => {
    expect(to("https://ai.example.com/v1", "k-1")).toEqual({
      url: "https://ai.example.com/v1/chat/completions",
      headers: { authorization: "Bearer k-1", "content-type": "application/json" },
      binding: false,
    });
    expect(names(to("https://ai.example.com/v1").headers)).toEqual(["content-type"]);
  });

  it("reaches a gateway of our own account through the binding, unlogged", () => {
    expect(to(`${gateway}/ours/main/some-provider/`)).toEqual({
      url: "https://workers-binding.ai/ai-gateway/gateways/main/some-provider/chat/completions",
      headers: {
        "content-type": "application/json",
        "cf-aig-collect-log": "false",
        "cf-aig-no-wholesale": "true",
        "cf-aig-metadata": '{"app":"app","environment":"test"}',
      },
      binding: true,
    });
  });

  it("reaches every other gateway through the internet, with the key in the gateway's header", () => {
    for (const [base, account] of [
      [`${gateway}/theirs/main/some-provider`, "ours"],
      [`${gateway}/ours/main/some-provider`, "ours"],
      [`${gateway}/ours/main/some-provider`, ""],
    ] as const) {
      const { url, headers, binding } = to(base, "k-1", account);
      expect(binding).toBe(false);
      expect(url).toBe(`${base}/chat/completions`);
      expect(headers).toMatchObject({
        "cf-aig-authorization": "Bearer k-1",
        "cf-aig-collect-log": "false",
      });
      expect(headers).not.toHaveProperty("authorization");
    }
    const theirs = to(`${gateway}/theirs/main/some-provider`);
    expect(theirs.binding).toBe(false);
    expect(theirs.headers).not.toHaveProperty("cf-aig-authorization");
  });

  it("isn't fooled by a host that only looks like the gateway", () => {
    const { binding, headers } = to("https://gateway.ai.cloudflare.com.example.com/v1/ours/a/b");
    expect(binding).toBe(false);
    expect(names(headers)).toEqual(["content-type"]);
  });
});

describe("the model's settings", () => {
  const read = (AI_BASE_URL: string, AI_OPTIONS?: unknown) =>
    aiSettings({ AI_BASE_URL, AI_MODEL: "some-model", AI_OPTIONS });

  it("are empty by default", () => {
    expect(aiSettings({})).toEqual({
      AI_BASE_URL: "",
      AI_MODEL: "",
      AI_OPTIONS: { quick: {}, careful: {} },
    });
  });

  it("can come from the environment, to compare models", () => {
    const variables = { AI_MODEL: "other", AI_OPTIONS: '{"careful":{"effort":"high"}}' };
    expect(aiSettings({ AI_BASE_URL: "https://a.example/v1", AI_MODEL: "one" }, variables)).toEqual(
      {
        AI_BASE_URL: "https://a.example/v1",
        AI_MODEL: "other",
        AI_OPTIONS: { quick: {}, careful: { effort: "high" } },
      },
    );
    expect(() => aiSettings({}, { AI_OPTIONS: "{" })).toThrow("isn't valid JSON");
  });

  it("need https, except on this machine", () => {
    for (const base of [
      "https://a.example/v1",
      "http://localhost:1234/v1",
      "http://127.0.0.1:1/v1",
      "http://[::1]:1/v1",
    ]) {
      expect(read(base).AI_BASE_URL).toBe(base);
    }
    expect(() => read("http://a.example/v1")).toThrow("https://");
    expect(() => read("http://localhost.example.com/v1")).toThrow("https://");
    expect(() => read("ftp://localhost/v1")).toThrow("https://");
    expect(() => read("a.example/v1")).toThrow("isn't a web address");
  });

  it("take no key, no query and no full path in the address, and don't repeat it", () => {
    for (const base of [
      "https://me:hidden@a.example/v1",
      "https://a.example/v1?key=hidden",
      "https://a.example/hidden/chat/completions",
    ]) {
      expect(() => read(base)).toThrow(/^AI_BASE_URL (?!.*hidden)/);
    }
  });

  it("say what's wrong with the options", () => {
    const base = "https://a.example/v1";
    expect(() => read(base, [])).toThrow("AI_OPTIONS has to be");
    expect(() => read(base, { slow: {} })).toThrow('not "slow"');
    expect(() => read(base, { quick: true })).toThrow("AI_OPTIONS.quick has to be an object");
    expect(() => read(base, { careful: { model: "x" } })).toThrow('can\'t set "model"');
  });

  it("don't lose the model of an older deployment.json without a word", () => {
    expect(() => aiSettings({ AI_GATEWAY: "main", AI_MODEL: "a/b" })).toThrow("AI_BASE_URL");
    expect(aiSettings({ AI_GATEWAY: "main" }).AI_MODEL).toBe("");
  });
});

describe("which model answers", () => {
  const { ACCOUNT_ID, AI, AI_BASE_URL, AI_MODE, AI_MODEL, AI_OPTIONS } = env;
  const before = { ACCOUNT_ID, AI, AI_BASE_URL, AI_MODE, AI_MODEL, AI_OPTIONS };
  const call = {
    userId: "",
    purpose: "review",
    messages: [{ role: "system" as const, content: "Say hello." }],
    maxTokens: 100,
  };
  const answer = (content: string) => ({ choices: [{ message: { content } }] });
  /** Stands in for the endpoint and Workers AI, and notes who was asked. */
  function models(
    provider: (signal: AbortSignal) => Response | Promise<Response>,
    backup: unknown = answer('{"word":"backup"}'),
  ) {
    const asked: string[] = [];
    const bodies: Record<string, unknown>[] = [];
    const requests: { url: string; init: RequestInit }[] = [];
    const asks = (who: string) => async (url: string, init: RequestInit) => {
      asked.push(who);
      requests.push({ url, init });
      bodies.push(JSON.parse(init.body as string) as Record<string, unknown>);
      return provider(init.signal!);
    };
    vi.stubGlobal("fetch", asks("provider"));
    Object.assign(env, {
      AI_MODE: "live",
      ACCOUNT_ID: "ours",
      AI_BASE_URL: "https://ai.example.com/v1",
      AI_MODEL: "maker/some-model",
      AI_OPTIONS: { quick: {}, careful: {} },
      AI: {
        fetch: asks("binding"),
        run: () => {
          asked.push("backup");
          return Promise.resolve(backup);
        },
      },
    });
    return { asked, bodies, requests };
  }
  // Every call is counted against somebody's day
  beforeEach(async () => {
    call.userId = (await signedInUser()).user.id;
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    secrets.key = "";
    Object.assign(env, before);
  });
  const word = z.object({ word: z.string() });

  it("takes the JSON out of whatever is around it", () => {
    expect(onlyJson('```json\n{"a":{"b":1}}\n```')).toBe('{"a":{"b":1}}');
    expect(onlyJson('<think>{"no":1}</think>{"a":1}')).toBe('{"a":1}');
    expect(onlyJson("sorry")).toBe("sorry");
  });

  it("sends nothing but OpenAI's own fields by default", async () => {
    const { asked, bodies, requests } = models(() => Response.json(answer('{"word":"provider"}')));
    expect(await structured({ ...call, schema: word })).toEqual({ word: "provider" });
    await structured({ ...call, schema: word, careful: true });
    expect(asked).toEqual(["provider", "provider"]);
    for (const body of bodies) {
      expect(Object.keys(body).sort()).toEqual([
        "max_completion_tokens",
        "messages",
        "model",
        "response_format",
        "temperature",
      ]);
      expect(body.model).toBe("maker/some-model");
    }
    expect(requests[0]!.url).toBe("https://ai.example.com/v1/chat/completions");
  });

  it("adds the options for quick and for careful calls", async () => {
    const { bodies } = models(() => Response.json(answer('{"word":"provider"}')));
    Object.assign(env, {
      AI_OPTIONS: { quick: { think: false }, careful: { think: true, temperature: 1 } },
    });
    await structured({ ...call, schema: word });
    await structured({ ...call, schema: word, careful: true });
    expect(bodies[0]).toMatchObject({ think: false, temperature: 0.2 });
    expect(bodies[1]).toMatchObject({ think: true, temperature: 1 });
  });

  it("asks our own gateway through the binding, and with a key through the internet", async () => {
    const { asked, requests } = models(() => Response.json(answer('{"word":"provider"}')));
    const base = "https://gateway.ai.cloudflare.com/v1/ours/main/some-provider";
    Object.assign(env, { AI_BASE_URL: base });
    await structured({ ...call, schema: word });
    secrets.key = "k-1";
    await structured({ ...call, schema: word });
    expect(asked).toEqual(["binding", "provider"]);
    expect(requests[1]!.url).toBe(`${base}/chat/completions`);
  });

  it.each(["AI_BASE_URL", "AI_MODEL"])("leaves it all to Workers AI without %s", async (name) => {
    const { asked } = models(() => Response.json(answer('{"word":"provider"}')));
    Object.assign(env, { [name]: "" });
    expect(await structured({ ...call, schema: word })).toEqual({ word: "backup" });
    expect(asked).toEqual(["backup"]);
  });

  it("doesn't follow a redirect", async () => {
    const { asked, requests } = models(
      () => new Response(null, { status: 307, headers: { location: "https://else.example" } }),
    );
    expect(await structured({ ...call, schema: word })).toEqual({ word: "backup" });
    expect(asked).toEqual(["provider", "provider", "backup"]);
    expect(requests[0]!.init.redirect).toBe("manual");
  });

  it("doesn't tell analytics whose model it is", async () => {
    models(() => Response.json(answer('{"word":"provider"}')));
    events.length = 0;
    await structured({ ...call, schema: word });
    expect(events.map((e) => [e.properties.$ai_provider, e.properties.$ai_model])).toEqual([
      ["custom", "custom"],
    ]);
    expect(JSON.stringify(events)).not.toMatch(/example\.com|some-model|Say hello/);
  });

  it("logs neither the key, nor the address, the model or the answer", async () => {
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    secrets.key = "sk-hidden";
    const message = "sk-hidden ai.example.com some-model Ich heiße Anna";
    for (const respond of [
      () => Response.json({ error: { code: "sk-hidden", message } }, { status: 401 }),
      () => Response.json({ error: { code: "bad_model", message } }, { status: 404 }),
      () => new Response(message),
      () => {
        throw new TypeError(message);
      },
    ]) {
      models(respond);
      expect(await structured({ ...call, schema: word })).toEqual({ word: "backup" });
    }
    expect(new Set(logged.mock.calls.map((line) => line.join(" ")))).toEqual(
      new Set([
        "Model call failed The model answered 401",
        "Model call failed The model answered 404 bad_model",
        "Model call failed The model's answer can't be read (SyntaxError)",
        "Model call failed The model can't be reached (TypeError)",
      ]),
    );
  });

  it.each(["broken", '{"word":42}'])("waits for the other answer after %s", async (bad) => {
    vi.useFakeTimers();
    const first = Promise.withResolvers<Response>();
    const second = Promise.withResolvers<Response>();
    const started = Promise.withResolvers<void>();
    const { asked } = models(() => {
      if (asked.length === 1) {
        started.resolve();
        return first.promise;
      }
      first.resolve(Response.json(answer(bad)));
      return second.promise;
    });
    const result = structured({ ...call, schema: word, careful: true });
    await started.promise;
    await vi.advanceTimersByTimeAsync(12_000);
    second.resolve(Response.json(answer('{"word":"valid"}')));
    expect(await result).toEqual({ word: "valid" });
    expect(asked).toEqual(["provider", "provider"]);
  });

  it("cancels the slower request and counts both", async () => {
    vi.useFakeTimers();
    const signals: AbortSignal[] = [];
    const started = Promise.withResolvers<void>();
    models((signal) => {
      signals.push(signal);
      if (signals.length === 2) return Response.json(answer('{"word":"quick"}'));
      started.resolve();
      return new Promise<Response>((_, reject) => {
        signal.addEventListener("abort", () => reject(signal.reason));
      });
    });
    const result = structured({ ...call, schema: word, careful: true });
    await started.promise;
    await vi.advanceTimersByTimeAsync(12_000);
    expect(await result).toEqual({ word: "quick" });
    expect(signals.map((s) => s.aborted)).toEqual([true, false]);
    expect(
      await env.DB.prepare("SELECT count FROM usage WHERE user_id = ? AND kind = 'call'")
        .bind(call.userId)
        .first("count"),
    ).toBe(2);
  });

  it("doesn't use up more than three tries and the backup on one question", async () => {
    vi.useFakeTimers();
    const { asked } = models(
      () =>
        new Promise((done) => {
          setTimeout(() => done(Response.json(answer('{"word":42}'))), 17_000);
        }) as unknown as Response,
    );
    const result = structured({ ...call, schema: word, careful: true });
    for (let i = 0; i < 80; i++) await vi.advanceTimersByTimeAsync(1000);
    expect(await result).toEqual({ word: "backup" });
    expect(asked).toEqual(["provider", "provider", "provider", "backup"]);
  });

  it("falls back to the backup when the provider is down", async () => {
    const { asked } = models(() => new Response("no credits", { status: 402 }));
    expect(await structured({ ...call, schema: word })).toEqual({ word: "backup" });
    expect(asked).toEqual(["provider", "provider", "backup"]);
  });

  it("says that typing still works when only listening is used up", async () => {
    models(() => Response.json(answer('{"word":"provider"}')));
    Object.assign(env.AI, {
      run: () => Promise.reject(new Error("4006: you have used up your daily free allocation")),
    });
    const noise = toWav(new Float32Array(16_000).fill(0.2));
    await expect(transcribe(call.userId, await noise.arrayBuffer())).rejects.toMatchObject({
      status: 503,
      code: "speech_exhausted",
    });
    expect(await structured({ ...call, schema: word })).toEqual({ word: "provider" });
  });

  it("falls back in the middle of a conversation too", async () => {
    const reply = new Response('data: {"response":"Guten Tag."}\n\n').body;
    const { asked } = models(() => new Response("down", { status: 500 }), reply);
    let text = "";
    for await (const part of await streamReply(call)) text += part;
    expect(text).toBe("Guten Tag.");
    expect(asked).toEqual(["provider", "backup"]);
  });
});
