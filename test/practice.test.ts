import { env } from "cloudflare:workers";
import { describe, expect, it } from "vite-plus/test";

import type { Card, Progress, Talk, Today } from "@/shared/api.ts";
import type { Heard } from "@/shared/german/corrected.ts";
import { matchSpoken } from "@/shared/german/text.ts";
import {
  addCards,
  type CardRow,
  gradeCard,
  gradeCards,
  type NewCard,
  sentenceCards,
} from "@/worker/lib/cards.ts";
import { localDay, strengthAfter } from "@/worker/lib/learner.ts";
import { chooseDrill } from "@/worker/routes/learner.ts";

import { api, post, setPlan, signedInUser } from "./helpers.ts";

describe("saying a correction", () => {
  const match = (heard: string) => matchSpoken("Ich muss arbeiten.", heard);
  it.each(["Ich muss zu arbeiten.", "Nein, ich muss arbeiten.", "Ich muss arbeiten gehen."])(
    "marks the extra word in %s",
    (heard) => expect(match(heard).filter((word) => !word.ok)).toHaveLength(1),
  );
  it("allows hesitations and repeated words", () => {
    expect(match("Ähm, ich, ich muss äh arbeiten, arbeiten.").every((w) => w.ok)).toBe(true);
  });
});

const mistake: NewCard = {
  kind: "mistake",
  front: "Ich brauche einen Termin.",
  wrong: "Ich brauche ein Termin.",
  topic: "akkusativ",
  source: "talk:1",
};
const cardsOf = async (headers: Headers) =>
  (await (await api("/api/cards", { headers })).json<{ cards: Card[] }>()).cards;

describe("what a sentence on a card means", () => {
  it("is asked once and stays on the card", async () => {
    const { headers, user } = await signedInUser();
    await env.DB.batch(await addCards(env.DB, user.id, [mistake]));
    const [card] = await cardsOf(headers);
    expect(card!.back).toBe("");
    const answer = await api(`/api/cards/${card!.id}/meaning`, post(undefined, headers));
    const { meaning } = await answer.json<{ meaning: string }>();
    expect(meaning).toContain("heating");
    expect((await cardsOf(headers))[0]!.back).toBe(meaning);
  });
});

