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

/** A guest has one session. Count starts against the address that opened it. */
/** Words looked up, sentences checked, ideas and translations asked for by all guests at one address in a day. */
export const GUEST_EXTRAS_A_DAY = 300;

/** All local Playwright projects share an address and a database. */
const testScale = () => (env.APP_ENV === "development" && env.AI_MODE === "fake" ? 100 : 1);

/**
 * What guests can do as often as they like, unlike starting something. A script can make itself new
 * guests, so this counts by address.
 */
export async function countGuestExtra(db: D1Database, userId: string): Promise<void> {
  const ip = await db
    .prepare("SELECT ipAddress FROM session WHERE userId = ?")
    .bind(userId)
    .first<string>("ipAddress");
  const key = await addressKey(ip ?? "unknown");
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

export async function useGuestAllowance(
  db: D1Database,
  userId: string,
  kind: Metered,
  limit: number,
  /** Runs before, in the same transaction. The claim's result comes right after theirs. */
  first: D1PreparedStatement[],
) {
  const ip = await db
    .prepare("SELECT ipAddress FROM session WHERE userId = ?")
    .bind(userId)
    .first<string>("ipAddress");
  const key = await addressKey(ip ?? "unknown");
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
