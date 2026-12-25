/** A guest who never signed up is forgotten after this. The privacy page says so. */
const KEPT_DAYS = 30;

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
const KEYED = [
  "profile",
  "learning_plan",
  "topic_progress",
  "exam_outcome",
  "activity",
  "usage",
  "card",
];
const PLAIN = ["appointment", "talk", "exam_attempt", "letter", "live_call", "feedback"];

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
