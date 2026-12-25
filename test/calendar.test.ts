import { env } from "cloudflare:workers";
import { describe, expect, it } from "vite-plus/test";

import type { Appointment, ComingUp, Talk } from "@/shared/api.ts";
import {
  type CalendarEvent,
  calendarFile,
  googleLink,
  momentOf,
  planEvent,
  stillAhead,
} from "@/shared/calendar.ts";
import { calendarPath, mayOpen } from "@/worker/lib/calendar.ts";
import { addDays, localDay } from "@/worker/lib/learner.ts";

import { api, post, signedInUser } from "./helpers.ts";

const EVENT: CalendarEvent = {
  title: "Anruf bei der Versicherung",
  day: "2026-12-30",
  time: "10:30",
  timezone: "Europe/Berlin",
  note: "Your sentences for it:",
  link: "https://example.com/app/appointment/1",
};
const file = (change: Partial<CalendarEvent> = {}, now?: Date) =>
  calendarFile({ ...EVENT, ...change, uid: "1@opensprech", sequence: 3 }, now);

/** Reads it the way RFC 5545 says, and fails where a strict calendar would. */
function parse(text: string): Record<string, { params: string; value: string }> {
  expect(text.endsWith("\r\n")).toBe(true);
  expect(text.replaceAll("\r\n", "")).not.toMatch(/[\r\n]/);
  for (const line of text.split("\r\n")) {
    expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
  }
  const lines = text
    .replaceAll(/\r\n[ \t]/g, "")
    .trimEnd()
    .split("\r\n");
  expect(lines.slice(0, 2)).toEqual(["BEGIN:VCALENDAR", "VERSION:2.0"]);
  expect(lines.at(-1)).toBe("END:VCALENDAR");
  expect(lines.filter((line) => /^(BEGIN|END):VEVENT$/.test(line))).toHaveLength(2);
  const event = lines.slice(lines.indexOf("BEGIN:VEVENT") + 1, lines.indexOf("END:VEVENT"));
  const fields = event.map((line) => {
    const [, name, params, value] = /^([A-Z-]+)((?:;[A-Z-]+=[^:;]+)*):(.*)$/.exec(line)!;
    return [name!, { params: params!, value: value! }] as const;
  });
  const names = fields.map(([name]) => name);
  expect(new Set(names).size).toBe(names.length);
  expect(names).toEqual(expect.arrayContaining(["UID", "DTSTAMP", "DTSTART", "SUMMARY"]));
  return Object.fromEntries(fields);
}
const text = (value: string) =>
  value.replaceAll(/\\([\\;,nN])/g, (_, c: string) => (/n/i.test(c) ? "\n" : c));

describe("momentOf", () => {
  it("knows summer, winter and the nights in between", () => {
    const utc = (day: string, time: string, zone = "Europe/Berlin") =>
      momentOf(day, time, zone).toISOString().slice(0, 16);
    expect(utc("2026-12-30", "10:30")).toBe("2026-12-30T09:30");
    expect(utc("2027-07-01", "10:30")).toBe("2027-07-01T08:30");
    expect(utc("2027-01-01", "00:15")).toBe("2026-12-31T23:15");
    // Clocks go forward on 28 March 2027 at 2:00, and back on 31 October at 3:00
    expect(utc("2027-03-28", "01:59")).toBe("2027-03-28T00:59");
    expect(utc("2027-03-28", "03:00")).toBe("2027-03-28T01:00");
    expect(utc("2027-03-28", "02:30")).toBe("2027-03-28T01:30");
    expect(utc("2027-10-31", "01:30")).toBe("2027-10-30T23:30");
    expect(utc("2027-10-31", "03:30")).toBe("2027-10-31T02:30");
    expect(utc("2026-12-30", "10:30", "America/New_York")).toBe("2026-12-30T15:30");
    expect(utc("2026-12-30", "10:30", "Asia/Kolkata")).toBe("2026-12-30T05:00");
    expect(utc("2026-12-30", "10:30", "Pacific/Auckland")).toBe("2026-12-29T21:30");
  });
});

