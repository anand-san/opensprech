/** The learning plan's API: whose it is, what ticks a step, and what changes it. */
import { env } from "cloudflare:workers";
import { describe, expect, it } from "vite-plus/test";

import type { LearningPlan, Profile, Talk, Today } from "@/shared/api.ts";
import type { PlanInput } from "@/shared/schemas.ts";
import { moveLearner } from "@/worker/lib/guests.ts";
import { addDays, localDay } from "@/worker/lib/learner.ts";

import { api, guestSession, post, setPlan, signedInUser } from "./helpers.ts";

const HOME: PlanInput = { goal: "life", need: "home", ease: "fine", level: "B1" };
const send = (method: string, headers: Headers | undefined, body: unknown = {}, path = "") =>
  api(`/api/plan${path}`, { ...post(body, headers), method });
const put = (headers: Headers | undefined, body: object = HOME) => send("PUT", headers, body);
const patch = (headers: Headers | undefined, body: object) => send("PATCH", headers, body);
const next = (headers: Headers | undefined) => send("POST", headers, {}, "/next");
const json = async <T>(response: Response | Promise<Response>) => {
  const answer = await response;
  expect(answer.ok, `HTTP ${answer.status}`).toBe(true);
  return (await answer.json()) as T;
};
const plan = (response: Promise<Response>) => json<LearningPlan>(response);
const today = (headers: Headers) => json<Today>(api("/api/today", { headers }));
const inDays = (days: number) => addDays(localDay("Europe/Berlin"), days);
const ids = ({ steps }: LearningPlan) => steps.map((s) => s.sceneId ?? s.partId ?? s.kind);
const ticks = ({ steps }: LearningPlan) => steps.map((s) => s.done);

async function plus() {
  const learner = await signedInUser();
  await setPlan(learner.user.id, "plus");
  return learner;
}

/** A conversation, spoken and reviewed. */
async function talked(headers: Headers, input: object) {
  const talk = await json<Talk>(api("/api/talks", post({ pace: "patient", ...input }, headers)));
  const said = "Guten Tag, ich rufe an, weil meine Heizung ist kaputt.";
  await (await api(`/api/talks/${talk.id}/turn`, post({ text: said }, headers))).text();
  return json<Talk>(api(`/api/talks/${talk.id}/finish`, post({}, headers)));
}
const scene = (sceneId: string) => ({ kind: "scene", sceneId });
const REHEARSAL = {
  kind: "rehearsal",
  situation: "I have to call my landlord because the heating is broken.",
  mode: "outgoing-call",
};

