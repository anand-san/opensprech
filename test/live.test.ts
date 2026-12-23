import { env } from "cloudflare:workers";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

import type { LiveAnswer, Talk, Today } from "@/shared/api.ts";
import { GUEST_LIVE_MINUTES, LIVE_MINUTES_A_DAY, PLANS } from "@/shared/plans.ts";
import worker from "@/worker/index.ts";
import { assistantFor, settleOld } from "@/worker/lib/live.ts";
import { SCENE_BY_ID } from "@/worker/lib/scenes.ts";
import { fakeVapi, publicToken, realVapi } from "@/worker/lib/vapi.ts";

import { api, post, setPlan, signedInUser } from "./helpers.ts";

const json = async <T>(response: Response | Promise<Response>) =>
  (await (await response).json()) as T;
const SCENE = { kind: "scene", sceneId: "hausverwaltung-heizung-kalt", pace: "patient" };
const startTalk = (headers: Headers, body: unknown = SCENE) =>
  json<Talk>(api("/api/talks", post(body, headers)));
const goLive = (headers: Headers, id: string) =>
  json<LiveAnswer>(api(`/api/talks/${id}/live`, post({}, headers)));
const put = (body: unknown, headers: Headers): RequestInit => ({
  ...post(body, headers),
  method: "PUT",
});
const calls = async (userId: string) =>
  (
    await env.DB.prepare("SELECT * FROM live_call WHERE user_id = ? ORDER BY started_at")
      .bind(userId)
      .all<{ id: string; seconds: number; cost: number | null; settled_at: string | null }>()
  ).results;
/** As if they had used this many minutes already. */
const spend = (userId: string | null, minutes: number, started = new Date(), guest = 0) =>
  env.DB.prepare(
    "INSERT INTO live_call (id, user_id, guest, period, started_at, seconds, settled_at) VALUES (?, ?, ?, ?, ?, ?, 'x')",
  )
    .bind(
      crypto.randomUUID(),
      userId,
      guest,
      new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin" }).format(started).slice(0, 7),
      started.toISOString(),
      minutes * 60,
    )
    .run();

const FREE = PLANS.free.liveMinutes;

// The daily budget is everybody's, so every test starts a new day
beforeEach(async () => {
  await signedInUser();
  await env.DB.prepare("DELETE FROM live_call").run();
});
afterEach(() => vi.restoreAllMocks());