describe("calendarFile", () => {
  it("says when it is, in a time every calendar understands", () => {
    const event = parse(file({}, new Date("2026-12-24T18:00:05.123Z")));
    expect(event.DTSTART).toEqual({ params: "", value: "20261230T093000Z" });
    expect(event.DTEND).toEqual({ params: "", value: "20261230T100000Z" });
    expect(event.DTSTAMP?.value).toBe("20261224T180005Z");
    expect(event.UID?.value).toBe("1@opensprech");
    expect(event.SEQUENCE?.value).toBe("3");
    expect(event.URL?.value).toBe(EVENT.link);
    expect(text(event.DESCRIPTION!.value)).toBe(`${EVENT.note}\n${EVENT.link}`);
  });

  it("is a whole day without a time", () => {
    const event = parse(file({ day: "2026-12-31", time: null }));
    expect(event.DTSTART).toEqual({ params: ";VALUE=DATE", value: "20261231" });
    expect(event.DTEND).toEqual({ params: ";VALUE=DATE", value: "20270101" });
    expect(event.TRANSP?.value).toBe("TRANSPARENT");
  });

  it("carries any title through, and nobody can write their own lines into it", () => {
    for (const title of [
      "Büro; Termin, Zimmer 3\\4",
      "Übergabegespräch über die Schönheitsreparaturen bei der Wohnungsübergabe mit Frau Müller-Lüdenscheidt",
      "👩🏽‍⚕️".repeat(12),
      "Termin\r\nATTENDEE:mailto:a@example.com\nEND:VEVENT",
    ]) {
      expect(text(parse(file({ title })).SUMMARY!.value)).toBe(title.replaceAll("\r\n", "\n"));
    }
  });
});

describe("googleLink", () => {
  it("fills in the form", () => {
    const link = new URL(googleLink({ ...EVENT, title: "Büro & Termin #1" }));
    expect(link.origin + link.pathname).toBe("https://calendar.google.com/calendar/render");
    expect(Object.fromEntries(link.searchParams)).toEqual({
      action: "TEMPLATE",
      text: "Büro & Termin #1",
      dates: "20261230T093000Z/20261230T100000Z",
      details: `${EVENT.note}\n${EVENT.link}`,
    });
    expect(googleLink({ ...EVENT, time: null })).toContain("dates=20261230%2F20261231");
  });
});

