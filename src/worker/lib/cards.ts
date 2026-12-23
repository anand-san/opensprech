/**
 * Flashcards on the FSRS scheduler: it estimates when each card is about to be
 * forgotten and brings it back just before.
 */
import { DefaultScheduler, Rating } from "ts-fsrs";

import type { Card, CardKind, Correction } from "@/shared/api.ts";
import { wordKey } from "@/shared/german/text.ts";

export type GradeName = "again" | "hard" | "good" | "easy";
const RATING = {
  again: Rating.Again,
  hard: Rating.Hard,
  good: Rating.Good,
  easy: Rating.Easy,
} as const;

type Scheduler = Awaited<ReturnType<typeof DefaultScheduler>>;
/** What the scheduler remembers about a card. */
type Memory = Extract<Parameters<Scheduler["review"]>[0]["card"], { stabilityFast: number }>;
// The finished scheduler is kept, never the promise: see ensureMigrated in migrations.ts
let scheduler: Scheduler | undefined;

async function getScheduler(): Promise<Scheduler> {
  scheduler ??= await DefaultScheduler({
    desiredRetention: 0.9,
    learningSteps: ["10m"],
    relearningSteps: ["10m"],
    maximumInterval: 365,
  });
  return scheduler;
}

export interface CardRow {
  id: string;
  user_id: string;
  kind: CardKind;
  front: string;
  back: string;
  example: string;
  wrong: string | null;
  topic: string | null;
  why: string | null;
  source: string;
  memory: string;
  due_at: string;
  reps: number;
  lapses: number;
  stability: number;
  created_at: string;
}

export const toCard = (row: CardRow): Card => ({
  id: row.id,
  kind: row.kind,
  front: row.front,
  back: row.back,
  example: row.example,
  wrong: row.wrong,
  topic: row.topic,
  why: row.why,
  source: row.source,
  dueAt: row.due_at,
  reps: row.reps,
  lapses: row.lapses,
  stability: row.stability,
  createdAt: row.created_at,
});

function reviveMemory(json: string): Memory {
  const memory = JSON.parse(json) as Memory;
  return {
    ...memory,
    dueAt: new Date(memory.dueAt),
    lastReviewAt: memory.lastReviewAt ? new Date(memory.lastReviewAt) : null,
  };
}

export interface NewCard {
  kind: CardKind;
  front: string;
  back?: string;
  example?: string;
  wrong?: string;
  topic?: string;
  why?: string;
  source: string;
}

/** Longer than this, nobody says it from memory. */
const MAX_WORDS = 14;

/**
 * A mistake is learned in the sentence it was made in. Two mistakes in one
 * sentence make one card, or saying the first right would repeat the second.
 */
export function sentenceCards(
  lines: string[],
  corrections: Correction[],
  source: string,
): NewCard[] {
  const sentences = new Intl.Segmenter("de", { granularity: "sentence" });
  // A shorter quote inside a longer one often describes the same mistake
  const remaining = new Set(corrections.toSorted((a, b) => b.wrong.length - a.wrong.length));
  const cards: NewCard[] = [];
  for (const line of lines) {
    for (const { segment } of sentences.segment(line)) {
      const sentence = segment.trim();
      const edits: Edit[] = [];
      for (const fix of remaining) {
        const found = findWords(sentence, fix.wrong);
        if (!found) continue;
        remaining.delete(fix);
        const around = edits.find((e) => found.start < e.end && found.end > e.start);
        if (!around) edits.push({ ...found, fix });
        else {
          // Inside a longer one: its correction may still have this mistake in it
          const inside = findWords(around.fix.right, fix.wrong);
          if (inside) {
            const right = replace(around.fix.right, inside, fix.right);
            around.fix = { ...around.fix, right, why: `${around.fix.why} ${fix.why}` };
          }
        }
      }
      edits.sort((a, b) => a.start - b.start);
      for (const { start, end, edits: inside } of stretches(sentence, edits)) {
        cards.push({
          kind: "mistake",
          wrong: sentence.slice(start, end),
          front: corrected(sentence, start, end, inside),
          topic: inside[0]!.fix.topic,
          why: inside.map(({ fix }) => fix.why).join(" "),
          source,
        });
      }
    }
  }
  // Not found word for word in one sentence: better a short card than none
  return [
    ...cards,
    ...[...remaining].map(({ wrong, right, topic, why }) => ({
      kind: "mistake" as const,
      wrong,
      front: right,
      topic,
      why,
      source,
    })),
  ];
}