describe("a live call", () => {
  it("starts, writes down what was said, and ends in a review", async () => {
    const { user, headers } = await signedInUser();
    const talk = await startTalk(headers);
    // The month has more, but no single call lasts longer
    expect(talk.live).toBe(10);
    const answer = await goLive(headers, talk.id);
    expect(answer).toMatchObject({ url: "fake:", seconds: 600 });

    const turns = [
      {
        position: 0,
        role: "partner",
        text: "Hausverwaltung Berger.",
        seconds: null,
        thinking: null,
      },
      { position: 1, role: "learner", text: "Ich rufe an,", seconds: 1, thinking: 2 },
    ];
    expect((await api(`/api/talks/${talk.id}/turns`, put({ turns }, headers))).status).toBe(204);
    // The sentence went on: the same turn again, longer
    const whole = "Ich rufe an, weil meine Heizung ist kaputt seit drei Tage.";
    await api(
      `/api/talks/${talk.id}/turns`,
      put({ turns: [{ ...turns[1], text: whole, seconds: 6 }] }, headers),
    );
    const done = await json<Talk>(api(`/api/talks/${talk.id}/finish`, post({}, headers)));
    expect(done.turns.map((t) => t.text)).toEqual(["Hausverwaltung Berger.", whole]);
    expect(done.status).toBe("done");
    expect(done.review?.corrections.length).toBeGreaterThan(0);
    expect(done.metrics).toMatchObject({ pace: 110, thinking: 2 });

    // Only the 42 seconds it really took are used up
    await vi.waitFor(async () => {
      expect(await calls(user.id)).toMatchObject([{ seconds: 42, cost: 0.06 }]);
    });
    const today = await json<Today>(api("/api/today", { headers }));
    expect(today.live).toEqual({ used: 1, limit: FREE, per: "month" });
  });

  it("carries on after a reload, and the old call gives its minutes back", async () => {
    const { user, headers } = await signedInUser();
    const talk = await startTalk(headers);
    await spend(user.id, FREE - 10);
    await goLive(headers, talk.id);
    const again = await goLive(headers, talk.id);
    // The last 10 minutes of the month, less the 42 seconds of the first call
    expect(again).toMatchObject({ url: "fake:", seconds: 558 });
    expect((await calls(user.id)).map((c) => c.settled_at !== null)).toEqual([true, true, false]);
  });

  it("is for the owner of the conversation, while it lasts", async () => {
    const [{ headers }, stranger] = [await signedInUser(), await signedInUser()];
    const talk = await startTalk(headers);
    const turns = [{ position: 0, role: "learner", text: "Hallo", seconds: null, thinking: null }];
    expect((await api(`/api/talks/${talk.id}/live`, post({}))).status).toBe(401);
    expect((await api(`/api/talks/${talk.id}/live`, post({}, stranger.headers))).status).toBe(404);
    expect((await api(`/api/talks/${talk.id}/turns`, put({ turns }, headers))).status).toBe(409);
    await goLive(headers, talk.id);
    expect(
      (await api(`/api/talks/${talk.id}/turns`, put({ turns }, stranger.headers))).status,
    ).toBe(404);
    expect((await api(`/api/talks/${talk.id}/turns`, put({ turns: [] }, headers))).status).toBe(
      400,
    );
    expect((await api(`/api/talks/${talk.id}/live`, post({ patience: 90 }, headers))).status).toBe(
      400,
    );
    await api(`/api/talks/${talk.id}/finish`, post({}, headers));
    expect((await api(`/api/talks/${talk.id}/live`, post({}, headers))).status).toBe(409);
    expect((await api(`/api/talks/${talk.id}/turns`, put({ turns }, headers))).status).toBe(409);
  });

  it("leaves talks given in one go to the button", async () => {
    const { headers } = await signedInUser();
    const talk = await startTalk(headers, {
      kind: "exam",
      ...(await monologue()),
    });
    expect(talk.live).toBeNull();
    expect(await goLive(headers, talk.id)).toEqual({ url: null, reason: "off" });
  });
});

async function monologue() {
  const { EXAMS } = await import("@/shared/content/exams.ts");
  for (const exam of EXAMS) {
    for (const part of exam.parts) {
      if (part.kind === "monologue") {
        return { examId: exam.id, partId: part.id, promptId: part.prompts[0]!.id };
      }
    }
  }
  throw new Error("No exam has a monologue");
}