describe("GET /api/calendar/appointment", () => {
  const inDays = (days: number) => addDays(localDay("Europe/Berlin"), days);
  async function appointment(when: object) {
    const { user, headers } = await signedInUser();
    const response = await api(
      "/api/talks",
      post(
        {
          kind: "rehearsal",
          situation: "I have to call my insurance because of water damage.",
          mode: "outgoing-call",
          pace: "real",
          ...when,
        },
        headers,
      ),
    );
    return { user, headers, talk: await response.json<Talk>() };
  }

  it("opens without a session, because iPhones hand it to another app", async () => {
    const { headers, talk } = await appointment({ day: inDays(3), time: "10:30" });
    const { id, file: path } = talk.appointment!;
    const response = await api(path);
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("text/calendar; charset=utf-8");
    expect(response.headers.get("content-disposition")).toMatch(/^inline; filename="\w+\.ics"$/);
    expect(response.headers.get("cache-control")).toContain("no-store");
    const event = parse(await response.text());
    expect(text(event.SUMMARY!.value)).toBe(talk.briefing.title);
    expect(event.DTSTART?.value).toBe(
      momentOf(inDays(3), "10:30", "Europe/Berlin")
        .toISOString()
        .replace(/[-:]|\.\d+/g, ""),
    );
    expect(event.URL?.value).toMatch(new RegExp(`^https?://[^/]+/app/appointment/${id}$`));

    // Moved: the same event, newer
    await env.DB.prepare("UPDATE appointment SET created_at = ? WHERE id = ?")
      .bind(new Date(Date.now() - 60_000).toISOString(), id)
      .run();
    await api("/api/appointments", {
      ...post({ talkId: talk.id, day: inDays(5) }, headers),
      method: "PUT",
    });
    const moved = parse(await (await api(path)).text());
    expect(moved.UID).toEqual(event.UID);
    expect(Number(moved.SEQUENCE!.value)).toBeGreaterThan(Number(event.SEQUENCE!.value));
    expect(moved.DTSTART).toEqual({
      params: ";VALUE=DATE",
      value: inDays(5).replaceAll("-", ""),
    });
  });

  it("needs the right key, for this one, and only for a while", async () => {
    const mine = await appointment({ day: inDays(3) });
    const other = await appointment({ day: inDays(3) });
    const path = mine.talk.appointment!.file;
    const { id } = mine.talk.appointment!;
    const wrong = [
      `/api/calendar/appointment/${id}.ics`,
      path.replace(/key=.*/, "key="),
      path.replace(/key=.{4}/, "key=AAAA"),
      path.replace(/until=\d+/, "until=99999999999"),
      path.replace(id, other.talk.appointment!.id),
      (await calendarPath("next", id)).replace("/next/", "/appointment/"),
      await calendarPath("appointment", id, Date.now() - 4 * 86_400_000),
      await calendarPath("appointment", crypto.randomUUID()),
    ];
    for (const one of wrong) expect((await api(one)).status, one).toBe(404);
    // Being signed in as somebody else, or as the owner, changes nothing
    expect((await api(wrong[0]!, { headers: other.headers })).status).toBe(404);
    expect((await api(path)).status).toBe(200);
  });

  it("is gone with the date and with the rehearsal", async () => {
    const { headers, talk } = await appointment({ day: inDays(3) });
    const { file: path } = talk.appointment!;
    const set = async (day: string | null) =>
      (
        await api("/api/appointments", {
          ...post({ talkId: talk.id, day }, headers),
          method: "PUT",
        })
      ).json<Appointment>();
    await set(null);
    expect((await api(path)).status).toBe(404);
    await set(inDays(1));
    expect((await api(path)).status).toBe(200);
    await api(`/api/talks/${talk.id}`, { ...post({}, headers), method: "DELETE" });
    expect((await api(path)).status).toBe(404);
  });

  it("works for at least two days", async () => {
    const now = Date.parse("2026-12-24T23:59:59Z");
    const query = Object.fromEntries(
      new URL(await calendarPath("appointment", "1", now), "https://example.com").searchParams,
    );
    expect(await mayOpen("appointment", "1", query, now + 2 * 86_400_000)).toBe(true);
    expect(await mayOpen("appointment", "1", query, now + 3 * 86_400_000)).toBe(false);
    expect(await calendarPath("appointment", "1", now)).toBe(
      await calendarPath("appointment", "1", now - 3600_000),
    );
  });

  it("leads to the latest sheet, for its owner", async () => {
    const { headers, talk } = await appointment({ day: inDays(1) });
    const { id } = talk.appointment!;
    const get = (who: Headers) => api(`/api/appointments/${id}`, { headers: who });
    expect(await (await get(headers)).json<ComingUp>()).toMatchObject({ id, sheetId: null });
    await (
      await api(
        `/api/talks/${talk.id}/turn`,
        post({ text: "Guten Tag, ich rufe an, weil meine Heizung ist kaputt." }, headers),
      )
    ).text();
    await api(`/api/talks/${talk.id}/finish`, post({}, headers));
    expect(await (await get(headers)).json<ComingUp>()).toMatchObject({ sheetId: talk.id });
    expect((await get((await signedInUser()).headers)).status).toBe(404);
    expect((await get(new Headers())).status).toBe(401);
  });
});

