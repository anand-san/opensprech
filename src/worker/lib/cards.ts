/**
 * Flashcards on the FSRS scheduler: it estimates when each card is about to be
 * forgotten and brings it back just before.
 */
import { DefaultScheduler, Rating } from "ts-fsrs";

import type { Card, CardKind } from "@/shared/api.ts";
import { momentOf } from "@/shared/calendar.ts";
import { type Heard, inSentences } from "@/shared/german/corrected.ts";
import { wordKey } from "@/shared/german/text.ts";

import { localDay } from "./learner.ts";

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

/**
 * A mistake is learned in the sentence it was made in. Two mistakes in one
 * sentence make one card, or saying the first right would repeat the second.
 */
export const sentenceCards = (lines: string[], review: Heard, source: string): NewCard[] =>
  inSentences(lines, review).map(({ wrong, right, fixes }) => ({
    kind: "mistake",
    wrong,
    front: right,
    topic: fixes[0]!.topic,
    why: fixes.map((fix) => fix.why).join(" "),
    source,
  }));

/**
 * A conversation's cards after its corrections have changed. What somebody has
 * practised or edited since is theirs, and stays.
 */
export async function swapCards(
  db: D1Database,
  userId: string,
  before: NewCard[],
  after: NewCard[],
): Promise<D1PreparedStatement[]> {
  const without = (cards: NewCard[], others: NewCard[]) => {
    const keys = new Set(others.map(cardKey));
    return cards.filter((card) => !keys.has(cardKey(card)));
  };
  const added = without(after, before);
  const existing = await existingMistakes(db, userId, added);
  return [
    ...without(before, after).map((card) =>
      db
        .prepare(
          "DELETE FROM card WHERE user_id = ? AND kind = 'mistake' AND key = ? AND source = ? AND reps = 0",
        )
        .bind(userId, cardKey(card), card.source),
    ),
    ...(await addCards(
      db,
      userId,
      added.filter((card) => !existing.has(cardKey(card))),
    )),
  ];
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

/** Late enough that nobody is still up, early enough for breakfast. */
const MORNING = "04:00";

/**
 * Whoever practises in the evening finds the cards there the next morning. A
 * card that's back tomorrow at 18:24 leaves them with an empty page until then.
 */
function byMorning(due: Date, now: Date, timezone: string): Date {
  if (due.getTime() - now.getTime() < 20 * 3600_000) return due;
  const morning = momentOf(localDay(timezone, due), MORNING, timezone);
  return morning < due ? morning : due;
}

/** Minutes until the card returns, for each answer. */
export async function preview(row: CardRow, now: Date): Promise<Record<GradeName, number>> {
  const fsrs = await getScheduler();
  const at = (grade: GradeName) => minutesUntil(schedule(fsrs, row, grade, now).dueAt, now);
  return { again: at("again"), hard: at("hard"), good: at("good"), easy: at("easy") };
}

export async function gradeCard(
  row: CardRow,
  grade: GradeName,
  now: Date,
  timezone = "Europe/Berlin",
) {
  const fsrs = await getScheduler();
  const card = schedule(fsrs, row, grade, now);
  return {
    memory: JSON.stringify(card),
    dueAt: byMorning(card.dueAt, now, timezone).toISOString(),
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
  timezone?: string,
): Promise<D1PreparedStatement[]> {
  if (!ids.length) return [];
  const { results } = await db
    .prepare(`SELECT * FROM card WHERE user_id = ? AND id IN (SELECT value FROM json_each(?))`)
    .bind(userId, JSON.stringify(ids))
    .all<CardRow>();
  return Promise.all(
    results.map(async (row) => {
      const next = await gradeCard(row, "good", now, timezone);
      return db
        .prepare(
          "UPDATE card SET memory = ?, due_at = ?, reps = ?, lapses = ?, stability = ? WHERE id = ? AND user_id = ?",
        )
        .bind(next.memory, next.dueAt, next.reps, next.lapses, next.stability, row.id, userId);
    }),
  );
}
