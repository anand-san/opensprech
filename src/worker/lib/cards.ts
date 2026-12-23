/**
 * Flashcards on the FSRS scheduler: it estimates when each card is about to be
 * forgotten and brings it back just before.
 */
import { DefaultScheduler, Rating } from "ts-fsrs";

import type { Card, CardKind } from "@/shared/api.ts";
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

/**
 * Statements that add cards. A word already there is left alone; a mistake made
 * again comes back today, because it clearly isn't fixed.
 */
export async function addCards(
  db: D1Database,
  userId: string,
  cards: NewCard[],
  now = new Date(),
): Promise<D1PreparedStatement[]> {
  const fsrs = await getScheduler();
  return cards.map((card) => {
    const memory = fsrs.newCard({ now });
    return db
      .prepare(
        `INSERT INTO card (id, user_id, kind, key, front, back, example, wrong, topic, why, source, memory, due_at, created_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?13)
         ON CONFLICT (user_id, kind, key) DO UPDATE SET
           due_at = MIN(card.due_at, excluded.due_at), wrong = excluded.wrong, why = excluded.why
         WHERE card.kind = 'mistake'`,
      )
      .bind(
        memory.cardId,
        userId,
        card.kind,
        wordKey(card.front),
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
  });
}

const minutesUntil = (date: Date, now: Date) =>
  Math.max(1, Math.round((date.getTime() - now.getTime()) / 60_000));

/** Minutes until the card returns, for each answer. */
export async function preview(row: CardRow, now: Date): Promise<Record<GradeName, number>> {
  const fsrs = await getScheduler();
  const card = reviveMemory(row.memory);
  const at = (grade: GradeName) =>
    minutesUntil(fsrs.review({ card, grade: RATING[grade], now }).card.dueAt, now);
  return { again: at("again"), hard: at("hard"), good: at("good"), easy: at("easy") };
}

export async function gradeCard(row: CardRow, grade: GradeName, now: Date) {
  const fsrs = await getScheduler();
  const { card } = fsrs.review({ card: reviveMemory(row.memory), grade: RATING[grade], now });
  return {
    memory: JSON.stringify(card),
    dueAt: card.dueAt.toISOString(),
    reps: card.reps,
    lapses: card.lapses,
    stability: card.stability,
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