describe("cards from corrections", () => {
  const fix = (wrong: string, right: string, topic = "verb-last") => ({
    wrong,
    right,
    topic,
    why: `why ${topic}`,
    weight: "noticeable" as const,
  });
  const cut = (line: string, ...fixes: ReturnType<typeof fix>[]) => after([line], fixes);
  const after = (
    lines: string[],
    corrections: ReturnType<typeof fix>[],
    dismissed: ReturnType<typeof fix>[] = [],
  ) =>
    sentenceCards(lines, { corrections, dismissed } as Heard, "talk:1").map((c) => [
      c.wrong,
      c.front,
    ]);

  it("doesn't teach what was misheard, also inside a longer correction", () => {
    const line = "Ich rufe an, weil ich habe ein Termin.";
    const verb = fix("weil ich habe ein Termin", "weil ich einen Termin habe");
    const article = fix("ein Termin", "einen Termin", "akkusativ");
    expect(after([line], [verb, article])).toEqual([
      [line, "Ich rufe an, weil ich einen Termin habe."],
    ]);
    expect(after([line], [verb], [article])).toEqual([
      ["Ich rufe an, weil ich habe einen Termin.", "Ich rufe an, weil ich einen Termin habe."],
    ]);
    // Nothing wrong is left of a correction that said the same
    expect(after([line], [fix("habe ein Termin", "habe einen Termin")], [article])).toEqual([]);
  });

  it("puts the correction back into its sentence", () => {
    expect(
      cut(
        "Guten Tag. Ich rufe an, weil meine Heizung ist kaputt. Danke.",
        fix("weil meine Heizung ist kaputt", "weil meine Heizung kaputt ist."),
      ),
    ).toEqual([
      [
        "Ich rufe an, weil meine Heizung ist kaputt.",
        "Ich rufe an, weil meine Heizung kaputt ist.",
      ],
    ]);
    expect(cut("wo wir treffen uns?", fix("wo wir treffen uns", "wo treffen wir uns"))).toEqual([
      ["wo wir treffen uns?", "Wo treffen wir uns?"],
    ]);
  });

  it("never asks for another mistake in the same sentence", () => {
    const [card, ...more] = sentenceCards(
      ["Die Heizung ist seit drei Tage kaputt und ich habe kein Schlüssel."],
      {
        corrections: [
          fix("kein Schlüssel", "keinen Schlüssel", "akkusativ"),
          fix("seit drei Tage", "seit drei Tagen", "dativ"),
          fix("drei Tage", "drei Tagen", "dativ"),
        ],
      } as Heard,
      "talk:1",
    );
    expect(more).toEqual([]);
    expect(card).toMatchObject({
      front: "Die Heizung ist seit drei Tagen kaputt und ich habe keinen Schlüssel.",
      topic: "dativ",
      why: "why dativ why akkusativ",
    });
  });

  it("doesn't leave a mistake inside a longer correction", () => {
    expect(
      cut(
        "Ich rufe an, weil die Heizung ist kaputt seit drei Tage.",
        fix("drei Tage", "drei Tagen", "dativ"),
        fix(
          "weil die Heizung ist kaputt seit drei Tage",
          "weil die Heizung seit drei Tage kaputt ist",
        ),
      ),
    ).toEqual([
      [
        "Ich rufe an, weil die Heizung ist kaputt seit drei Tage.",
        "Ich rufe an, weil die Heizung seit drei Tagen kaputt ist.",
      ],
    ]);
  });

  it("cuts long sentences at their commas, and falls back to the correction", () => {
    const long =
      "Also ich wollte fragen ob das geht, weil ich arbeite bis fünf, und dann komme ich mit der Bus nach Hause";
    expect(
      cut(
        long,
        fix("ich arbeite bis fünf", "ich bis fünf arbeite"),
        fix("mit der Bus", "mit dem Bus", "dativ"),
      ),
    ).toEqual([
      ["weil ich arbeite bis fünf", "weil ich bis fünf arbeite"],
      ["und dann komme ich mit der Bus nach Hause", "und dann komme ich mit dem Bus nach Hause"],
    ]);
    const endless = Array(20).fill("und").join(" ");
    expect(cut(`${endless} kein Schlüssel`, fix("kein Schlüssel", "keinen Schlüssel"))).toEqual([
      ["kein Schlüssel", "keinen Schlüssel"],
    ]);
    // Heard differently in the end: the correction still gets its card
    expect(cut("Etwas anderes.", fix("kein Schlüssel", "keinen Schlüssel"))).toEqual([
      ["kein Schlüssel", "keinen Schlüssel"],
    ]);
  });

  it("brings a new mistake back tomorrow and three days later, whatever was pressed", async () => {
    const { user, headers } = await signedInUser();
    const made = new Date(Date.now() - 86_400_000);
    await env.DB.batch(await addCards(env.DB, user.id, [mistake], made));
    const today = async () => (await (await api("/api/today", { headers })).json()) as Today;
    const [card] = await cardsOf(headers);
    expect((await today()).mistake).toEqual({
      id: card!.id,
      wrong: mistake.wrong,
      front: mistake.front,
      back: "",
    });
    const days = [];
    let now = new Date();
    for (let i = 0; i < 3; i++) {
      await api(`/api/cards/${card!.id}/review`, post({ grade: "easy" }, headers));
      const [{ dueAt }] = (await cardsOf(headers)) as [Card];
      const berlin = (at: Date) => Date.parse(localDay("Europe/Berlin", at));
      days.push((berlin(new Date(dueAt)) - berlin(now)) / 86_400_000);
      now = new Date();
    }
    expect(days.slice(0, 2)).toEqual([1, 3]);
    expect(days[2]).toBeGreaterThan(3);
    expect((await today()).mistake).toBeNull();
  });
});