describe("the budget for live calls", () => {
  it("ends with the plan's minutes and starts again next month", async () => {
    const { user, headers } = await signedInUser();
    const talk = await startTalk(headers);
    await spend(user.id, FREE, new Date(Date.now() - 40 * 86_400_000));
    await spend(user.id, FREE - 2);
    expect(await goLive(headers, talk.id)).toMatchObject({ seconds: 120 });
    await env.DB.prepare("DELETE FROM live_call WHERE settled_at IS NULL").run();
    await spend(user.id, 1.5);
    expect(await goLive(headers, talk.id)).toEqual({ url: null, reason: "used" });
    expect((await json<Talk>(api(`/api/talks/${talk.id}`, { headers }))).live).toBe(0);
    await setPlan(user.id, "plus");
    expect(await goLive(headers, talk.id)).toMatchObject({ seconds: 600 });
  });

  it("can be set by hand for one account", async () => {
    const { user, headers } = await signedInUser();
    const talk = await startTalk(headers);
    await api("/api/profile", { ...post({ level: "B1" }, headers), method: "PATCH" });
    await env.DB.prepare("UPDATE profile SET live_minutes = 2 WHERE user_id = ?")
      .bind(user.id)
      .run();
    expect(await goLive(headers, talk.id)).toMatchObject({ seconds: 120 });
  });

  it("has a daily limit for everybody together, and a smaller one for guests", async () => {
    const { headers } = await signedInUser();
    const talk = await startTalk(headers);
    const guest = new Headers({
      cookie: (
        await api("/api/auth/sign-in/anonymous", post({}, { "cf-connecting-ip": "198.51.100.77" }))
      ).headers
        .getSetCookie()
        .map((c) => c.split(";")[0])
        .join("; "),
    });
    const guestTalk = await startTalk(guest);
    expect(guestTalk.live).toBe(GUEST_LIVE_MINUTES);
    await spend(null, LIVE_MINUTES_A_DAY.guests, new Date(), 1);
    expect(await goLive(guest, guestTalk.id)).toEqual({ url: null, reason: "busy" });
    expect(await goLive(headers, talk.id)).toMatchObject({ seconds: 600 });
    await env.DB.prepare("DELETE FROM live_call WHERE settled_at IS NULL").run();
    await spend(null, LIVE_MINUTES_A_DAY.all - LIVE_MINUTES_A_DAY.guests);
    expect(await goLive(headers, talk.id)).toEqual({ url: null, reason: "busy" });
    // The deleted account's minutes were spent all the same; yesterday's don't count
    await env.DB.prepare("UPDATE live_call SET started_at = '2020-01-01T00:00:00.000Z'").run();
    expect(await goLive(headers, talk.id)).toMatchObject({ seconds: 600 });
  });

  it("never gives the same minutes to two calls", async () => {
    const { user, headers } = await signedInUser();
    const talk = await startTalk(headers);
    await spend(user.id, FREE - 10);
    await Promise.all([1, 2, 3, 4].map(() => goLive(headers, talk.id)));
    const total = (await calls(user.id)).reduce((sum, c) => sum + c.seconds, 0);
    expect(total).toBeLessThanOrEqual(FREE * 60);
  });

  it("costs nothing when the call can't be made", async () => {
    const { user, headers } = await signedInUser();
    const talk = await startTalk(headers);
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(fakeVapi, "start").mockRejectedValue(new Error("Out of credit"));
    expect(await goLive(headers, talk.id)).toEqual({ url: null, reason: "busy" });
    expect(await calls(user.id)).toEqual([]);
  });

  it("closes the books on calls nobody ended", async () => {
    const { user, headers } = await signedInUser();
    const talk = await startTalk(headers);
    await goLive(headers, talk.id);
    await settleOld(env.DB);
    expect(await calls(user.id)).toMatchObject([{ settled_at: null }]);
    const forget = vi.spyOn(fakeVapi, "forget");
    await env.DB.prepare("UPDATE live_call SET started_at = '2020-01-01T00:00:00.000Z'").run();
    await worker.scheduled();
    expect(forget).toHaveBeenCalledTimes(1);
    expect(await calls(user.id)).toMatchObject([{ seconds: 42, settled_at: expect.any(String) }]);
  });

  it("hangs up a call that's still running before it deletes it", async () => {
    const { user, headers } = await signedInUser();
    const talk = await startTalk(headers);
    await goLive(headers, talk.id);
    const running = { ended: false, seconds: 0, cost: 0, controlUrl: "https://vapi.test/control" };
    vi.spyOn(fakeVapi, "find").mockResolvedValueOnce(running);
    const hangUp = vi.spyOn(fakeVapi, "hangUp");
    await api(`/api/talks/${talk.id}/finish`, post({}, headers));
    await vi.waitFor(
      async () => expect(await calls(user.id)).toMatchObject([{ seconds: 42 }]),
      3000,
    );
    expect(hangUp).toHaveBeenCalledWith(running.controlUrl);
  });
});