interface Edit {
  start: number;
  end: number;
  fix: Correction;
}

const wordsIn = (text: string) => [...text.matchAll(/[\p{L}\p{M}\d-]+/gu)];

function findWords(sentence: string, quote: string): { start: number; end: number } | null {
  const tokens = wordsIn(sentence);
  const wanted = wordKey(quote).split(" ");
  const at = tokens.findIndex((_, i) =>
    wanted.every((word, j) => word === wordKey(tokens[i + j]?.[0] ?? "")),
  );
  if (at < 0) return null;
  const last = tokens[at + wanted.length - 1]!;
  return { start: tokens[at]!.index, end: last.index + last[0].length };
}

/** The whole sentence, or in a long one the clause around each mistake. */
function stretches(sentence: string, edits: Edit[]) {
  if (!edits.length) return [];
  if (wordsIn(sentence).length <= MAX_WORDS) {
    return [{ start: 0, end: sentence.length, edits }];
  }
  const cut: { start: number; end: number; edits: Edit[] }[] = [];
  for (const edit of edits) {
    let start = sentence.lastIndexOf(",", edit.start) + 1;
    while (sentence[start] === " ") start++;
    const comma = sentence.indexOf(",", edit.end);
    let end = comma < 0 ? sentence.length : comma;
    if (wordsIn(sentence.slice(start, end)).length > MAX_WORDS) ({ start, end } = edit);
    const before = cut.at(-1);
    if (before && start < before.end) {
      before.end = Math.max(before.end, end);
      before.edits.push(edit);
    } else cut.push({ start, end, edits: [edit] });
  }
  return cut;
}

const bare = (text: string) => text.replace(/[.,!?;:…]+$/, "");

const replace = (text: string, at: { start: number; end: number }, right: string) =>
  text.slice(0, at.start) + bare(right) + text.slice(at.end);

function corrected(sentence: string, from: number, to: number, edits: Edit[]): string {
  let text = "";
  let at = from;
  for (const { start, end, fix } of edits) {
    const right = bare(fix.right);
    text += sentence.slice(at, start);
    text += start === 0 ? right.charAt(0).toUpperCase() + right.slice(1) : right;
    at = end;
  }
  return text + sentence.slice(at, to);
}

type CardIdentity = { kind: CardKind; front: string; wrong?: string | null };

export function cardKey(card: CardIdentity) {
  const front = wordKey(card.front);
  return card.kind === "mistake" ? JSON.stringify([wordKey(card.wrong ?? ""), front]) : front;
}

/** Older mistakes were keyed by the correction alone. Keep their review history. */
export async function existingMistakes(db: D1Database, userId: string, cards: CardIdentity[]) {
  const keys = cards
    .filter((c) => c.kind === "mistake")
    .flatMap((c) => [cardKey(c), wordKey(c.front)]);
  if (!keys.length) return new Map<string, CardRow>();
  const { results } = await db
    .prepare(
      "SELECT * FROM card WHERE user_id = ? AND kind = 'mistake' AND key IN (SELECT value FROM json_each(?))",
    )
    .bind(userId, JSON.stringify(keys))
    .all<CardRow>();
  return new Map(results.map((row) => [cardKey(row), row]));
}