describe("GET /api/calendar/next", () => {
  it("puts what happened next where they want it", async () => {
    const { headers } = await signedInUser();
    const scene = { kind: "scene", sceneId: "neu-im-haus", pace: "patient" };
    const { id } = await (await api("/api/talks", post(scene, headers))).json<Talk>();
    const text = "Guten Tag, ich rufe an, weil meine Heizung ist kaputt.";
    await (await api(`/api/talks/${id}/turn`, post({ text }, headers))).text();
    const talk = await (await api(`/api/talks/${id}/finish`, post({}, headers))).json<Talk>();
    const { file: path, title, teaser } = talk.next!;

    const response = await api(`${path}&day=2027-01-08&time=18:00`);
    expect(response.headers.get("content-type")).toBe("text/calendar; charset=utf-8");
    const event = parse(await response.text());
    expect(event.DTSTART?.value).toBe("20270108T170000Z");
    expect(event.SUMMARY!.value.replaceAll("\\", "")).toBe(title);
    expect(event.DESCRIPTION!.value.replaceAll("\\", "")).toContain(teaser);
    expect(event.URL?.value).toMatch(new RegExp(`/app/talk/${id}$`));
    expect(parse(await (await api(`${path}&day=2027-01-08`)).text()).DTSTART?.value).toBe(
      "20270108",
    );

    expect((await api(path)).status).toBe(400);
    expect((await api(`${path}&day=soon`)).status).toBe(400);
    expect((await api(`${path.replace(/key=.*/, "key=")}&day=2027-01-08`)).status).toBe(404);
    expect((await api(await calendarPath("next", crypto.randomUUID()))).status).toBe(400);
    await api(`/api/talks/${id}`, { ...post({}, headers), method: "DELETE" });
    expect((await api(`${path}&day=2027-01-08`)).status).toBe(404);
  });
});

describe("the next conversation of a learning plan", () => {
  const step = { kind: "scene", title: "Paket beim Nachbarn abholen", why: "To get going." };
  const link = (change: object, day: string, time: string, zone = "Europe/Berlin") =>
    new URL(
      googleLink(planEvent({ ...step, ...change, day, time }, zone, "https://opensprech.example")),
    );

  it("is a quarter of an hour, with the reason and the way back", () => {
    const url = link({}, "2026-12-26", "19:00");
    expect(url.origin + url.pathname).toBe("https://calendar.google.com/calendar/render");
    expect(Object.fromEntries(url.searchParams)).toEqual({
      action: "TEMPLATE",
      text: "OpenSprech: Paket beim Nachbarn abholen",
      dates: "20261226T180000Z/20261226T181500Z",
      details: "To get going.\nhttps://opensprech.example/app",
    });
  });

  it("knows the clock: summer, other places, and the end of the day", () => {
    const dates = (...at: [string, string, string?]) => link({}, ...at).searchParams.get("dates");
    expect(dates("2027-07-01", "19:00")).toBe("20270701T170000Z/20270701T171500Z");
    expect(dates("2027-07-01", "19:00", "Asia/Kolkata")).toBe("20270701T133000Z/20270701T134500Z");
    expect(dates("2026-12-31", "23:50")).toBe("20261231T225000Z/20261231T230500Z");
    expect(dates("2026-12-31", "23:50", "America/New_York")).toBe(
      "20270101T045000Z/20270101T050500Z",
    );
    // The night the clocks go forward: 2:30 doesn't exist
    expect(dates("2027-03-28", "02:30")).toBe("20270328T013000Z/20270328T014500Z");
  });

  it("says nothing about their own conversation", () => {
    const own = { kind: "own", title: null, why: "Before the real one tomorrow." };
    const { searchParams } = link(own, "2026-12-26", "19:00");
    expect(searchParams.get("text")).toBe("OpenSprech: my own conversation");
    expect(searchParams.get("details")).not.toContain("tomorrow");
    const words = link({ kind: "words", title: null }, "2026-12-26", "19:00");
    expect(words.searchParams.get("text")).toBe("OpenSprech: a conversation around my words");
  });

  it("never starts in the past", () => {
    const at = (now: string, time: string) =>
      stillAhead("2026-12-25", time, "Europe/Berlin", new Date(now));
    expect(at("2026-12-25T10:00:00Z", "19:00")).toEqual({ day: "2026-12-25", time: "19:00" });
    expect(at("2026-12-25T18:20:00Z", "19:00")).toEqual({ day: "2026-12-25", time: "20:00" });
    expect(at("2026-12-25T18:00:00Z", "19:00")).toEqual({ day: "2026-12-25", time: "20:00" });
    // 23:10 in Berlin
    expect(at("2026-12-25T22:10:00Z", "19:00")).toEqual({ day: "2026-12-26", time: "19:00" });
  });
});