describe("making a learning plan", () => {
  it("is for whoever is signed in", async () => {
    for (const response of [
      put(undefined),
      patch(undefined, { felt: "hard" }),
      next(undefined),
      send("DELETE", undefined),
    ]) {
      expect((await response).status).toBe(401);
    }
  });

  it.each<[string, object]>([
    ["what doesn't belong to the goal", { ...HOME, need: "interview" }],
    ["an unknown topic", { ...HOME, need: "politics" }],
    ["an unknown drill", { ...HOME, weak: ["spelling"] }],
    ["an exam without a name", { ...HOME, goal: "exam", need: "exam" }],
    ["a day that's over", { ...HOME, realDay: "2020-01-01" }],
    ["a day that doesn't exist", { ...HOME, realDay: "2027-02-31" }],
    ["nothing", {}],
  ])("refuses %s", async (_, body) => {
    const { headers } = await signedInUser();
    expect((await put(headers, body)).status).toBe(400);
    expect((await today(headers)).learningPlan).toBeNull();
    expect((await today(headers)).profile.onboarded).toBe(false);
  });

  it("saves it with the profile, and Today shows it", async () => {
    const { headers } = await signedInUser();
    const made = await plan(
      put(headers, {
        ...HOME,
        realDay: inDays(5),
        weak: ["verb-last"],
        language: "uk",
        timezone: "Europe/Vienna",
      }),
    );
    expect(made).toMatchObject({
      need: "home",
      round: 1,
      level: "B1",
      realDay: inDays(5),
      askHow: true,
      over: false,
      focus: { topic: "verb-last", why: "check", mistakes: 0 },
    });
    expect(ids(made)).toEqual(["hausverwaltung-heizung-kalt", "own", "handwerker-wasserhahn"]);
    const now = await today(headers);
    expect(now.learningPlan).toEqual(made);
    expect(now.profile).toMatchObject({
      goal: "life",
      level: "B1",
      levelKnown: true,
      language: "uk",
      timezone: "Europe/Vienna",
      onboarded: true,
      pace: "patient",
    });
    expect(now.drill).toMatchObject({ topic: "verb-last", reason: "plan" });
  });

  it("speaks to B2 like in real life, but changes nobody's own pace", async () => {
    const { headers } = await signedInUser();
    await plan(put(headers, { ...HOME, level: "B2" }));
    expect((await today(headers)).profile.pace).toBe("real");
    await plan(put(headers, { ...HOME, level: "A2", ease: "freeze" }));
    expect((await today(headers)).profile.pace).toBe("real");
  });

  it("is made for an exam", async () => {
    const { headers } = await signedInUser();
    const made = await plan(
      put(headers, {
        ...HOME,
        goal: "exam",
        need: "exam",
        examId: "goethe-b1",
        examDate: inDays(49),
      }),
    );
    expect(ids(made)).toEqual(["planen", "besprechungsraum-doppelt-gebucht", "praesentieren"]);
    expect(made.steps[0]).toMatchObject({
      kind: "exam",
      examId: "goethe-b1",
      title: "Teil 1: Gemeinsam etwas planen",
      summary: "Goethe-Zertifikat B1",
      level: "B1",
    });
    expect((await today(headers)).profile).toMatchObject({
      examId: "goethe-b1",
      examDate: inDays(49),
    });
  });

  it("belongs to one person", async () => {
    const a = await signedInUser();
    const b = await signedInUser();
    const made = await plan(put(a.headers));
    expect((await today(b.headers)).learningPlan).toBeNull();
    for (const response of [
      patch(b.headers, { swap: "first" }),
      patch(b.headers, { realDay: inDays(3) }),
      next(b.headers),
    ]) {
      expect((await response).status).toBe(404);
    }
    expect((await send("DELETE", b.headers)).status).toBe(204);
    await plan(put(b.headers, { ...HOME, need: "health" }));
    expect((await today(a.headers)).learningPlan).toEqual(made);
  });

  it("can be removed, and exported before that", async () => {
    const { headers } = await signedInUser();
    await plan(put(headers));
    const file = await json<{ learningPlan: object[] }>(api("/api/export", { headers }));
    expect(file.learningPlan).toMatchObject([{ need: "home", ease: "fine", round: 1 }]);
    expect((await send("DELETE", headers)).status).toBe(204);
    expect((await today(headers)).learningPlan).toBeNull();
    expect((await patch(headers, { swap: "first" })).status).toBe(404);
  });

  it("goes with the account", async () => {
    const { user, headers } = await signedInUser();
    await plan(put(headers));
    await env.DB.prepare('DELETE FROM "user" WHERE id = ?').bind(user.id).run();
    const left = await env.DB.prepare("SELECT 1 FROM learning_plan WHERE user_id = ?")
      .bind(user.id)
      .first();
    expect(left).toBeNull();
  });
});

