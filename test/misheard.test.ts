import { env } from "cloudflare:workers";
import { describe, expect, it } from "vite-plus/test";

import type { Card, Correction, Talk } from "@/shared/api.ts";
import {
  inSentences,
  isAbout,
  openingOf,
  saidRight,
  sentenceAround,
} from "@/shared/german/corrected.ts";
import { NOT_UNDERSTOOD } from "@/shared/schemas.ts";
import { holdBack, reordered } from "@/worker/lib/heard.ts";
import { measure } from "@/worker/lib/review.ts";

import { api, post, signedInUser } from "./helpers.ts";

const GARBLED = "Kann ich mit Barr sein?";
const LINES = [
  "Guten Tag, ich brauche Hilfe in the Shadowland, seit drei Tage.",
  "Ich habe nicht Zeit am Morgen.",
  GARBLED,
];

/** A conversation as the browser wrote it down on a call. */
async function reviewed(headers: Headers, { spoken = true, lines = LINES } = {}) {
  const start = { kind: "scene", sceneId: "hausverwaltung-heizung-kalt", pace: "patient" };
  const { id } = await (await api("/api/talks", post(start, headers))).json<Talk>();
  await env.DB.batch(
    lines.map((text, i) =>
      env.DB.prepare(
        "INSERT INTO turn (id, talk_id, position, role, text, seconds) VALUES (?, ?, ?, 'learner', ?, ?)",
      ).bind(crypto.randomUUID(), id, i, text, spoken ? 3 : null),
    ),
  );
  return (await api(`/api/talks/${id}/finish`, post({}, headers))).json<Talk>();
}
const didSay = (id: string, headers: Headers, heard: string) =>
  api(`/api/talks/${id}/misheard`, post({ heard }, headers));
const mistakes = async (headers: Headers) =>
  (await (await api("/api/cards", { headers })).json<{ cards: Card[] }>()).cards.filter(
    (card) => card.kind === "mistake",
  );

const fix = (wrong: string, right: string): Correction => ({
  wrong,
  right,
  topic: "word-choice",
  why: `${wrong}.`,
  weight: "small",
});

describe("what was misheard", () => {
  it("is no correction, on no card and not on the sheet", async () => {
    const { headers } = await signedInUser();
    const talk = await reviewed(headers);
    const review = talk.review!;
    expect(review.misheard!.map((m) => [m.heard, m.corrections.length])).toEqual([
      ["mit Barr sein", 1],
      ["in the Shadowland", 0],
    ]);
    // The learner's own mistakes are still theirs
    expect(review.corrections.map((c) => c.wrong)).toEqual([
      "seit drei Tage",
      "Ich habe nicht Zeit",
    ]);
    const cards = await mistakes(headers);
    expect(cards.map((c) => c.front).toSorted()).toEqual([
      "Ich habe keine Zeit am Morgen.",
      "seit drei Tagen.",
    ]);
    // Nobody knows how they opened, so the sheet doesn't say
    expect(saidRight(openingOf(LINES), review)).toBe("");
    const counted = await env.DB.prepare(
      "SELECT COALESCE(SUM(mistakes), 0) AS n FROM topic_progress WHERE topic = 'word-choice'",
    ).first("n");
    expect(counted).toBe(0);
  });

  it("comes back when they did say it, and can be dismissed again", async () => {
    const { headers } = await signedInUser();
    const { id } = await reviewed(headers);
    const talk = await (await didSay(id, headers, "mit Barr sein")).json<Talk>();
    expect(talk.review!.corrections.map((c) => c.right)).toContain("in bar zahlen");
    expect(talk.review!.misheard!.map((m) => m.heard)).toEqual(["in the Shadowland"]);
    expect((await mistakes(headers)).map((c) => c.front)).toContain("Kann ich in bar zahlen?");
    const stored = await (await api(`/api/talks/${id}`, { headers })).json<Talk>();
    expect(stored.review).toEqual(talk.review);
    // Only once
    expect((await didSay(id, headers, "mit Barr sein")).status).toBe(404);

    const gone = await api(
      `/api/talks/${id}/corrections`,
      post({ wrong: "mit Barr sein" }, headers),
    );
    expect((await gone.json<Talk>()).review!.dismissed).toHaveLength(1);
    expect((await mistakes(headers)).map((c) => c.front)).not.toContain("Kann ich in bar zahlen?");
  });

  it("is only for the person who said it", async () => {
    const { headers } = await signedInUser();
    const { id } = await reviewed(headers);
    const other = await signedInUser();
    expect((await didSay(id, other.headers, "mit Barr sein")).status).toBe(404);
    expect((await didSay(id, new Headers(), "mit Barr sein")).status).toBe(401);
    expect((await didSay(id, headers, "")).status).toBe(400);
    expect((await didSay(id, headers, "nie gesagt")).status).toBe(404);
  });

  it("isn't looked for in what was typed", async () => {
    const { headers } = await signedInUser();
    const { review } = await reviewed(headers, { spoken: false });
    expect(review!.misheard).toEqual([]);
    expect(review!.corrections.map((c) => c.wrong)).toContain("mit Barr sein");
  });

  it("leaves a line that was taken back out of the numbers", () => {
    const turn = (text: string, seconds: number, thinking: number) => ({
      position: 0,
      role: "learner" as const,
      text,
      seconds,
      thinking,
    });
    const said = turn("Ich möchte zwei Brötchen und einen Kaffee, bitte.", 6, 2);
    expect(measure([said, turn(NOT_UNDERSTOOD, 8, 9)])).toEqual(measure([said]));
  });
});

