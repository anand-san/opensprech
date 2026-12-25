import { env } from "cloudflare:workers";
import { describe, expect, it } from "vite-plus/test";

import type { Appointment, Progress, Talk, Today } from "@/shared/api.ts";
import { PLANS } from "@/shared/plans.ts";
import { isOver, setWhen } from "@/worker/lib/appointments.ts";
import { moveLearner } from "@/worker/lib/guests.ts";
import { addDays, localDay } from "@/worker/lib/learner.ts";
import { loadTalk } from "@/worker/lib/talks.ts";

import { api, guestSession, post, setPlan, signedInUser } from "./helpers.ts";

const A_WEEK = PLANS.free.limits.talk.count;

const REHEARSAL = {
  kind: "rehearsal",
  situation: "I have to call my insurance because of water damage in the kitchen.",
  mode: "outgoing-call",
  pace: "patient",
};
const start = (headers: Headers, input: object = REHEARSAL) =>
  api("/api/talks", post(input, headers));
const json = async <T>(response: Response | Promise<Response>) => {
  const answer = await response;
  expect(answer.ok, `HTTP ${answer.status}`).toBe(true);
  return (await answer.json()) as T;
};
const today = (headers: Headers) => json<Today>(api("/api/today", { headers }));

const put = (headers: Headers, body: object) =>
  api("/api/appointments", { ...post(body, headers), method: "PUT" });
const remove = (headers: Headers, id: string) =>
  api(`/api/talks/${id}`, { ...post({}, headers), method: "DELETE" });

/** Days are the learner's. Nobody here has said where they are, so it's Berlin. */
const inDays = (days: number) => addDays(localDay("Europe/Berlin"), days);
/** The clock can't be moved, so the date is. */
const moveTo = (id: string, day: string, time: string | null = null) =>
  env.DB.prepare("UPDATE appointment SET day = ?, time = ? WHERE id = ?").bind(day, time, id).run();

/** A rehearsal, spoken and reviewed. */
async function rehearsed(headers: Headers, input: object = REHEARSAL) {
  const talk = await json<Talk>(start(headers, input));
  const said = "Guten Tag, ich rufe an, weil meine Küche ist nass.";
  await (await api(`/api/talks/${talk.id}/turn`, post({ text: said }, headers))).text();
  return json<Talk>(api(`/api/talks/${talk.id}/finish`, post({}, headers)));
}

describe("rehearsing it again", () => {
  it("is the same scene with the same person, and nobody writes it anew", async () => {
    const { user, headers } = await signedInUser();
    await setPlan(user.id, "plus");
    const first = await rehearsed(headers);
    // The scripted model would call it something else
    await env.DB.prepare(
      "UPDATE talk SET scene = json_set(scene, '$.title', 'Mein Wasserschaden')",
    ).run();
    const again = await json<Talk>(start(headers, { kind: "again", talkId: first.id }));
    expect(again).toMatchObject({
      kind: "rehearsal",
      status: "active",
      turns: [],
      person: first.person,
      pace: "patient",
      briefing: { ...first.briefing, title: "Mein Wasserschaden" },
    });
    expect(again.id).not.toBe(first.id);
    const pace = await api(`/api/talks/${again.id}`, {
      ...post({ pace: "real" }, headers),
      method: "PATCH",
    });
    expect(pace.status).toBe(204);
  });

  it("counts as a conversation, and stops at the plan's limit", async () => {
    const { headers } = await signedInUser();
    const first = await rehearsed(headers);
    const once = { kind: "again", talkId: first.id };
    // Looked at and left again: that one doesn't count
    await start(headers, once);
    await rehearsed(headers, once);
    expect((await today(headers)).allowance.talk.used).toBe(2);
    for (let used = 2; used < A_WEEK; used++) await rehearsed(headers, once);
    const refused = await start(headers, once);
    expect(refused.status).toBe(403);
    expect(await refused.json()).toMatchObject({ error: { code: "plan_limit" } });
  });

  it("asks a guest for an account after the one conversation", async () => {
    const guest = await guestSession("198.51.100.81");
    const first = await rehearsed(guest);
    const refused = await start(guest, { kind: "again", talkId: first.id });
    expect(refused.status).toBe(403);
    expect(await refused.json()).toMatchObject({ error: { code: "guest_limit" } });
  });

  it("only works with one's own rehearsals", async () => {
    const mine = await signedInUser();
    const other = await signedInUser();
    const first = await rehearsed(mine.headers);
    const scene = await json<Talk>(
      start(mine.headers, { kind: "scene", sceneId: "baeckerei-morgens", pace: "real" }),
    );
    const again = (talkId: string, headers: Headers) => start(headers, { kind: "again", talkId });
    expect((await again(first.id, other.headers)).status).toBe(404);
    expect((await again(scene.id, mine.headers)).status).toBe(404);
    expect((await again("", mine.headers)).status).toBe(400);
    expect((await again(first.id, new Headers())).status).toBe(401);
    expect((await today(other.headers)).allowance.talk.used).toBe(0);
  });
});