describe("what's done", () => {
  it("is what they've talked about since, until they delete it", async () => {
    const { headers } = await plus();
    await plan(put(headers));
    await talked(headers, scene("baeckerei-morgens"));
    expect(ticks((await today(headers)).learningPlan!)).toEqual([false, false, false]);

    const talk = await talked(headers, scene("handwerker-wasserhahn"));
    let now = (await today(headers)).learningPlan!;
    // Done ones come first
    expect(ids(now)).toEqual(["handwerker-wasserhahn", "hausverwaltung-heizung-kalt", "own"]);
    expect(now.steps[0]).toMatchObject({ done: true, talkId: talk.id, slot: "third" });

    await api(`/api/talks/${talk.id}`, { ...post({}, headers), method: "DELETE" });
    now = (await today(headers)).learningPlan!;
    expect(ids(now)).toEqual(["hausverwaltung-heizung-kalt", "own", "handwerker-wasserhahn"]);
    expect(ticks(now)).toEqual([false, false, false]);
  });

  it("finds a rehearsal that waits, and ticks their own with it", async () => {
    const { headers } = await plus();
    await plan(put(headers));
    const { id } = await json<Talk>(
      api("/api/talks", post({ pace: "patient", ...REHEARSAL }, headers)),
    );
    const own = async () =>
      (await today(headers)).learningPlan!.steps.find((s) => s.kind === "own")!;
    expect(await own()).toMatchObject({ done: false, talkId: id, title: null });
    const said = "Guten Tag, meine Heizung ist kaputt.";
    await (await api(`/api/talks/${id}/turn`, post({ text: said }, headers))).text();
    await api(`/api/talks/${id}/finish`, post({}, headers));
    expect(await own()).toMatchObject({ done: true, talkId: id });
  });

  it("begins with the conversation they've just had", async () => {
    const { headers } = await plus();
    const talk = await talked(headers, scene("paket-beim-nachbarn"));
    const made = await plan(put(headers));
    expect(ids(made)).toEqual(["paket-beim-nachbarn", "own", "hausverwaltung-heizung-kalt"]);
    expect(made.steps[0]).toMatchObject({ slot: "first", done: true, talkId: talk.id });

    const other = await plus();
    await talked(other.headers, REHEARSAL);
    const theirs = await plan(put(other.headers));
    expect(ids(theirs)[0]).toBe("own");
    expect(theirs.steps.map((s) => s.kind)).toEqual(["own", "scene", "scene"]);
  });

  it("is no exam task of another exam, and nothing from long ago", async () => {
    const { user, headers } = await plus();
    await talked(headers, scene("paket-beim-nachbarn"));
    await env.DB.prepare(
      "UPDATE talk SET started_at = '2026-01-01T10:00:00.000Z' WHERE user_id = ?",
    )
      .bind(user.id)
      .run();
    expect(ticks(await plan(put(headers)))).toEqual([false, false, false]);
  });
});