describe("holding back", () => {
  it("only keeps back corrections of the misheard words", () => {
    const lines = ["Ich nehme ein Kaffee und ein lang.", "Dann ein Kaffee."];
    const { corrections, misheard } = holdBack(
      [fix("ein Kaffee", "einen Kaffee"), fix("ein lang", "ein langes")],
      ["ein lang"],
      lines,
    );
    expect(corrections.map((c) => c.wrong)).toEqual(["ein Kaffee"]);
    expect(misheard[0]!.corrections.map((c) => c.wrong)).toEqual(["ein lang"]);
    // Said again where it was understood, so it was said
    expect(isAbout(fix("ein Kaffee", ""), "ein Kaffee und", lines)).toBe(false);
  });

  it("shows the sentence it was heard in", () => {
    expect(sentenceAround(["Guten Tag. Ein. Caba, taran, bitte. Danke."], "Ein. Caba")).toBe(
      "Ein. Caba, taran, bitte.",
    );
    expect(sentenceAround([], "Caba")).toBe("Caba");
  });
});

describe("a sentence with several corrections", () => {
  const line = "Ich rufe an, weil meine Heizung ist kaputt seit drei Tage.";
  const corrections = [
    fix("weil meine Heizung ist kaputt", "weil meine Heizung kaputt ist"),
    fix("seit drei Tage", "seit drei Tagen"),
  ];
  const joined = "Ich rufe an, weil meine Heizung kaputt ist seit drei Tagen.";

  it("is put in the right order", () => {
    const to = "Ich rufe an, weil meine Heizung seit drei Tagen kaputt ist.";
    const review = { corrections, recast: [{ from: joined, to }] };
    expect(inSentences([line], review).map((s) => s.right)).toEqual([to]);
    expect(saidRight(line, review)).toBe(to);
  });

  it("falls apart into its corrections when it isn't right", () => {
    const review = { corrections, recast: [{ from: joined, to: null }] };
    expect(inSentences([line], review).map((s) => s.right)).toEqual([
      "weil meine Heizung kaputt ist",
      "seit drei Tagen",
    ]);
    expect(saidRight(`Guten Tag. ${line}`, review)).toBe("Guten Tag.");
  });

  it("takes only a new order, never new words", () => {
    expect(reordered("Kann er kommen am Freitag?", "kann er am Freitag kommen?")).toBe(
      "Kann er am Freitag kommen?",
    );
    expect(reordered("Kann er kommen am Freitag?", "Kann er am Montag kommen?")).toBeNull();
    expect(reordered("Kann er kommen?", "Kann er kommen?")).toBeNull();
    expect(reordered("Kann er kommen?", "")).toBeNull();
  });
});