describe("learning from cards", () => {
  it("brings them back in the morning, wherever that is", async () => {
    const { user } = await signedInUser();
    await env.DB.batch(await addCards(env.DB, user.id, [mistake]));
    const row = (await env.DB.prepare("SELECT * FROM card WHERE user_id = ?")
      .bind(user.id)
      .first<CardRow>())!;
    const due = async (now: string, zone?: string, grade: "good" | "again" = "good") =>
      (await gradeCard(row, grade, new Date(now), zone)).dueAt;
    expect(await due("2027-01-10T17:24:00Z")).toBe("2027-01-11T03:00:00.000Z");
    expect(await due("2027-07-10T17:24:00Z")).toBe("2027-07-11T02:00:00.000Z");
    expect(await due("2027-01-10T17:24:00Z", "America/New_York")).toBe("2027-01-11T09:00:00.000Z");
    // Still up at one: not again three hours later
    expect(await due("2027-01-10T00:10:00Z")).toBe("2027-01-11T00:10:00.000Z");
    // Forgotten: in ten minutes, as before
    expect(await due("2027-01-10T17:24:00Z", undefined, "again")).toBe("2027-01-10T17:34:00.000Z");
  });

  it("keeps two mistakes with the same correction separate, including after an edit", async () => {
    const { user, headers } = await signedInUser();
    const verb = {
      ...mistake,
      wrong: "Ich brauchen einen Termin.",
      topic: "present",
      source: "talk:2",
    };
    await env.DB.batch(await addCards(env.DB, user.id, [mistake, verb]));
    const cards = await cardsOf(headers);
    expect(cards).toHaveLength(2);
    const first = cards.find((card) => card.topic === mistake.topic)!;
    expect(first).toMatchObject(mistake);
    expect(cards).toContainEqual(expect.objectContaining(verb));
    const edit = { ...post({ front: "Ich brauche einen Termin!" }, headers), method: "PATCH" };
    expect((await api(`/api/cards/${first.id}`, edit)).status).toBe(200);
    await env.DB.batch(
      await addCards(env.DB, user.id, [{ ...mistake, wrong: "ich brauche ein Termin!" }]),
    );
    expect(await cardsOf(headers)).toHaveLength(2);
  });

  it.each([4, 7])("reopens a learned mistake after %i successful reviews", async (reviews) => {
    const { user, headers } = await signedInUser();
    let now = new Date("2025-01-01");
    await env.DB.batch(await addCards(env.DB, user.id, [mistake], now));
    const read = async () =>
      (await env.DB.prepare("SELECT * FROM card WHERE user_id = ?")
        .bind(user.id)
        .first<CardRow>())!;
    // Before the key included the mistake, the correction alone identified this card.
    await env.DB.prepare("UPDATE card SET key = 'ich brauche einen termin' WHERE user_id = ?")
      .bind(user.id)
      .run();
    let row = await read();
    for (let i = 0; i < reviews; i++) {
      await env.DB.batch(await gradeCards(env.DB, user.id, [row.id], now));
      row = await read();
      now = new Date(row.due_at);
    }
    expect(row.stability).toBeGreaterThan(21);
    await env.DB.batch(await addCards(env.DB, user.id, [mistake], now));
    const [card] = await cardsOf(headers);
    expect(card).toMatchObject({ id: row.id, reps: reviews + 1, lapses: 1 });
    expect(card!.stability).toBeLessThan(21);
    expect(JSON.parse((await read()).memory)).toMatchObject({
      reps: reviews + 1,
      lapses: 1,
      scheduleStatus: "learning",
      dueAt: card!.dueAt,
    });
    const progress = await (await api("/api/progress", { headers })).json<Progress>();
    expect(progress.cards).toMatchObject({ mistakes: 1, fixed: 0 });
  });

  it("only picks the learner's reviewed words, including ones just mastered", async () => {
    const { user, headers } = await signedInUser();
    const other = await signedInUser();
    const cards = Array.from({ length: 24 }, (_, i) => ({ front: `Wort ${i}` }));
    await api("/api/cards", post({ cards }, headers));
    await api("/api/cards", post({ cards: cards.slice(0, 3) }, other.headers));
    const ids = (await cardsOf(headers)).slice(0, 20).map((c) => c.id);
    await env.DB.prepare(
      "UPDATE card SET stability = 25 WHERE user_id = ? AND id IN (SELECT value FROM json_each(?))",
    )
      .bind(user.id, JSON.stringify(ids))
      .run();
    const start = (cardIds: string[]) =>
      api("/api/talks", post({ kind: "words", pace: "patient", cardIds }, headers));
    const talk = await (await start(ids)).json<Talk>();
    expect(talk.words).toHaveLength(4);
    expect(talk.words.every((w) => ids.includes(w.id))).toBe(true);
    expect((await start((await cardsOf(other.headers)).map((c) => c.id))).status).toBe(409);
    expect((await start([])).status).toBe(400);
  });
});