/** A repeated mistake is a lapse. Leave words already on file alone. */
export async function addCards(
  db: D1Database,
  userId: string,
  cards: NewCard[],
  now = new Date(),
): Promise<D1PreparedStatement[]> {
  const fsrs = await getScheduler();
  const existing = await existingMistakes(db, userId, cards);
  return Promise.all(
    cards.map(async (card) => {
      const key = cardKey(card);
      const row = card.kind === "mistake" && existing.get(key);
      if (row) {
        const next = row.reps ? await gradeCard(row, "again", now) : { ...row, dueAt: row.due_at };
        return db
          .prepare(
            `UPDATE card SET key = ?, wrong = ?, why = ?, memory = ?, due_at = ?, reps = ?, lapses = ?, stability = ?
             WHERE id = ? AND user_id = ?`,
          )
          .bind(
            key,
            card.wrong ?? null,
            card.why ?? null,
            next.memory,
            next.dueAt,
            next.reps,
            next.lapses,
            next.stability,
            row.id,
            userId,
          );
      }
      const memory = fsrs.newCard({ now });
      return db
        .prepare(
          `INSERT INTO card (id, user_id, kind, key, front, back, example, wrong, topic, why, source, memory, due_at, created_at)
           VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?13)
           ON CONFLICT (user_id, kind, key) DO NOTHING`,
        )
        .bind(
          memory.cardId,
          userId,
          card.kind,
          key,
          card.front.trim(),
          card.back?.trim() ?? "",
          card.example?.trim() ?? "",
          card.wrong ?? null,
          card.topic ?? null,
          card.why ?? null,
          card.source,
          JSON.stringify(memory),
          now.toISOString(),
        );
    }),
  );
}

const minutesUntil = (date: Date, now: Date) =>
  Math.max(1, Math.round((date.getTime() - now.getTime()) / 60_000));

function schedule(fsrs: Scheduler, row: CardRow, grade: GradeName, now: Date) {
  const { card } = fsrs.review({ card: reviveMemory(row.memory), grade: RATING[grade], now });
  if (row.kind === "mistake" && row.reps < 2) {
    const days = row.reps === 0 ? 1 : 3;
    const latest = new Date(now.getTime() + days * 86_400_000);
    if (card.dueAt > latest) return { ...card, dueAt: latest, scheduledDays: days };
  }
  return card;
}

/** Minutes until the card returns, for each answer. */
export async function preview(row: CardRow, now: Date): Promise<Record<GradeName, number>> {
  const fsrs = await getScheduler();
  const at = (grade: GradeName) => minutesUntil(schedule(fsrs, row, grade, now).dueAt, now);
  return { again: at("again"), hard: at("hard"), good: at("good"), easy: at("easy") };
}

export async function gradeCard(row: CardRow, grade: GradeName, now: Date) {
  const fsrs = await getScheduler();
  const card = schedule(fsrs, row, grade, now);
  return {
    memory: JSON.stringify(card),
    dueAt: card.dueAt.toISOString(),
    reps: card.reps,
    lapses: card.lapses,
    // Even a very stable card is back in learning after a lapse.
    stability:
      row.kind === "mistake" && card.scheduleStatus === "learning" && card.stability >= 21
        ? card.scheduledDays
        : card.stability,
  };
}

/** Statements that count these cards as remembered. */
export async function gradeCards(
  db: D1Database,
  userId: string,
  ids: string[],
  now: Date,
): Promise<D1PreparedStatement[]> {
  if (!ids.length) return [];
  const { results } = await db
    .prepare(`SELECT * FROM card WHERE user_id = ? AND id IN (SELECT value FROM json_each(?))`)
    .bind(userId, JSON.stringify(ids))
    .all<CardRow>();
  return Promise.all(
    results.map(async (row) => {
      const next = await gradeCard(row, "good", now);
      return db
        .prepare(
          "UPDATE card SET memory = ?, due_at = ?, reps = ?, lapses = ?, stability = ? WHERE id = ? AND user_id = ?",
        )
        .bind(next.memory, next.dueAt, next.reps, next.lapses, next.stability, row.id, userId);
    }),
  );
}
