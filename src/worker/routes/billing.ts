import { env } from "cloudflare:workers";
import { Hono } from "hono";

import { getBilling, paymentsEnabled, refreshBilling } from "../lib/billing.ts";
import { HttpError } from "../lib/errors.ts";
import { rateLimit, requireUser } from "../middleware.ts";
import type { AuthedEnv } from "../types.ts";

/**
 * GET  /api/billing          the user's plan, from D1
 * POST /api/billing/refresh  pull the plan from Polar now (after checkout)
 *
 * Checkout and the customer portal are Better Auth endpoints
 * (/api/auth/checkout, /api/auth/customer/portal), called through authClient.
 */
export const billingRoutes = new Hono<AuthedEnv>()
  .use(requireUser)
  .get("/", async (c) => c.json(await getBilling(env.DB, c.get("user").id)))
  .post("/refresh", rateLimit, async (c) => {
    if (!paymentsEnabled()) {
      throw new HttpError(503, "payments_off", "Payments aren't set up in this environment.");
    }
    await refreshBilling(env.DB, c.get("user").id);
    return c.json(await getBilling(env.DB, c.get("user").id));
  });