describe("what to practise today", () => {
  it("uses the learner's midnight, even when UTC is still on yesterday", () => {
    const topic = {
      topic: "dativ",
      practicedAt: "2026-12-22T23:30:00Z",
      strength: 0.2,
      mistakes: 1,
      correct: 1,
      wrong: 1,
    };
    expect(chooseDrill([topic], "B1", "2026-12-23", "Europe/Berlin").topic).not.toBe("dativ");
    expect(chooseDrill([topic], "B1", "2026-12-23", "America/New_York").topic).toBe("dativ");
  });

  it("brings a perfect topic back and starts the next round at its current strength", async () => {
    const { user, headers } = await signedInUser();
    const drill = (answers: boolean[]) =>
      api("/api/training", post({ topic: "dativ", answers }, headers));
    const today = async () => (await api("/api/today", { headers })).json<Today>();
    const strength = async () =>
      (await (await api("/api/progress", { headers })).json<Progress>()).topics[0]!.strength;
    await drill(Array.from({ length: 10 }, () => true));
    const fresh = await strength();
    expect(fresh).toBeGreaterThan(0.85);
    expect((await today()).drill.topic).not.toBe("dativ");
    await env.DB.prepare("UPDATE topic_progress SET practiced_at = ? WHERE user_id = ?")
      .bind(new Date(Date.now() - 21 * 86400000).toISOString(), user.id)
      .run();
    expect((await today()).drill).toMatchObject({ topic: "dativ", reason: "weak" });
    expect(await strength()).toBeCloseTo(fresh / 2);
    await drill([true]);
    expect(await strength()).toBeCloseTo(strengthAfter(fresh / 2, [true]));
  });

  it("saves a fast sprint in order as one drill", async () => {
    const { headers } = await signedInUser();
    const answers = Array.from({ length: 65 }, (_, i) => i < 60);
    const save = (list: boolean[]) =>
      api("/api/training", post({ topic: "gender", answers: list }, headers));
    expect((await save(answers)).status).toBe(204);
    const progress = await (await api("/api/progress", { headers })).json<Progress>();
    expect(progress.topics[0]).toMatchObject({
      correct: 60,
      wrong: 5,
      strength: strengthAfter(0, answers),
    });
    expect(progress.days.at(-1)?.counts.drill).toBe(1);
    expect((await save(Array.from({ length: 601 }, () => true))).status).toBe(400);
  });
});

describe("exam results", () => {
  it("keeps the zero range for an incomplete telc writing task", async () => {
    const { headers } = await signedInUser();
    const task = {
      examId: "telc-b1",
      partId: "brief",
      promptId: "besuch-mainz",
      text: "Ich habe heute keine Zeit.",
    };
    expect((await api("/api/exams/writing", post(task, headers))).status).toBe(201);
    const exams = await api("/api/exams", { headers });
    expect(await exams.json()).toMatchObject({
      readiness: { "telc-b1": [{}, { skill: "writing", score: { low: 0, high: 0 } }] },
    });
  });

  it("weights each bound using only the latest try at each part", async () => {
    const { user, headers } = await signedInUser();
    await setPlan(user.id, "plus");
    const full = "Wohnung ".repeat(90);
    for (const [partId, promptId, text] of [
      ["email-privat", "neuer-job", full],
      ["forum", "bargeld", full],
      ["email-formell", "verein", full],
      ["email-privat", "neuer-job", "Ich habe heute keine Zeit."],
    ]) {
      const task = { examId: "goethe-b1", partId, promptId, text };
      expect((await api("/api/exams/writing", post(task, headers))).status).toBe(201);
    }
    // 40% of the score is now 0–0. The remaining 60% is 67–83.
    expect(await (await api("/api/exams", { headers })).json()).toMatchObject({
      readiness: {
        "goethe-b1": [{}, { skill: "writing", score: { percent: 45, low: 40, high: 50 } }],
      },
    });
  });

  it("dismisses the reminder only for the selected exam, even if it wasn't passed", async () => {
    const { headers } = await signedInUser();
    const select = (examId: string) =>
      api("/api/profile", {
        ...post({ examId, examDate: "2025-01-01" }, headers),
        method: "PATCH",
      });
    const today = async () => (await api("/api/today", { headers })).json();
    await select("telc-b1");
    expect(await today()).toMatchObject({ examRecorded: false });
    await api("/api/exams/outcome", post({ examId: "telc-b1", passed: false }, headers));
    expect(await today()).toMatchObject({ examRecorded: true });
    await select("goethe-b1");
    expect(await today()).toMatchObject({ examRecorded: false });
  });
});
