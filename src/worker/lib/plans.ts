import type { Metered } from "@/shared/plans.ts";
import { env } from "cloudflare:workers";

import { HttpError } from "./errors.ts";
import { secret } from "./secrets.ts";

/** Avoid keeping another copy of an email or IP address. */
export async function addressKey(address: string) {
  const input = new TextEncoder().encode(`${secret("BETTER_AUTH_SECRET")}:${address}`);
  return new Uint8Array(await crypto.subtle.digest("SHA-256", input)).toHex();
}

/**
 * Starts a day, also those where nothing was said. What costs money has its own
 * limit (LIVE_MINUTES_A_DAY), so this leaves room for a German class on one network.
 */
export const GUEST_BUDGET = { all: 600, address: 30 };

/** A guest has one session. What they use counts against the address that opened it. */
export async function guestAddress(db: D1Database, userId: string): Promise<string> {
  const ip = await db
    .prepare("SELECT ipAddress FROM session WHERE userId = ?")
    .bind(userId)
    .first<string>("ipAddress");
  return addressKey(ip ?? "unknown");
}

/** Words looked up, sentences checked, ideas and translations asked for by all guests at one address in a day. */
export const GUEST_EXTRAS_A_DAY = 300;

/** All local Playwright projects share an address and a database. */
export const testScale = () => (env.APP_ENV === "development" && env.AI_MODE === "fake" ? 100 : 1);

/**
 * What guests can do as often as they like, unlike starting something. A script can make itself new
 * guests, so this counts by address.
 */
export async function countGuestExtra(db: D1Database, userId: string): Promise<void> {
  const key = await guestAddress(db, userId);
  const [, counted] = await db.batch([
    db.prepare("DELETE FROM starts WHERE kind = 'extra' AND at <= unixepoch() - 86400"),
    db
      .prepare(
        `INSERT INTO starts (kind, address) SELECT 'extra', ?1
         WHERE (SELECT COUNT(*) FROM starts WHERE kind = 'extra' AND address = ?1) < ?2`,
      )
      .bind(key, GUEST_EXTRAS_A_DAY * testScale()),
  ]);
  if (!counted!.meta.changes) {
    throw new HttpError(
      429,
      "guest_limit",
      "That's as much as works without an account today. Sign in for free to go on.",
    );
  }
}

/**
 * Minutes of sound turned into text in a day. The free allowance for all is
 * about 210, and the backup model lives on what's left of it.
 */
export const SOUND_A_DAY = { address: 40, account: 60, everybody: 180 };

/** Adds to today's count, or doesn't when it would go over the limit. */
async function addToday(db: D1Database, kind: string, amount: number, limit: number) {
  const row = await db
    .prepare(
      `INSERT INTO day_total (kind, day, count) SELECT ?1, date('now'), ?2 WHERE ?2 <= ?3
       ON CONFLICT (kind, day) DO UPDATE SET count = count + ?2 WHERE count + ?2 <= ?3
       RETURNING count`,
    )
    .bind(kind, amount, limit)
    .first();
  return row !== null;
}

/** An account keeps its count when it's deleted and made again, so this goes by email. */
const accountKey = (email: string) => addressKey(email.trim().toLowerCase());

export async function countSound(db: D1Database, userId: string, seconds: number): Promise<void> {
  const user = await db
    .prepare('SELECT email, isAnonymous FROM "user" WHERE id = ?')
    .bind(userId)
    .first<{ email: string; isAnonymous: number | null }>();
  if (!user) throw new HttpError(401, "unauthorized", "Sign in to continue.");
  const guest = Boolean(user.isAnonymous);
  const key = guest ? await guestAddress(db, userId) : await accountKey(user.email);
  const amount = Math.ceil(seconds);
  const own = (guest ? SOUND_A_DAY.address : SOUND_A_DAY.account) * 60 * testScale();
  if (!(await addToday(db, `sound:${key}`, amount, own))) {
    throw new HttpError(
      429,
      "sound_limit",
      "That was a lot of speaking for one day. You can still type.",
    );
  }
  if (!(await addToday(db, "sound", amount, SOUND_A_DAY.everybody * 60 * testScale()))) {
    console.error("Everybody's minutes of speech recognition for today are used up");
    throw new HttpError(
      429,
      "full_today",
      "So many people are speaking today that our ears are full. You can still type.",
    );
  }
}

/** Deleting an account and making it again doesn't start the day's model calls over. */
export async function keepCalls(db: D1Database, user: { id: string; email: string }) {
  await db
    .prepare(
      `INSERT INTO day_total (kind, day, count)
       SELECT ?1, period, count FROM usage WHERE user_id = ?2 AND kind = 'call' AND period = date('now')
       ON CONFLICT (kind, day) DO UPDATE SET count = MAX(count, excluded.count)`,
    )
    .bind(`call:${await accountKey(user.email)}`, user.id)
    .run();
}

export async function returnCalls(db: D1Database, user: { id: string; email: string }) {
  await db
    .prepare(
      `INSERT OR IGNORE INTO usage (user_id, kind, period, count)
       SELECT ?2, 'call', day, count FROM day_total WHERE kind = ?1 AND day = date('now')`,
    )
    .bind(`call:${await accountKey(user.email)}`, user.id)
    .run();
}

/** Hashed addresses are only needed while their day counts. */
export async function forgetDays(db: D1Database): Promise<void> {
  await db.batch([
    db.prepare("DELETE FROM day_total WHERE day < date('now')"),
    db.prepare("DELETE FROM starts WHERE at <= unixepoch() - 86400"),
    db
      .prepare("UPDATE live_call SET address = NULL WHERE address IS NOT NULL AND started_at < ?")
      .bind(new Date(Date.now() - 86_400_000).toISOString()),
  ]);
}

export async function useGuestAllowance(
  db: D1Database,
  userId: string,
  kind: Metered,
  limit: number,
  /** Runs before, in the same transaction. The claim's result comes right after theirs. */
  first: D1PreparedStatement[],
) {
  const key = await guestAddress(db, userId);
  // Looking at a second scene isn't a second guest
  const known = "EXISTS (SELECT 1 FROM talk WHERE user_id = ?1)";
  const scale = testScale();
  return db.batch([
    ...first,
    db
      .prepare(`INSERT INTO usage (user_id, kind, period, count)
      SELECT ?1, ?2, 'guest', 1
      WHERE ${known}
        OR (SELECT COUNT(*) FROM starts WHERE kind = 'guest' AND at > unixepoch() - 86400) < ?3
        AND (SELECT COUNT(*) FROM starts WHERE kind = 'guest' AND address = ?4 AND at > unixepoch() - 86400) < ?5
      ON CONFLICT (user_id, kind, period) DO UPDATE SET count = count + 1 WHERE usage.count < ?6
      RETURNING count`)
      .bind(userId, kind, GUEST_BUDGET.all * scale, key, GUEST_BUDGET.address * scale, limit),
    db
      .prepare(
        `INSERT INTO starts (kind, address) SELECT 'guest', ?2 WHERE changes() = 1 AND NOT ${known}`,
      )
      .bind(userId, key),
    db.prepare("DELETE FROM starts WHERE kind = 'guest' AND at <= unixepoch() - 86400"),
  ]);
}