describe("what Vapi is asked for", () => {
  const scene = SCENE_BY_ID.get("hausverwaltung-heizung-kalt")!;
  const person = {
    name: "Frau Klein",
    role: "Sachbearbeiterin",
    gender: "female" as const,
    age: 50,
    mood: "ernst",
    seed: 1,
  };
  const options = {
    scene,
    person,
    pace: "real" as const,
    level: "B1" as const,
    words: [],
    turns: [],
    patience: 1.6,
    rate: 1,
    seconds: 300,
  };

  it("keeps nothing, and ends in time", () => {
    expect(assistantFor(options)).toMatchObject({
      artifactPlan: { recordingEnabled: false, transcriptPlan: { enabled: false } },
      maxDurationSeconds: 300,
      transcriber: { provider: "azure", language: "de-DE" },
      voice: { voiceId: "de-DE-Mia:MAI-Voice-2", chunkPlan: { formatPlan: { enabled: false } } },
    });
    expect(assistantFor(options).voice).not.toHaveProperty("speed");
  });

  it("is slower and more patient for somebody who wants that", () => {
    const { voice, startSpeakingPlan } = assistantFor({ ...options, pace: "patient", patience: 4 });
    expect(voice).toMatchObject({ speed: 0.92 });
    expect(startSpeakingPlan?.transcriptionEndpointingPlan?.onPunctuationSeconds).toBe(3);
  });

  it("picks up where an interrupted conversation left off", () => {
    const { model } = assistantFor({ ...options, turns: [{ role: "learner", text: "Moment!" }] });
    const messages = (model as { messages: { role: string; content: string }[] }).messages;
    expect(messages[0]!.content).toContain("kurz unterbrochen");
    expect(messages[1]).toEqual({ role: "user", content: "Moment!" });
  });

  it("signs in with a token that's only good for a minute, and never sends the key", async () => {
    const token = await publicToken("the-key", "the-org", 1_000_000);
    const [head, claims, signature] = token.split(".");
    expect(JSON.parse(atob(claims!))).toEqual({
      orgId: "the-org",
      exp: 1060,
      token: { tag: "public" },
    });
    const key = await crypto.subtle.importKey(
      "raw",
      new TextEncoder().encode("the-key"),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["verify"],
    );
    const bytes = Uint8Array.from(atob(signature!.replaceAll("-", "+").replaceAll("_", "/")), (c) =>
      c.charCodeAt(0),
    );
    const signed = new TextEncoder().encode(`${head}.${claims}`);
    expect(await crypto.subtle.verify("HMAC", key, bytes, signed)).toBe(true);
  });

  it("reads Vapi's answers, also the bad ones", async () => {
    const fetching = vi.spyOn(globalThis, "fetch");
    fetching.mockResolvedValueOnce(
      Response.json({ id: "c1", webCallUrl: "https://vapi.daily.co/x" }, { status: 201 }),
    );
    expect(await realVapi.start(assistantFor(options))).toEqual({
      id: "c1",
      url: "https://vapi.daily.co/x",
    });
    fetching.mockResolvedValueOnce(
      Response.json({
        status: "ended",
        startedAt: "2026-12-23T19:00:00.000Z",
        endedAt: "2026-12-23T19:01:36.000Z",
        cost: 0.1415,
      }),
    );
    expect(await realVapi.find("c1")).toEqual({
      ended: true,
      seconds: 96,
      cost: 0.1415,
      controlUrl: null,
    });
    fetching.mockResolvedValueOnce(new Response("{}", { status: 404 }));
    expect(await realVapi.find("c1")).toBeNull();
    fetching.mockResolvedValueOnce(new Response("no credit", { status: 402 }));
    await expect(realVapi.start(assistantFor(options))).rejects.toThrow("402");
  });
});
