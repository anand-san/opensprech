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

import { signedInUser } from "./helpers.ts";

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

describe("which model answers", () => {
  const before = { ai: env.AI, mode: env.AI_MODE, model: env.AI_MODEL };
  const call = {
    userId: "",
    purpose: "review",
    messages: [{ role: "system" as const, content: "Say hello." }],
    maxTokens: 100,
  };
  const answer = (content: string) => ({ choices: [{ message: { content } }] });
  /** Stands in for the gateway and Workers AI, and notes who was asked. */
  function models(
    provider: (signal: AbortSignal) => Response | Promise<Response>,
    backup: unknown = answer('{"word":"backup"}'),
  ) {
    const asked: string[] = [];
    const bodies: Record<string, unknown>[] = [];
    Object.assign(env, {
      AI_MODE: "live",
      AI_MODEL: "some-provider/some-model",
      AI: {
        fetch: (_url: string, init: RequestInit) => {
          asked.push("provider");
          bodies.push(JSON.parse(init.body as string) as Record<string, unknown>);
          return Promise.resolve(provider(init.signal!));
        },
        run: () => {
          asked.push("backup");
          return Promise.resolve(backup);
        },
      },
    });
    return { asked, bodies };
  }
  // Every call is counted against somebody's day
  beforeEach(async () => {
    call.userId = (await signedInUser()).user.id;
  });
  afterEach(() => {
    vi.useRealTimers();
    Object.assign(env, { AI: before.ai, AI_MODE: before.mode, AI_MODEL: before.model });
  });
  const word = z.object({ word: z.string() });

  it("takes the JSON out of whatever is around it", () => {
    expect(onlyJson('```json\n{"a":{"b":1}}\n```')).toBe('{"a":{"b":1}}');
    expect(onlyJson('<think>{"no":1}</think>{"a":1}')).toBe('{"a":1}');
    expect(onlyJson("sorry")).toBe("sorry");
  });

  it("asks the provider, and lets it think only when told to", async () => {
    const { asked, bodies } = models(() => Response.json(answer('{"word":"provider"}')));
    expect(await structured({ ...call, schema: word })).toEqual({ word: "provider" });
    await structured({ ...call, schema: word, careful: true });
    expect(asked).toEqual(["provider", "provider"]);
    expect(bodies.map((body) => body.thinking)).toEqual([
      { type: "disabled" },
      { type: "adaptive" },
    ]);
    expect(bodies[0]?.model).toBe("some-model");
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
