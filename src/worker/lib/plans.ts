import type { Metered } from "@/shared/plans.ts";
import { env } from "cloudflare:workers";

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
  // All local Playwright projects share an address and a database.
  const scale = env.APP_ENV === "development" && env.AI_MODE === "fake" ? 100 : 1;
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
