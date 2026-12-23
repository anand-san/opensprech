/** People who try Moin without an account. */
import { env } from "cloudflare:workers";

import { HttpError } from "./errors.ts";

/**
 * What all guests together may start in 24 hours. A conversation takes about
 * 120 of the 10,000 neurons a day that are free, and those have to last for
 * the people with an account too.
 */
export const GUEST_BUDGET = 25;
/** A guest who never signed up is forgotten after this. The privacy page says so. */
const KEPT_DAYS = 30;

export async function checkGuestBudget(db: D1Database): Promise<void> {
  const used = await db
    .prepare(
      `SELECT COALESCE(SUM(usage.count), 0) AS used FROM usage JOIN "user" ON "user".id = usage.user_id
       WHERE usage.period = 'guest' AND julianday("user".createdAt) > julianday('now', '-1 day')`,
    )
    .first<number>("used");
  // Every e2e run makes a few guests, and they'd use it up by the afternoon
  const budget = env.APP_ENV === "development" ? GUEST_BUDGET * 100 : GUEST_BUDGET;
  if ((used ?? 0) >= budget) {
    throw new HttpError(
      403,
      "guest_limit",
      "Many people are trying Moin today. Create a free account and you can talk right away.",
    );
  }
}

/** Deletes old guests with everything they did. Runs whenever a new one starts. */
export async function forgetOldGuests(db: D1Database): Promise<void> {
  await db
    .prepare(
      `DELETE FROM "user" WHERE isAnonymous = 1 AND julianday(createdAt) < julianday('now', ?)`,
    )
    .bind(`-${KEPT_DAYS} days`)
    .run();
}

/* Everything a guest owns moves along when they sign in. */

/** Tables where the account may already have the same row: its own wins. */
const KEYED = ["profile", "topic_progress", "exam_outcome", "activity", "usage", "card"];
const PLAIN = ["talk", "exam_attempt", "letter", "live_call"];

export async function moveLearner(db: D1Database, from: string, to: string): Promise<void> {
  await db.batch([
    ...PLAIN.map((table) =>
      db.prepare(`UPDATE ${table} SET user_id = ?2 WHERE user_id = ?1`).bind(from, to),
    ),
    ...KEYED.map((table) =>
      db.prepare(`UPDATE OR IGNORE ${table} SET user_id = ?2 WHERE user_id = ?1`).bind(from, to),
    ),
  ]);
}