describe("changing it", () => {
  it("swaps an open step, not one that's done", async () => {
    const { headers } = await plus();
    await plan(put(headers));
    const swapped = await plan(patch(headers, { swap: "first" }));
    expect(ids(swapped)).toEqual(["treppenhaus-nachbar-fahrrad", "own", "handwerker-wasserhahn"]);
    const without = await plan(patch(headers, { swap: "second" }));
    expect(without.steps.map((s) => s.kind)).toEqual(["scene", "scene", "scene"]);
    await talked(headers, scene("treppenhaus-nachbar-fahrrad"));
    expect((await patch(headers, { swap: "first" })).status).toBe(409);
    expect((await patch(headers, { swap: "fourth" })).status).toBe(400);
    expect((await patch(headers, { swap: "second", felt: "hard" })).status).toBe(400);
  });

  it("puts a date in it, and takes it out again", async () => {
    const { headers } = await signedInUser();
    await plan(put(headers));
    const dated = await plan(patch(headers, { realDay: inDays(1) }));
    expect(ids(dated)[0]).toBe("own");
    expect(dated.steps[0]!.why).toBe("Before the real one tomorrow.");
    expect((await patch(headers, { realDay: "2020-01-01" })).status).toBe(400);
    expect(ids(await plan(patch(headers, { realDay: null })))[1]).toBe("own");
  });

  it("gets easier when it was too hard, once in a round", async () => {
    const { headers } = await plus();
    await plan(put(headers, { goal: "life", need: "people", ease: "freeze", level: "B1" }));
    await api("/api/profile", { ...post({ pace: "real" }, headers), method: "PATCH" });
    await talked(headers, scene("sportverein-probetraining"));
    const easier = await plan(patch(headers, { felt: "hard" }));
    expect(ids(easier)).toEqual(["sportverein-probetraining", "own", "kneipe-fussball"]);
    expect(easier).toMatchObject({ askHow: false });
    expect(easier.most).toBeUndefined();
    expect((await today(headers)).profile.pace).toBe("patient");
    expect((await patch(headers, { felt: "easy" })).status).toBe(409);
    expect(ids((await today(headers)).learningPlan!)).toEqual(ids(easier));
  });

  it("makes every open scene easier, whatever they started with", async () => {
    // They'd just been told that the next ones are easier
    for (const [ease, before] of [
      ["fine", ["A2", null, "A2"]],
      ["freeze", ["A1", null, "A2"]],
    ] as const) {
      const { headers } = await plus();
      const first = await plan(put(headers, { ...HOME, need: "people", level: "A2", ease }));
      const levels = (p: LearningPlan) => p.steps.map((s) => s.level);
      expect(levels(first)).toEqual(before);
      await talked(headers, scene(first.steps[0]!.sceneId!));
      const easier = await plan(patch(headers, { felt: "hard" }));
      expect(levels(easier)).toEqual([before[0], null, "A1"]);
      // Another scene is as easy
      const other = await plan(patch(headers, { swap: "third" }));
      expect(levels(other)[2]).toBe("A1");
    }
  });

  it("says when it doesn't get any easier or harder", async () => {
    const low = await signedInUser();
    await plan(put(low.headers, { ...HOME, level: "A1" }));
    const lowest = await plan(patch(low.headers, { felt: "hard" }));
    expect(lowest).toMatchObject({ most: true });
    expect(lowest.steps.map((step) => step.level)).toEqual(["A1", null, "A1"]);
    const top = await signedInUser();
    await plan(put(top.headers, { ...HOME, level: "B2", ease: "english" }));
    await api("/api/profile", { ...post({ pace: "patient" }, top.headers), method: "PATCH" });
    expect(await plan(patch(top.headers, { felt: "easy" }))).not.toMatchObject({ most: true });
    expect((await today(top.headers)).profile.pace).toBe("patient");
  });

  it("follows the level and the goal, and leaves what's done", async () => {
    const { headers } = await plus();
    await plan(put(headers));
    await talked(headers, scene("hausverwaltung-heizung-kalt"));
    const change = (body: object) =>
      api("/api/profile", { ...post(body, headers), method: "PATCH" });
    const profile = await json<Profile>(change({ level: "A2" }));
    expect(profile.level).toBe("A2");
    let now = (await today(headers)).learningPlan!;
    expect(ids(now)).toEqual(["hausverwaltung-heizung-kalt", "own", "paket-beim-nachbarn"]);
    expect(now).toMatchObject({ level: "A2", focus: { topic: "verb-last" } });
    await change({ language: "tr" });
    expect((await today(headers)).learningPlan).toEqual(now);
    await change({ goal: "work" });
    now = (await today(headers)).learningPlan!;
    expect(now.need).toBe("any");
    expect(ids(now)).toEqual([
      "hausverwaltung-heizung-kalt",
      "kaffeekueche-kaffeekasse",
      "kollegen-geburtstag-sammeln",
    ]);
  });

  it("can be made again in the middle, and keeps what's done", async () => {
    const { headers } = await plus();
    await plan(put(headers));
    await talked(headers, scene("hausverwaltung-heizung-kalt"));
    const other = await plan(put(headers, { ...HOME, need: "health" }));
    expect(other.round).toBe(1);
    expect(ids(other)).toEqual(["hausverwaltung-heizung-kalt", "own", "hausarzt-krankschreibung"]);
    expect(ticks(other)).toEqual([true, false, false]);
  });

  it("isn't changed by two at once", async () => {
    const { user, headers } = await signedInUser();
    await plan(put(headers));
    const answers = await Promise.all([
      patch(headers, { felt: "hard" }),
      patch(headers, { felt: "easy" }),
      patch(headers, { felt: "right" }),
    ]);
    const good = answers.filter((a) => a.ok);
    expect(good).toHaveLength(1);
    expect(answers.filter((a) => a.status === 409)).toHaveLength(2);
    const row = await env.DB.prepare("SELECT felt FROM learning_plan WHERE user_id = ?")
      .bind(user.id)
      .first();
    expect(["hard", "easy", "right"]).toContain(row!.felt);
  });
});

