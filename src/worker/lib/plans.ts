import type { Metered } from "@/shared/plans.ts";
import { env } from "cloudflare:workers";

import { HttpError } from "./errors.ts";
import { secret } from "./secrets.ts";

/** Avoid keeping another copy of an email or IP address. */
export async function addressKey(address: string) {
  const input = new TextEncoder().encode(`${secret("BETTER_AUTH_SECRET")}:${address}`);
  return new Uint8Array(await crypto.subtle.digest("SHA-256", input)).toHex();
}

const GUEST_BUDGET = { all: 120, address: 8 };

/** A guest has one session. Count starts against the address that opened it. */
export async function useGuestAllowance(
  db: D1Database,
  userId: string,
  kind: Metered,
  limit: number,
) {
  const ip = await db
    .prepare("SELECT ipAddress FROM session WHERE userId = ?")
    .bind(userId)
    .first<string>("ipAddress");
  const key = await addressKey(ip ?? "unknown");
  // All local Playwright projects share an address and a database.
  const scale = env.APP_ENV === "development" && env.AI_MODE === "fake" ? 100 : 1;
  const [, usage] = await db.batch([
    db.prepare("DELETE FROM starts WHERE kind = 'guest' AND at <= unixepoch() - 86400"),
    db
      .prepare(`INSERT INTO usage (user_id, kind, period, count)
      SELECT ?1, ?2, 'guest', 1
      WHERE (SELECT COUNT(*) FROM starts WHERE kind = 'guest') < ?3
        AND (SELECT COUNT(*) FROM starts WHERE kind = 'guest' AND address = ?4) < ?5
      ON CONFLICT (user_id, kind, period) DO UPDATE SET count = count + 1 WHERE usage.count < ?6
      RETURNING count`)
      .bind(userId, kind, GUEST_BUDGET.all * scale, key, GUEST_BUDGET.address * scale, limit),
    db
      .prepare("INSERT INTO starts (kind, address) SELECT 'guest', ? WHERE changes() = 1")
      .bind(key),
  ]);
  if (!usage!.results.length) {
    throw new HttpError(
      403,
      "guest_limit",
      "You've reached the guest limit. Sign in for free to keep going.",
    );
  }
}
