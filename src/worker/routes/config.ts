import { env } from "cloudflare:workers";
import { Hono } from "hono";

import type { AppConfig } from "@/shared/api.ts";

import { emailSignIn, googleEnabled } from "../lib/auth.ts";
import { paymentsEnabled, polarProducts } from "../lib/billing.ts";
import type { AppEnv } from "../types.ts";

/** GET /api/config: public settings the browser needs before anything else. */
export const configRoutes = new Hono<AppEnv>().get("/", (c) => {
  const config: AppConfig = {
    environment: env.APP_ENV,
    auth: {
      // Without EMAIL_FROM, codes only go to the Worker logs. That's how agents
      // sign in locally and on Previews, but a production visitor would wait for
      // an email that never comes, so production hides the form until a sender
      // is set. `npm run sign-in` still works for example.com addresses.
      emailOtp: emailSignIn(),
      google: googleEnabled(),
    },
    payments: {
      enabled: paymentsEnabled(),
      plans: paymentsEnabled() ? polarProducts().map((p) => p.slug) : [],
    },
    // The browser sends events to /ingest on this host, which forwards them to PostHog.
    analytics: env.POSTHOG_TOKEN ? { token: env.POSTHOG_TOKEN, host: "/ingest" } : null,
  };
  return c.json(config);
});