describe("the next three", () => {
  it("come when these are done, with what went wrong", async () => {
    const { headers } = await plus();
    await plan(put(headers));
    expect((await next(headers)).status).toBe(409);
    await talked(headers, scene("hausverwaltung-heizung-kalt"));
    await talked(headers, REHEARSAL);
    await talked(headers, scene("handwerker-wasserhahn"));
    const done = (await today(headers)).learningPlan!;
    expect(done).toMatchObject({ over: true, round: 1 });
    expect(ticks(done)).toEqual([true, true, true]);

    const more = await plan(next(headers));
    expect(more).toMatchObject({ round: 2, over: false, askHow: true });
    expect(more.focus).toMatchObject({ topic: "verb-last", why: "mistakes" });
    expect(more.focus.mistakes).toBeGreaterThan(0);
    expect(ticks(more)).toEqual([false, false, false]);
    // Somebody from the first round is back, and nobody has to rehearse again so soon
    expect(more.steps[0]).toMatchObject({ kind: "next", next: { title: more.steps[0]!.title } });
    expect(more.steps.map((s) => s.kind)).not.toContain("own");
    expect((await next(headers)).status).toBe(409);

    // They go on with the same person
    const { talkId } = more.steps[0]!.next!;
    await talked(headers, { kind: "next", talkId });
    expect((await today(headers)).learningPlan!.steps[0]).toMatchObject({
      kind: "next",
      done: true,
    });
    // The first conversation is gone, and its sequel with it. The rest of the plan is still there
    await api(`/api/talks/${talkId}`, { ...post({}, headers), method: "DELETE" });
    expect((await today(headers)).learningPlan!.steps).toHaveLength(2);
  });

  it("don't wait for exam tasks when the exam is over", async () => {
    const { headers } = await signedInUser();
    const exam = { ...HOME, goal: "exam", need: "exam", examId: "goethe-b1" };
    await plan(put(headers, { ...exam, examDate: inDays(20) }));
    await api("/api/profile", { ...post({ examDate: inDays(-2) }, headers), method: "PATCH" });
    expect((await today(headers)).learningPlan!.over).toBe(true);
    const more = await plan(put(headers, { ...HOME, need: "health" }));
    expect(more).toMatchObject({ round: 2, need: "health", over: false });
  });
});

describe("a plan nobody can read", () => {
  it.each([
    "not json",
    "{}",
    '[{"slot":"fifth"}]',
    '[{"slot":"first","kind":"scene","id":"gone"}]',
    "[]",
  ])("%s: Today is as if there were none, and a new one can be made", async (steps) => {
    const { user, headers } = await signedInUser();
    await plan(put(headers));
    await env.DB.prepare("UPDATE learning_plan SET steps = ? WHERE user_id = ?")
      .bind(steps, user.id)
      .run();
    expect((await today(headers)).learningPlan).toBeNull();
    expect((await next(headers)).status).toBe(404);
    expect(
      (await api("/api/profile", { ...post({ level: "A2" }, headers), method: "PATCH" })).status,
    ).toBe(200);
    expect(ids(await plan(put(headers)))).toHaveLength(3);
  });

  it("leaves out a scene that's gone", async () => {
    const { user, headers } = await signedInUser();
    await plan(put(headers));
    await env.DB.prepare(
      "UPDATE learning_plan SET steps = replace(steps, 'handwerker-wasserhahn', 'gone') WHERE user_id = ?",
    )
      .bind(user.id)
      .run();
    expect(ids((await today(headers)).learningPlan!)).toEqual([
      "hausverwaltung-heizung-kalt",
      "own",
    ]);
  });
});

describe("a guest's plan", () => {
  it("costs nothing, and moves into their account", async () => {
    const headers = await guestSession("192.0.2.77");
    const made = await plan(put(headers));
    const { user } = await json<{ user: { id: string } }>(api("/api/me", { headers }));
    const account = await signedInUser();
    await moveLearner(env.DB, user.id, account.user.id);
    expect((await today(account.headers)).learningPlan).toEqual(made);
  });

  it("doesn't replace the account's own", async () => {
    const headers = await guestSession("192.0.2.78");
    await plan(put(headers));
    const { user } = await json<{ user: { id: string } }>(api("/api/me", { headers }));
    const account = await signedInUser();
    const own = await plan(put(account.headers, { ...HOME, need: "health" }));
    await moveLearner(env.DB, user.id, account.user.id);
    expect((await today(account.headers)).learningPlan).toEqual(own);
  });
});
