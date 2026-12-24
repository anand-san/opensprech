import { env } from "cloudflare:workers";
import { describe, expect, it, vi } from "vite-plus/test";

import type { Card, Correction, Talk } from "@/shared/api.ts";
import {
  correctedLine,
  inSentences,
  isAbout,
  openingOf,
  saidRight,
  sentenceAround,
} from "@/shared/german/corrected.ts";
import { NOT_UNDERSTOOD } from "@/shared/schemas.ts";
import { holdBack, inTime, possible, reordered, sentenceCheck } from "@/worker/lib/heard.ts";
import { comesFrom, measure } from "@/worker/lib/review.ts";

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

  it("knows every place where the words were heard", () => {
    const line = "Ich habe Barr bestellt. Weil ich habe Barr verstanden.";
    const mistake = fix("Weil ich habe Barr verstanden", "Weil ich Barr verstanden habe");
    const { corrections, misheard } = holdBack([mistake], ["Barr"], [line]);
    expect(corrections).toEqual([]);
    expect(misheard[0]!.corrections).toEqual([mistake]);
    expect(saidRight(line, { corrections: [mistake], misheard: [{ heard: "Barr" }] })).toBe("");
    // The second one was understood
    const order = "Ich nehme ein Kaffee mit Barr, und dann ein Kaffee.";
    expect(isAbout(fix("ein Kaffee", ""), "ein Kaffee mit", [order])).toBe(false);
  });

  it("still knows the words when a correction has changed some of them", () => {
    const line = "Ich habe ein Kaffee mit Barr sein und ich habe kein Geld.";
    const misheard = [{ heard: "ein Kaffee mit Barr" }];
    const coffee = fix("ein Kaffee", "einen Kaffee");
    const money = fix("kein Geld", "kein Kleingeld");
    expect(saidRight(line, { corrections: [coffee, money], misheard })).toBe("");
    const review = { corrections: [money], dismissed: [coffee], misheard };
    expect(saidRight(line, review)).toBe("");
    expect(inSentences([line], review).map((s) => s.right)).toEqual(["kein Kleingeld"]);
  });

  it("shows the sentence it was heard in", () => {
    const lines = ["Guten Tag. Ein. Caba, taran, bitte. Danke.", "Ich brauche Caba morgen."];
    const place = { heard: "Caba", corrections: [] };
    expect(sentenceAround(lines, { ...place, heard: "Ein. Caba" })).toBe(
      "Ein. Caba, taran, bitte.",
    );
    // "I did say that" brings back this one
    const corrections = [fix("brauche Caba", "brauche Kaffee")];
    expect(sentenceAround(lines, { ...place, corrections })).toBe("Ich brauche Caba morgen.");
    expect(sentenceAround([], place)).toBe("Caba");
  });

  it("keeps words to learn that only share a common one", () => {
    const bereit = { de: "bereit sein", meaning: "to be ready" };
    expect(comesFrom("mit Barr sein", bereit)).toBe(false);
    expect(comesFrom("in the Shadowland", { de: "das Schattenreich", meaning: "shadowland" })).toBe(
      true,
    );
  });
});

describe("a quick answer instead of a thorough one", () => {
  const fails = () => Promise.reject(new Error("busy"));
  const never = () => new Promise<string>(() => {});
  const after = (ms: number) => () =>
    new Promise<string>((_, reject) => setTimeout(() => reject(new Error("busy")), ms));

  it("is asked for once, and nobody waits when both fail", async () => {
    const quick = vi.fn(fails);
    // With the wait still ahead, this test would time out
    await expect(inTime(fails, quick, 60_000)).rejects.toThrow("busy");
    expect(quick).toHaveBeenCalledTimes(1);
  });

  it("comes when the thorough one fails or takes too long", async () => {
    const quick = vi.fn(async () => "quick");
    expect(await inTime(fails, quick, 60_000)).toBe("quick");
    expect(await inTime(never, quick, 1)).toBe("quick");
    expect(await inTime(async () => "thorough", quick, 60_000)).toBe("thorough");
    expect(quick).toHaveBeenCalledTimes(2);
    // Late and failed as well: the quick one is on its way already
    const failing = vi.fn(after(20));
    await expect(inTime(after(10), failing, 1)).rejects.toThrow("busy");
    expect(failing).toHaveBeenCalledTimes(1);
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

  it("changes nothing in a longer sentence around the same words", () => {
    const opening = "Guten Tag, ich habe gelesen, dass der Termin morgen ist.";
    for (const to of ["Der Termin ist morgen", null]) {
      const recast = [{ from: "Der Termin morgen ist", to }];
      expect(saidRight(opening, { corrections: [], recast })).toBe(opening);
    }
  });

  it("is on no sheet when nobody could check it, and isn't asked about twice", async () => {
    const opening =
      "Guten Tag, ich habe eine Termin morgen, und ich komme zu spät weil ich habe keine Auto.";
    const found = {
      corrections: [fix("eine Termin", "einen Termin"), fix("keine Auto", "kein Auto")],
      misheard: [],
    };
    const right = correctedLine(opening, found.corrections);
    expect([...possible([opening], found).values()]).toContainEqual(
      expect.objectContaining({ right, fixes: 2 }),
    );
    const judge = vi.fn(async () => null);
    const recast = await sentenceCheck([opening], found, judge)(found);
    expect(judge).toHaveBeenCalledTimes(1);
    expect(recast).toEqual([{ from: right, to: null }]);
    expect(saidRight(opening, { ...found, recast })).toBe("");
  });

  it("is checked for each thing they may say they did say", () => {
    const said = "Ich rufe an, weil meine Heizung ist kaputt seit Barr Tage, in the Shadowland.";
    const review = {
      corrections: [corrections[0]!],
      misheard: [
        { heard: "Barr", corrections: [fix("seit Barr Tage", "seit drei Tagen")] },
        { heard: "in the Shadowland", corrections: [fix("in the Shadowland", "in der Wohnung")] },
      ],
    };
    const checked = [...possible([said], review).values()].map((s) => s.right);
    expect(checked).toEqual([
      "weil meine Heizung kaputt ist",
      "weil meine Heizung kaputt ist seit drei Tagen",
      "in der Wohnung.",
      "Ich rufe an, weil meine Heizung kaputt ist seit drei Tagen, in der Wohnung.",
    ]);
  });

  it("takes only a new order, never new words", () => {
    expect(reordered("Kann er kommen am Freitag?", "kann er am Freitag kommen")).toBe(
      "Kann er am Freitag kommen?",
    );
    expect(reordered("Kann er kommen am Freitag?", "Kann er am Montag kommen?")).toBeNull();
    expect(reordered("Kann er kommen?", "Kann er kommen?")).toBeNull();
    expect(reordered("Kann er kommen?", "")).toBeNull();
  });
});