describe("when an appointment is over", () => {
  const over = (day: string, time: string | null, now: string, zone = "Europe/Berlin") =>
    isOver({ day, time }, zone, new Date(now));

  it("is the day after, or two hours after it began", () => {
    expect(over("2026-12-30", null, "2026-12-30T22:30:00Z")).toBe(false);
    expect(over("2026-12-30", null, "2026-12-30T23:30:00Z")).toBe(true);
    expect(over("2026-12-30", "10:30", "2026-12-30T09:00:00Z")).toBe(false);
    // Still in the waiting room
    expect(over("2026-12-30", "10:30", "2026-12-30T11:29:00Z")).toBe(false);
    expect(over("2026-12-30", "10:30", "2026-12-30T11:30:00Z")).toBe(true);
    expect(over("2026-12-30", "23:30", "2026-12-30T22:45:00Z")).toBe(false);
    // Not at midnight either
    expect(over("2026-12-30", "23:30", "2026-12-30T23:05:00Z")).toBe(false);
    expect(over("2026-12-30", "23:30", "2026-12-31T00:30:00Z")).toBe(true);
    expect(isOver({ day: null, time: null }, "Europe/Berlin")).toBe(false);
  });

  it("goes by the learner's clock", () => {
    const now = "2026-12-30T23:30:00Z";
    expect(over("2026-12-30", null, now, "Europe/London")).toBe(false);
    expect(over("2026-12-30", null, now, "Europe/Berlin")).toBe(true);
    expect(over("2026-12-30", "17:00", now, "America/New_York")).toBe(false);
    // The night the clocks go forward
    expect(over("2027-03-28", "01:30", "2027-03-28T01:59:00Z")).toBe(false);
    expect(over("2027-03-28", "01:30", "2027-03-28T02:30:00Z")).toBe(true);
  });
});

