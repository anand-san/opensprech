import { env } from "cloudflare:workers";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

import type { LiveAnswer, Talk, Today } from "@/shared/api.ts";
import { toWav } from "@/client/voice/wav.ts";
import { GUEST_LIVE_MINUTES, LIVE_MINUTES_A_DAY, PLANS } from "@/shared/plans.ts";
import worker from "@/worker/index.ts";
import { assistantFor, settleOld } from "@/worker/lib/live.ts";
import { SCENE_BY_ID } from "@/worker/lib/scenes.ts";
import { fakeVapi, publicToken, realVapi } from "@/worker/lib/vapi.ts";

import { api, guestSession, post, setPlan, signedInUser } from "./helpers.ts";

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

  it("listens again to a sentence the line lost, for the owner and during a call", async () => {
    const [{ headers }, stranger] = [await signedInUser(), await signedInUser()];
    const talk = await startTalk(headers);
    const listen = (as?: Headers, body: Blob = toWav(new Float32Array(16_000))) => {
      const merged = new Headers(as);
      merged.set("content-type", body.type);
      merged.set("origin", "http://localhost");
      return api(`/api/talks/${talk.id}/listen`, { method: "POST", headers: merged, body });
    };
    expect((await listen(headers)).status).toBe(409);
    await goLive(headers, talk.id);
    const heard = await listen(headers);
    expect(heard.status).toBe(200);
    expect(await heard.json()).toEqual({ text: expect.any(String) });
    // It's the browser that adds it to the call
    const { turns } = await json<Talk>(api(`/api/talks/${talk.id}`, { headers }));
    expect(turns).toEqual([]);
    expect((await listen()).status).toBe(401);
    expect((await listen(stranger.headers)).status).toBe(404);
    expect((await listen(headers, new Blob(["x"], { type: "audio/ogg" }))).status).toBe(400);
    await api(`/api/talks/${talk.id}/finish`, post({}, headers));
    expect((await listen(headers)).status).toBe(409);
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
    const guest = await guestSession("198.51.100.77");
    const guestTalk = await startTalk(guest);
    expect(guestTalk.live).toBe(GUEST_LIVE_MINUTES);
    await spend(null, LIVE_MINUTES_A_DAY.guests, new Date(), 1);
    expect((await json<Talk>(api(`/api/talks/${guestTalk.id}`, { headers: guest }))).live).toBe(0);
    expect(await goLive(guest, guestTalk.id)).toEqual({ url: null, reason: "busy" });
    expect(await goLive(headers, talk.id)).toMatchObject({ seconds: 600 });
    await env.DB.prepare("DELETE FROM live_call WHERE settled_at IS NULL").run();
    await spend(null, LIVE_MINUTES_A_DAY.all - LIVE_MINUTES_A_DAY.guests);
    expect(await goLive(headers, talk.id)).toEqual({ url: null, reason: "busy" });
    // The deleted account's minutes were spent all the same; yesterday's don't count
    await env.DB.prepare("UPDATE live_call SET started_at = '2020-01-01T00:00:00.000Z'").run();
    expect(await goLive(headers, talk.id)).toMatchObject({ seconds: 600 });
  });

  it("leaves live minutes for guests at other addresses, and frees those nobody used", async () => {
    const call = async (ip: string) => {
      const guest = await guestSession(ip);
      return goLive(guest, (await startTalk(guest)).id);
    };
    const each = GUEST_LIVE_MINUTES * 60;
    for (let n = 0; n < LIVE_MINUTES_A_DAY.address / GUEST_LIVE_MINUTES; n++) {
      expect(await call("198.51.100.90")).toMatchObject({ seconds: each });
    }
    expect(await call("198.51.100.90")).toEqual({ url: null, reason: "busy" });
    expect(await call("198.51.100.91")).toMatchObject({ seconds: each });
    // The rest was started long enough ago, and nobody ever joined
    await env.DB.prepare("UPDATE live_call SET started_at = ?")
      .bind(new Date(Date.now() - 90_000).toISOString())
      .run();
    vi.spyOn(fakeVapi, "find").mockResolvedValue({
      ended: true,
      seconds: 0,
      cost: 0,
      controlUrl: null,
      assistantId: null,
    });
    expect(await call("198.51.100.90")).toMatchObject({ seconds: each });
  });

  it("doesn't hang up on others to make room", async () => {
    const guest = await guestSession("198.51.100.92");
    const talk = await startTalk(guest);
    await goLive(guest, talk.id);
    await env.DB.prepare("UPDATE live_call SET started_at = ?")
      .bind(new Date(Date.now() - 90_000).toISOString())
      .run();
    await spend(null, LIVE_MINUTES_A_DAY.guests, new Date(), 1);
    vi.spyOn(fakeVapi, "find").mockResolvedValue({
      ended: false,
      seconds: 0,
      cost: 0,
      controlUrl: "https://example.com",
      assistantId: null,
    });
    const hangUp = vi.spyOn(fakeVapi, "hangUp");
    const other = await guestSession("198.51.100.93");
    expect(await goLive(other, (await startTalk(other)).id)).toMatchObject({ reason: "busy" });
    expect(hangUp).not.toHaveBeenCalled();
  });

  it("charges for an unanswered call and settles before deletion", async () => {
    const { user, headers } = await signedInUser();
    const talk = await startTalk(headers);
    await goLive(headers, talk.id);
    vi.spyOn(fakeVapi, "find").mockResolvedValue({
      ended: true,
      seconds: 0,
      cost: 0.0178,
      controlUrl: null,
      assistantId: null,
    });
    const forget = vi.spyOn(fakeVapi, "forget");
    expect((await api(`/api/talks/${talk.id}`, { method: "DELETE", headers })).status).toBe(204);
    expect(forget).toHaveBeenCalledOnce();
    expect(await calls(user.id)).toMatchObject([{ seconds: 9, cost: 0.0178 }]);
  });

  it("filters the background only where it's loud", async () => {
    const start = vi.spyOn(fakeVapi, "start");
    const { headers } = await signedInUser();
    const talk = await startTalk(headers);
    const filter = async (body: object) => {
      await api(`/api/talks/${talk.id}/live`, post(body, headers));
      return start.mock.lastCall![0].backgroundSpeechDenoisingPlan?.smartDenoisingPlan?.enabled;
    };
    expect(await filter({})).toBe(false);
    expect(await filter({ noisy: true })).toBe(true);
    expect((await api(`/api/talks/${talk.id}/live`, post({ noisy: "very" }, headers))).status).toBe(
      400,
    );
  });

  it("lets words interrupt the character, but no cough and no mhm", async () => {
    const start = vi.spyOn(fakeVapi, "start");
    const { headers } = await signedInUser();
    const talk = await startTalk(headers);
    await api(`/api/talks/${talk.id}/live`, post({}, headers));
    const plan = start.mock.lastCall![0].stopSpeakingPlan!;
    expect(plan.numWords).toBe(1);
    expect(plan.acknowledgementPhrases).toEqual(expect.arrayContaining(["ja", "mhm", "okay"]));
    expect(plan.acknowledgementPhrases).not.toContain("nein");
  });

  it("asks for the answer again that nobody could make out", async () => {
    const start = vi.spyOn(fakeVapi, "start");
    const { headers } = await signedInUser();
    const talk = await startTalk(headers);
    const prompt = async () => {
      await api(`/api/talks/${talk.id}/live`, post({ noisy: true }, headers));
      return JSON.stringify(start.mock.lastCall![0].model);
    };
    const save = async (text: string) =>
      api(`/api/talks/${talk.id}/turns`, {
        ...post({}, headers),
        method: "PUT",
        body: JSON.stringify({
          turns: [{ position: 0, role: "learner", text, seconds: null, thinking: null }],
        }),
      });
    expect(await prompt()).not.toContain("unterbrochen");
    await save("Ich brauche einen Termin.");
    expect(await prompt()).toContain("unterbrochen");
    expect(await prompt()).not.toContain("im Hintergrund laut");
    await save("…");
    expect(await prompt()).toContain("im Hintergrund laut");
  });

  it("tells Vapi apart what's personal, so it can be deleted", async () => {
    const start = vi.spyOn(fakeVapi, "start");
    const { headers } = await signedInUser();
    const talk = await startTalk(headers);
    await goLive(headers, talk.id);
    expect(start).toHaveBeenLastCalledWith(expect.anything(), false);
    // Picking up again: the character is told what was said so far
    const turns = [
      { position: 0, role: "partner", text: "Guten Tag!", seconds: null, thinking: null },
      { position: 1, role: "learner", text: "Ich bin krank.", seconds: 2, thinking: 1 },
    ];
    expect((await api(`/api/talks/${talk.id}/turns`, put({ turns }, headers))).status).toBe(204);
    await goLive(headers, talk.id);
    expect(start).toHaveBeenLastCalledWith(expect.anything(), true);
    const own = await startTalk(headers, {
      kind: "rehearsal",
      situation: "I need to call my insurance about water damage in the kitchen",
      mode: "outgoing-call",
      pace: "patient",
    });
    await goLive(headers, own.id);
    expect(start).toHaveBeenLastCalledWith(expect.anything(), true);
    // Their own words are part of what the character is told
    const cards = ["mein Bruder Ali", "die Scheidung", "der Unterhalt"].map((front) => ({
      front,
      back: "x",
    }));
    await api("/api/cards", post({ cards, source: "import" }, headers));
    await env.DB.prepare(
      "UPDATE talk SET started_at = '2020-01-01T00:00:00.000Z' WHERE user_id = ?",
    )
      .bind(
        (await json<{ user: { id: string } }>(api("/api/auth/get-session", { headers }))).user.id,
      )
      .run();
    start.mockClear();
    const words = await startTalk(headers, { kind: "words", pace: "patient" });
    await goLive(headers, words.id);
    expect(JSON.stringify(start.mock.lastCall)).toContain("Scheidung");
    expect(start).toHaveBeenLastCalledWith(expect.anything(), true);
  });

  it("limits starts in 24 hours even if nobody joins", async () => {
    vi.spyOn(fakeVapi, "find").mockResolvedValue({
      ended: true,
      seconds: 0,
      cost: 0.0018,
      controlUrl: null,
      assistantId: null,
    });
    for (const [headers, count] of [
      [await guestSession("198.51.100.78"), 3],
      [(await signedInUser()).headers, 12],
    ] as const) {
      const talk = await startTalk(headers);
      for (let i = 0; i < count; i++) expect((await goLive(headers, talk.id)).url).toBe("fake:");
      expect((await goLive(headers, talk.id)).url).toBeNull();
      expect((await json<Talk>(api(`/api/talks/${talk.id}`, { headers }))).live).toBe(0);
      await env.DB.prepare("UPDATE live_call SET started_at = '2020-01-01' WHERE talk_id = ?")
        .bind(talk.id)
        .run();
      expect((await goLive(headers, talk.id)).url).toBe("fake:");
    }
  });

  it("counts the whole transcript including edits, typed turns and multiple uploads", async () => {
    const { headers } = await signedInUser();
    const talk = await startTalk(headers);
    await goLive(headers, talk.id);
    const path = `/api/talks/${talk.id}`;
    const turn = (position: number, size: number) => ({
      position,
      role: "learner",
      text: "x".repeat(size),
      seconds: null,
      thinking: null,
    });
    const save = (...turns: ReturnType<typeof turn>[]) =>
      api(`${path}/turns`, put({ turns }, headers));
    expect((await save(turn(160, 1))).status).toBe(409);
    expect((await save(turn(0, 6001))).status).toBe(409);
    expect((await save(...Array.from({ length: 39 }, (_, i) => turn(i, 1000)))).status).toBe(204);
    expect((await save(turn(39, 999))).status).toBe(204);
    expect((await save(turn(0, 1002))).status).toBe(409);
    expect((await save(turn(40, 2))).status).toBe(409);
    expect((await api(`${path}/turn`, post({ text: "Hi" }, headers))).status).toBe(409);
    expect((await save(turn(0, 1001))).status).toBe(204);
    expect((await api(`${path}/live`, post({}, headers))).status).toBe(409);
    expect((await json<Talk>(api(path, { headers }))).turns).toHaveLength(40);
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
    const running = {
      ended: false,
      seconds: 0,
      cost: 0,
      controlUrl: "https://vapi.test/control",
      assistantId: null,
    };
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
    before: "",
    turns: [],
    patience: 1.6,
    rate: 1,
    seconds: 300,
  };

  it("keeps nothing, and ends in time", () => {
    expect(assistantFor(options)).toMatchObject({
      artifactPlan: { recordingEnabled: false, transcriptPlan: { enabled: false } },
      maxDurationSeconds: 300,
      transcriber: {
        customVocabulary: expect.arrayContaining(["Frau Klein", "Thermostat"]),
        fallbackPlan: { transcribers: [{ provider: "azure" }] },
      },
      voice: { voiceId: "de-DE-Mia:MAI-Voice-2", chunkPlan: { formatPlan: { enabled: false } } },
    });
    expect(assistantFor(options).voice).not.toHaveProperty("speed");
  });

  it("is slower and more patient for somebody who wants that", () => {
    const { voice, startSpeakingPlan } = assistantFor({ ...options, pace: "patient", patience: 4 });
    expect(voice).toMatchObject({ speed: 0.92 });
    expect(startSpeakingPlan?.transcriptionEndpointingPlan?.onPunctuationSeconds).toBe(3);
  });

  it("waits longer for somebody who trails off", () => {
    const rules = assistantFor({ ...options, patience: 1.2 }).startSpeakingPlan!
      .customEndpointingRules as { regex?: string; timeoutSeconds: number }[];
    const wait = (said: string) =>
      rules.find((r) => r.regex && new RegExp(r.regex, "i").test(said))?.timeoutSeconds;
    expect(wait("Ich komme aus ...")).toBe(2.2);
    expect(wait("Das Problem ist …")).toBe(1.7);
    expect(wait("Ich komme aus Indien.")).toBeUndefined();
  });

  it("gives a beginner more time in the middle of a sentence, not after it", () => {
    const plan = (level: "A1" | "B1") =>
      assistantFor({ ...options, level, pace: "patient", patience: 1.6 }).startSpeakingPlan!;
    const wait = (level: "A1" | "B1", said: string) =>
      (plan(level).customEndpointingRules as { regex?: string; timeoutSeconds: number }[]).find(
        (r) => r.regex && new RegExp(r.regex, "i").test(said),
      )?.timeoutSeconds;
    for (const said of [
      "Ich möchte.",
      "Ich komme aus.",
      "Ich habe Lust auf.",
      "Ich arbeite.",
      "Guten Tag.",
    ])
      expect(wait("A1", said), said).toBeGreaterThan(wait("B1", said)! + 0.5);
    expect(wait("A1", "Was kostet das?")).toBe(wait("B1", "Was kostet das?"));
    expect(plan("A1").transcriptionEndpointingPlan).toEqual(
      plan("B1").transcriptionEndpointingPlan,
    );
  });

  it("waits for the rest of a phone number, in digits or in words", () => {
    const rules = assistantFor(options).startSpeakingPlan!.customEndpointingRules as {
      type: string;
      customerRegex: string;
    }[];
    const number = new RegExp(rules.find((r) => r.type === "both")!.customerRegex, "i");
    for (const said of [
      "0176.",
      "Null, eins, sieben, sechs.",
      "Der vierzehnte ist sechsundzwanzig …",
    ])
      expect(number.test(said), said).toBe(true);
    for (const said of [
      "Null eins, das ist meine Nummer.",
      "Gute Nacht.",
      "Das ist meins.",
      "Papier.",
    ])
      expect(number.test(said), said).toBe(false);
  });

  it("answers a finished sentence sooner than one that's still going on", () => {
    const rules = (patience: number, pace: "patient" | "real" = options.pace) =>
      assistantFor({ ...options, patience, pace }).startSpeakingPlan?.customEndpointingRules as
        | { type: string; regex?: string; timeoutSeconds: number }[]
        | undefined;
    const wait = (said: string, pace: "patient" | "real" = options.pace) =>
      rules(2, pace)!.find((r) => r.type === "customer" && new RegExp(r.regex!, "i").test(said))
        ?.timeoutSeconds;
    for (const said of [
      "Ja.",
      "Nein, danke.",
      "Wie bitte?",
      "Danke sehr.",
      "Ich verstehe.",
      "Was kostet das?",
    ]) {
      expect(wait(said), said).toBe(0.3);
    }
    for (const said of ["Ich möchte.", "Ja, weil", "Ich brauche einen", "Hier ist.", "Äh."]) {
      expect(wait(said), said).toBe(3);
    }
    for (const said of [
      "Ich.",
      "Ja, ich",
      "Ich. Komme.",
      "Guten Tag, ich suche",
      "Hallo ich nehme",
      "Wohne allein. Ich arbeite.",
      "Und ich suche",
    ]) {
      expect(wait(said), said).toBe(2.7);
    }
    for (const said of ["Hallo.", "Guten Tag!", "Hallo, guten Morgen."]) {
      expect(wait(said), said).toBe(2);
    }
    for (const said of [
      "Das weiß ich.",
      "Das mache ich gerne.",
      "Heute esse ich alleine.",
      "Kann ich bezahlen",
      "Das mache ich.",
    ]) {
      expect(wait(said), said).toBeUndefined();
    }
    for (const said of ["Ich habe am Montag Zeit.", "Meine Heizung ist kalt.", "Und Sie."]) {
      expect(wait(said), said).toBeUndefined();
    }
    // "Ja. … Ein Kaffee, bitte." A question is over when it's over
    expect(wait("Ja.", "patient")).toBe(1.4);
    expect(wait("Was kostet das?", "patient")).toBe(0.3);
    // Somebody who says themselves when they're done
    expect(rules(4)).toBeUndefined();
    // Vapi refuses the whole call if RE2 can't read one of them
    expect(JSON.stringify(rules(2))).not.toMatch(/\(\?[=!<]|\\\\[1-9]/);
  });

  it("doesn't filter quiet words out as noise", () => {
    expect(assistantFor(options).backgroundSpeechDenoisingPlan).toEqual({
      smartDenoisingPlan: { enabled: false },
    });
  });

  it("resumes with only the last 30 turns and 500 characters each", () => {
    const turns = Array.from({ length: 32 }, (_, i) => ({
      role: "learner" as const,
      text: String(i).padEnd(1500, "x"),
    }));
    const { model } = assistantFor({ ...options, turns });
    const messages = (model as { messages: { content: string }[] }).messages;
    expect(messages.slice(1).map((m) => m.content)).toEqual(
      turns.slice(2).map((t) => t.text.slice(0, 500)),
    );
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
    expect(await realVapi.start(assistantFor(options), false)).toEqual({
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
      assistantId: null,
    });
    fetching.mockResolvedValueOnce(new Response("{}", { status: 404 }));
    expect(await realVapi.find("c1")).toBeNull();
    fetching.mockResolvedValueOnce(new Response("no credit", { status: 402 }));
    await expect(realVapi.start(assistantFor(options), false)).rejects.toThrow("402");
  });

  it("leaves nothing personal in what Vapi keeps of a call", async () => {
    const asked: string[] = [];
    const fetching = vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      const path = (input as string).replace("https://api.vapi.ai", "");
      asked.push(
        `${init?.method} ${path} ${/Du spielst/.test(init?.body as string) ? "told" : ""}`,
      );
      if (path === "/assistant") return Response.json({ id: "a1" }, { status: 201 });
      return Response.json({ id: "c1", webCallUrl: "https://x", assistantId: "a1" });
    });
    await realVapi.start(assistantFor(options), true);
    expect(asked).toEqual(["POST /assistant told", "POST /call/web "]);
    const { assistantId } = (await realVapi.find("c1"))!;
    asked.length = 0;
    await realVapi.forget("c1", assistantId);
    expect(asked).toEqual(["DELETE /assistant/a1 ", "DELETE /call/c1 "]);
    // Whatever went wrong, the hourly run finds what's left, and nothing of anybody else's
    fetching.mockImplementation(async (input, init) => {
      asked.push(`${init?.method} ${(input as string).replace("https://api.vapi.ai", "")}`);
      if (init?.method === "DELETE") return new Response("busy", { status: 429 });
      return Response.json([
        { id: "a2", name: assistantFor(options).name },
        { id: "a3", name: "Pizza hotline" },
        { id: "a4", name: assistantFor(options).name },
      ]);
    });
    asked.length = 0;
    vi.spyOn(console, "error").mockImplementation(() => {});
    await realVapi.sweep("2026-12-24T00:00:00.000Z");
    expect(asked).toEqual([
      "GET /assistant?limit=100&createdAtLt=2026-12-24T00%3A00%3A00.000Z",
      "DELETE /assistant/a2",
      "DELETE /assistant/a4",
    ]);
    fetching.mockRestore();
  });

  it("deletes a saved character when the call never came about", async () => {
    const asked: string[] = [];
    vi.spyOn(console, "error").mockImplementation(() => {});
    const fetching = vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      const path = (input as string).replace("https://api.vapi.ai", "");
      asked.push(`${init?.method} ${path} `);
      if (path === "/assistant") return Response.json({ id: "a1" }, { status: 201 });
      if (path === "/call/web") return new Response("no credit", { status: 402 });
      return new Response("busy", { status: 429 });
    });
    // What's reported is why there was no call, not that cleaning up failed too
    await expect(realVapi.start(assistantFor(options), true)).rejects.toThrow("402");
    expect(asked.at(-1)).toBe("DELETE /assistant/a1 ");
    fetching.mockRestore();
  });
});
