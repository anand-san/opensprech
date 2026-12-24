/**
 * Which plan each user is on, mirrored from Polar into D1 so feature checks
 * are one local query instead of a call to Polar.
 *
 * Polar sends `customer.state_changed` with the customer's whole state
 * whenever anything about it changes; `saveCustomerState` stores the plan it
 * implies. `refreshBilling` pulls the same state on demand, for the moment
 * right after checkout when the webhook may not have arrived yet.
 */
import { env } from "cloudflare:workers";
import { PolarClientError } from "@polar-sh/sdk";
import { createPolarCore } from "@polar-sh/sdk/2026-10";
import {
  deleteExternalCustomers,
  getStateExternalCustomers,
} from "@polar-sh/sdk/2026-10/services/customers";

import type { Billing } from "@/shared/api.ts";
import { PLANS, type PlanSlug, isPlanSlug } from "@/shared/plans.ts";

import { secret } from "./secrets.ts";

/** The parts of Polar's customer state this needs (snake_case, as Polar sends it). */
export interface CustomerState {
  external_id?: string | null;
  active_subscriptions: Array<{
    id: string;
    status: string;
    product_id: string;
    current_period_end: string | null;
    cancel_at_period_end: boolean;
  }>;
}

export function paymentsEnabled(): boolean {
  return Boolean(secret("POLAR_ACCESS_TOKEN") && secret("POLAR_WEBHOOK_SECRET"));
}

export function polarClient() {
  return createPolarCore({
    accessToken: secret("POLAR_ACCESS_TOKEN"),
    environment: env.POLAR_SERVER === "production" ? "production" : "sandbox",
  });
}

/** Plan slugs that have a Polar product in this environment, for checkout. */
export function polarProducts(): Array<{ slug: PlanSlug; productId: string }> {
  return Object.entries(env.POLAR_PRODUCTS as Record<string, string>)
    .filter(([slug, productId]) => productId && isPlanSlug(slug))
    .map(([slug, productId]) => ({ slug: slug as PlanSlug, productId }));
}

/** The plan a customer state grants: the first active subscription to a known product. */
export function planFromState(state: CustomerState) {
  const products = new Map(polarProducts().map((p) => [p.productId, p.slug]));
  for (const subscription of state.active_subscriptions) {
    const plan = products.get(subscription.product_id);
    if (plan) return { plan, subscription };
  }
  return { plan: "free" as const, subscription: undefined };
}

/**
 * Store what a customer state means for its user. `observedAt` orders
 * updates: webhooks can arrive out of order, and an older state never
 * replaces a newer one.
 */
export async function saveCustomerState(db: D1Database, state: CustomerState, observedAt: string) {
  const userId = state.external_id;
  if (!userId) return; // A customer created outside the app; nothing to link it to.
  const { plan, subscription } = planFromState(state);
  await db
    .prepare(
      `INSERT INTO billing (user_id, plan, status, subscription_id, current_period_end, cancel_at_period_end, updated_at)
       -- Polar's last word on somebody can come after they deleted their account
       SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7 WHERE EXISTS (SELECT 1 FROM "user" WHERE id = ?1)
       ON CONFLICT (user_id) DO UPDATE SET
         plan = excluded.plan, status = excluded.status, subscription_id = excluded.subscription_id,
         current_period_end = excluded.current_period_end, cancel_at_period_end = excluded.cancel_at_period_end,
         updated_at = excluded.updated_at
       WHERE excluded.updated_at >= billing.updated_at`,
    )
    .bind(
      userId,
      plan,
      subscription?.status ?? null,
      subscription?.id ?? null,
      subscription?.current_period_end ?? null,
      subscription?.cancel_at_period_end ? 1 : 0,
      // Compared as text, so always written the same way
      new Date(observedAt).toISOString(),
    )
    .run();
}

/** Fetch the user's state from Polar now and store it. */
export async function refreshBilling(db: D1Database, userId: string) {
  const state = await getStateExternalCustomers(polarClient())(userId);
  await saveCustomerState(db, state, new Date().toISOString());
}

/** Whether somebody pays, also while selling is switched off here. */
export const hasSubscription = async (db: D1Database, userId: string): Promise<boolean> =>
  (await db
    .prepare("SELECT 1 FROM billing WHERE user_id = ? AND subscription_id IS NOT NULL")
    .bind(userId)
    .first()) !== null;

/**
 * Before an account is deleted: Polar ends its subscriptions at once and forgets
 * the name and address. Throws when that fails, so that nobody goes on paying
 * for an account they can't get into any more.
 */
export async function forgetCustomer(userId: string, client = polarClient()) {
  try {
    await deleteExternalCustomers(client)(userId, { anonymize: true });
  } catch (error) {
    // Never was a customer, or is gone since an earlier try
    if (error instanceof PolarClientError && error.statusCode === 404) return;
    throw error;
  }
}

export async function getBilling(db: D1Database, userId: string): Promise<Billing> {
  const row = await db
    .prepare(
      "SELECT plan, status, current_period_end, cancel_at_period_end FROM billing WHERE user_id = ?",
    )
    .bind(userId)
    .first<{
      plan: string;
      status: string | null;
      current_period_end: string | null;
      cancel_at_period_end: number;
    }>();
  return {
    plan: row && isPlanSlug(row.plan) ? row.plan : "free",
    status: row?.status ?? null,
    currentPeriodEnd: row?.current_period_end ?? null,
    cancelAtPeriodEnd: row?.cancel_at_period_end === 1,
  };
}

export function limitsFor(plan: PlanSlug) {
  return PLANS[plan].limits;
}