describe("an appointment", () => {
  it("is on Today, with the way back in and the sheet", async () => {
    const { headers } = await signedInUser();
    const talk = await json<Talk>(start(headers, { ...REHEARSAL, day: inDays(1), time: "10:30" }));
    expect(talk.appointment).toMatchObject({
      day: inDays(1),
      time: "10:30",
      over: false,
      outcome: null,
      missed: "",
    });
    const [fresh, ...others] = (await today(headers)).appointments;
    expect(others).toEqual([]);
    expect(fresh).toMatchObject({
      ...talk.appointment,
      title: talk.briefing.title,
      mode: "outgoing-call",
      talkId: talk.id,
      talk: "fresh",
      sheetId: null,
    });
    await (await api(`/api/talks/${talk.id}/turn`, post({ text: "Hallo!" }, headers))).text();
    expect((await today(headers)).appointments[0]).toMatchObject({ talk: "begun", sheetId: null });

    // However often it's rehearsed, it's one appointment. The latest sheet counts
    const first = await rehearsed(headers, { kind: "again", talkId: talk.id });
    expect(first.appointment?.id).toBe(talk.appointment!.id);
    const second = await rehearsed(headers, { kind: "again", talkId: first.id });
    const { appointments } = await today(headers);
    expect(appointments).toHaveLength(1);
    expect(appointments[0]).toMatchObject({ talkId: second.id, sheetId: second.id, talk: "over" });
  });

  it("can get its date later, another one, and none", async () => {
    const { headers } = await signedInUser();
    const talk = await rehearsed(headers);
    expect(talk.appointment).toMatchObject({ day: null, time: null });
    expect((await today(headers)).appointments).toEqual([]);
    const set = (when: object) => json<Appointment>(put(headers, { talkId: talk.id, ...when }));
    expect(await set({ day: inDays(0) })).toMatchObject({
      day: inDays(0),
      time: null,
      over: false,
    });
    expect(await set({ day: inDays(3), time: "09:05" })).toMatchObject({ time: "09:05" });
    expect((await today(headers)).appointments).toMatchObject([{ day: inDays(3), time: "09:05" }]);
    // A time alone says nothing
    expect(await set({ time: "09:05" })).toMatchObject({ day: null, time: null });
    expect((await today(headers)).appointments).toEqual([]);
  });

  it("works for rehearsals from before there were dates", async () => {
    const { user, headers } = await signedInUser();
    await setPlan(user.id, "plus");
    const old = await rehearsed(headers);
    const other = await rehearsed(headers);
    await env.DB.batch([
      env.DB.prepare("UPDATE talk SET appointment_id = NULL WHERE user_id = ?").bind(user.id),
      env.DB.prepare("DELETE FROM appointment WHERE user_id = ?").bind(user.id),
    ]);
    const get = (id: string) => json<Talk>(api(`/api/talks/${id}`, { headers }));
    expect((await get(old.id)).appointment).toBeNull();
    const again = await json<Talk>(start(headers, { kind: "again", talkId: old.id }));
    expect(again.appointment).not.toBeNull();
    expect((await get(old.id)).appointment?.id).toBe(again.appointment!.id);

    // Two tabs at once make one appointment
    await Promise.all([1, 2].map((n) => put(headers, { talkId: other.id, day: inDays(n) })));
    const count = await env.DB.prepare("SELECT COUNT(*) AS n FROM appointment WHERE user_id = ?")
      .bind(user.id)
      .first<number>("n");
    expect(count).toBe(2);
  });

  it("comes in order, and the past only for two weeks", async () => {
    const { user, headers } = await signedInUser();
    await setPlan(user.id, "plus");
    const add = async (days: number, time: string | null) => {
      const talk = await rehearsed(headers, { ...REHEARSAL, day: inDays(30) });
      await moveTo(talk.appointment!.id, inDays(days), time);
      return talk.appointment!.id;
    };
    const later = await add(1, "14:00");
    const open = await add(1, null);
    const sooner = await add(1, "09:00");
    const past = await add(-14, null);
    await add(-15, null);
    const { appointments } = await today(headers);
    expect(appointments.map((a) => a.id)).toEqual([sooner, later, open, past]);
    expect(appointments.map((a) => a.over)).toEqual([false, false, false, true]);
  });

  it("refuses dates that don't exist or are gone, and doesn't count the conversation", async () => {
    const { headers } = await signedInUser();
    const bad = [
      { day: "2027-02-30" },
      { day: "tomorrow" },
      { day: inDays(2), time: "25:00" },
      { day: inDays(2), time: "10:30:15" },
      { day: inDays(-2) },
    ];
    for (const when of bad) {
      expect((await start(headers, { ...REHEARSAL, ...when })).status, when.day).toBe(400);
    }
    expect((await today(headers)).allowance.talk.used).toBe(0);
    const talk = await rehearsed(headers);
    for (const when of bad) {
      expect((await put(headers, { talkId: talk.id, ...when })).status, when.day).toBe(400);
    }
  });

  it("belongs to one person", async () => {
    const mine = await signedInUser();
    const other = await signedInUser();
    const talk = await rehearsed(mine.headers, { ...REHEARSAL, day: inDays(1) });
    const change = { talkId: talk.id, day: inDays(5) };
    expect((await put(other.headers, change)).status).toBe(404);
    expect((await put(new Headers(), change)).status).toBe(401);
    expect((await today(mine.headers)).appointments[0]?.day).toBe(inDays(1));
    expect((await today(other.headers)).appointments).toEqual([]);
    const scene = await json<Talk>(
      start(mine.headers, { kind: "scene", sceneId: "baeckerei-morgens", pace: "real" }),
    );
    expect(scene.appointment).toBeNull();
    expect((await put(mine.headers, { ...change, talkId: scene.id })).status).toBe(404);
  });

  it("goes with its last conversation, and not before", async () => {
    const { user, headers } = await signedInUser();
    const first = await rehearsed(headers, { ...REHEARSAL, day: inDays(1) });
    const second = await rehearsed(headers, { kind: "again", talkId: first.id });
    // One they only looked at. Nobody sees it in their list, so it can't hold on to anything
    const third = await json<Talk>(start(headers, { kind: "again", talkId: first.id }));
    await start(headers, { kind: "scene", sceneId: "baeckerei-morgens", pace: "real" });
    expect((await remove(headers, second.id)).status).toBe(204);
    expect((await today(headers)).appointments).toMatchObject([{ sheetId: first.id }]);
    expect((await remove(headers, first.id)).status).toBe(204);
    expect((await today(headers)).appointments).toEqual([]);
    for (const [table, id] of [
      ["appointment", first.appointment!.id],
      ["talk", third.id],
    ]) {
      expect(
        await env.DB.prepare(`SELECT id FROM ${table} WHERE id = ? AND user_id = ?`)
          .bind(id, user.id)
          .first(),
      ).toBeNull();
    }
  });

  it("moves along when a guest signs up, is in the export, and goes with the account", async () => {
    const guest = await guestSession("198.51.100.82");
    const talk = await rehearsed(guest, { ...REHEARSAL, day: inDays(1), time: "10:30" });
    const { user, headers } = await signedInUser();
    const from = await env.DB.prepare("SELECT user_id FROM talk WHERE id = ?")
      .bind(talk.id)
      .first<string>("user_id");
    await moveLearner(env.DB, from!, user.id);
    expect((await today(headers)).appointments).toMatchObject([{ id: talk.appointment!.id }]);
    const data = await json<{ appointments: object[]; conversations: object[] }>(
      api("/api/export", { headers }),
    );
    expect(data.appointments).toMatchObject([
      { id: talk.appointment!.id, day: inDays(1), time: "10:30", outcome: null, missed: "" },
    ]);
    expect(data.conversations).toMatchObject([{ appointment_id: talk.appointment!.id }]);

    await env.DB.prepare('DELETE FROM "user" WHERE id = ?').bind(user.id).run();
    const left = await env.DB.prepare("SELECT COUNT(*) AS n FROM appointment WHERE user_id = ?")
      .bind(user.id)
      .first<number>("n");
    expect(left).toBe(0);
  });
});

describe("how it went", () => {
  const answer = (headers: Headers, id: string, body: object) =>
    api(`/api/appointments/${id}/outcome`, { ...post(body, headers), method: "PUT" });
  const progress = async (headers: Headers) =>
    (await json<Progress>(api("/api/progress", { headers }))).real;
  const missed = "Something about Selbstbeteiligung, 300 euros";
  /** Rehearsed, and yesterday it was. */
  async function over() {
    const { user, headers } = await signedInUser();
    const talk = await rehearsed(headers, { ...REHEARSAL, day: inDays(1) });
    const { id } = talk.appointment!;
    await moveTo(id, inDays(-1), "10:30");
    return { user, headers, talk, id };
  }

  it("is asked once, and counts as a real conversation", async () => {
    const { headers, id, talk } = await over();
    expect(await progress(headers)).toEqual({ total: 0, german: 0 });
    expect((await today(headers)).appointments).toMatchObject([{ id, over: true, outcome: null }]);
    expect((await answer(headers, id, { outcome: "partly" })).status).toBe(204);
    expect((await today(headers)).appointments).toEqual([]);
    expect(await progress(headers)).toEqual({ total: 1, german: 0 });
    // They thought about it
    await answer(headers, id, { outcome: "german" });
    expect(await progress(headers)).toEqual({ total: 1, german: 1 });
    const again = await json<Talk>(api(`/api/talks/${talk.id}`, { headers }));
    expect(again.appointment).toMatchObject({ outcome: "german", over: true, missed: "" });
  });

  it("starts over when it hasn't happened yet", async () => {
    const { headers, id, talk } = await over();
    await answer(headers, id, { outcome: "english", missed });
    await put(headers, { talkId: talk.id, day: inDays(4) });
    expect((await today(headers)).appointments).toMatchObject([
      { id, day: inDays(4), over: false, outcome: null, missed: "" },
    ]);
    expect(await progress(headers)).toEqual({ total: 0, german: 0 });
  });

  it("makes the next rehearsal out of what they didn't get", async () => {
    const { headers, id, talk } = await over();
    await answer(headers, id, { outcome: "partly", missed: `  ${missed} ` });
    const waits = async () => (await today(headers)).appointments;
    expect(await waits()).toMatchObject([{ id, outcome: "partly", missed }]);

    const next = await json<Talk>(start(headers, { kind: "missed", appointmentId: id }));
    expect(next).toMatchObject({
      kind: "rehearsal",
      person: talk.person,
      pace: "patient",
      briefing: { place: talk.briefing.place, mode: talk.briefing.mode },
      appointment: { day: null, outcome: null, missed: "" },
    });
    expect(next.appointment!.id).not.toBe(id);
    // Only looked at, it still waits. Spoken, it doesn't
    expect(await waits()).toHaveLength(1);
    await (
      await api(`/api/talks/${next.id}/turn`, post({ text: "Was heißt das?" }, headers))
    ).text();
    expect(await waits()).toEqual([]);
    const first = await json<Talk>(api(`/api/talks/${talk.id}`, { headers }));
    expect(first.appointment).toMatchObject({ outcome: "partly", missed: "" });
    // It counts as a conversation like any other
    expect((await today(headers)).allowance.talk.used).toBe(2);
  });

  it("keeps what they wrote when the week's conversations are used up", async () => {
    const { headers, id, talk } = await over();
    for (let used = 1; used < A_WEEK; used++) {
      await rehearsed(headers, { kind: "again", talkId: talk.id });
    }
    await answer(headers, id, { outcome: "german", missed });
    const refused = await start(headers, { kind: "missed", appointmentId: id });
    expect(refused.status).toBe(403);
    expect(await refused.json()).toMatchObject({ error: { code: "plan_limit" } });
    expect((await today(headers)).appointments).toMatchObject([{ id, missed }]);
  });

  it("rehearses for the next one after it has happened", async () => {
    const { headers, id, talk } = await over();
    await answer(headers, id, { outcome: "german" });
    const again = await json<Talk>(start(headers, { kind: "again", talkId: talk.id }));
    expect(again.appointment).toMatchObject({ day: null, outcome: null });
    expect(again.appointment!.id).not.toBe(id);
    expect(await progress(headers)).toEqual({ total: 1, german: 1 });
  });

  it("refuses nonsense, strangers, and rehearsing nothing", async () => {
    const { headers, id } = await over();
    const other = await signedInUser();
    expect((await answer(headers, id, { outcome: "great" })).status).toBe(400);
    expect((await answer(headers, id, {})).status).toBe(400);
    expect((await answer(headers, id, { outcome: "german", missed: "a".repeat(601) })).status).toBe(
      400,
    );
    expect((await answer(other.headers, id, { outcome: "german" })).status).toBe(404);
    expect((await answer(new Headers(), id, { outcome: "german" })).status).toBe(401);
    const nothing = { kind: "missed", appointmentId: id };
    expect((await start(headers, nothing)).status).toBe(404);
    await answer(headers, id, { outcome: "german", missed });
    expect((await start(other.headers, nothing)).status).toBe(404);
    expect((await today(other.headers)).allowance.talk.used).toBe(0);
  });

  it("keeps something new they didn't get, after an earlier one was rehearsed", async () => {
    const { headers, id, talk } = await over();
    await answer(headers, id, { outcome: "partly", missed });
    await rehearsed(headers, { kind: "missed", appointmentId: id });
    expect((await today(headers)).appointments).toEqual([]);
    const other = "And something about a Kündigungsfrist";
    // Another answer alone leaves the words as they are
    await answer(headers, id, { outcome: "english" });
    const kept = await env.DB.prepare("SELECT outcome, missed FROM appointment WHERE id = ?")
      .bind(id)
      .first();
    expect(kept).toEqual({ outcome: "english", missed });
    await answer(headers, id, { outcome: "partly", missed: other });
    expect((await today(headers)).appointments).toMatchObject([{ id, missed: other }]);
    const review = await json<Talk>(api(`/api/talks/${talk.id}`, { headers }));
    expect(review.appointment?.missed).toBe(other);
  });

  it("isn't written down for one that was moved in another tab", async () => {
    const { headers, id, talk } = await over();
    for (const day of [inDays(7), null]) {
      await put(headers, { talkId: talk.id, day });
      expect((await answer(headers, id, { outcome: "german", missed })).status).toBe(409);
      const { appointment } = await json<Talk>(api(`/api/talks/${talk.id}`, { headers }));
      expect(appointment).toMatchObject({ day, over: false, outcome: null, missed: "" });
    }
    expect(await progress(headers)).toEqual({ total: 0, german: 0 });
  });

  it("says so when it was deleted in another tab", async () => {
    const { user, headers, id, talk } = await over();
    const row = await loadTalk(env.DB, user.id, talk.id);
    await remove(headers, talk.id);
    expect((await answer(headers, id, { outcome: "german" })).status).toBe(404);
    // The other tab had already looked the rehearsal up
    await expect(setWhen(env.DB, row, { day: inDays(2), time: null })).rejects.toMatchObject({
      status: 404,
    });
  });
});
