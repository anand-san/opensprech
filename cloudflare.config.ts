import { bindings, defineConfig } from "cf/config";
import { aiSettings } from "./scripts/lib/ai-settings.mjs";
import { deployment } from "./scripts/lib/deployment.mjs";
import * as entrypoint from "./src/worker/index.ts" with { type: "cf-worker" };

/** Read at build time, in Node. This file is type-checked with the Worker, which has no `process`. */
declare const process: { env: Record<string, string | undefined> };

// Everything that differs between two copies of OpenSprech, from deployment.json
const {
  APP_NAME,
  DOMAIN,
  PRODUCTION_DOMAINS,
  ACCOUNT_ID,
  RATE_LIMIT_NAMESPACE,
  VAPI_ORG_ID,
  EMAIL_FROM,
  POSTHOG_TOKEN,
  POLAR_LIVE,
  POLAR_PRODUCTS,
  SECRETS_STORE_ID,
  PREVIEW_DATABASE_ID,
} = deployment;

/** To compare models: `AI_MODEL=… npm run dev`, then `npm run quality`. */
const { AI_BASE_URL, AI_MODEL, AI_OPTIONS } = aiSettings(deployment, process.env);

function previewDatabaseId() {
  if (!PREVIEW_DATABASE_ID) {
    throw new Error("Previews need PREVIEW_DATABASE_ID in deployment.json: run npm run provision.");
  }
  return PREVIEW_DATABASE_ID;
}

export default defineConfig(({ isPreview, mode }) => {
  const environment = isPreview
    ? "preview"
    : mode === "development" || mode === "test"
      ? mode
      : "production";
  const scripted = environment === "development" && Boolean(process.env.PW_TEST);
  // Asks for a Cloudflare login, also locally, which nobody needs for scripted answers
  const ai = { AI: bindings.ai({ dev: { remote: environment === "development" } }) };
  const polarServer = environment === "production" ? POLAR_LIVE : "sandbox";

  return {
    // Without one, cf uses the account you're logged in to
    ...(ACCOUNT_ID && { accountId: ACCOUNT_ID }),
    worker: {
      name: APP_NAME,
      compatibilityDate: "2026-11-23",
      compatibilityFlags: ["nodejs_compat"],
      entrypoint,
      // Previews would be public at <branch>.<DOMAIN>. Put *.<DOMAIN> behind
      // Cloudflare Access before turning them on.
      domains: [{ hostname: DOMAIN, production: true, previews: false }, ...PRODUCTION_DOMAINS],
      // No workers.dev URLs: they would carry the account's subdomain, and
      // Previews are served from <branch>.<DOMAIN> instead.
      workersDev: false,
      previewUrls: false,
      assets: {
        notFoundHandling: "single-page-application",
        runWorkerFirst: ["/api/*", "/ingest/*"],
      },
      // Our own messages and errors, but not an entry per request: those hold its
      // headers, so an IP address next to a sentence somebody practises
      observability: { enabled: true, logs: { invocationLogs: false } },
      // Closes the books on calls whose browser vanished, and forgets old guests
      triggers: [{ type: "scheduled", schedule: "17 * * * *" }],
      env: {
        APP_ENV: bindings.text(environment),
        /** Hosts Better Auth accepts: production, every Preview, the product's own domains. */
        APP_HOSTS: bindings.json([DOMAIN, `*.${DOMAIN}`, ...PRODUCTION_DOMAINS]),
        APP_NAME: bindings.text(APP_NAME),
        /** Tells the account's own AI Gateway from others (src/worker/lib/ai-endpoint.ts). */
        ACCOUNT_ID: bindings.text(ACCOUNT_ID),
        AI_BASE_URL: bindings.text(AI_BASE_URL),
        AI_MODEL: bindings.text(AI_MODEL),
        AI_OPTIONS: bindings.json(AI_OPTIONS),
        /** "fake" answers model calls from a script (src/worker/lib/ai-fake.ts): only for e2e tests. */
        AI_MODE: bindings.text(scripted ? "fake" : "live"),
        POSTHOG_TOKEN: bindings.text(POSTHOG_TOKEN),
        EMAIL_FROM: bindings.text(EMAIL_FROM),
        VAPI_ORG_ID: bindings.text(VAPI_ORG_ID),
        POLAR_SERVER: bindings.text(polarServer),
        POLAR_PRODUCTS: bindings.json(POLAR_PRODUCTS[polarServer]),

        // Previews share one database, bound by ID: cf previews deploy doesn't create it.
        DB: bindings.d1(isPreview ? { id: previewDatabaseId() } : { name: APP_NAME }),
        ...(scripted ? ({} as typeof ai) : ai),
        EMAIL: bindings.sendEmail(),
        RATE_LIMITER: bindings.rateLimit({
          namespace: RATE_LIMIT_NAMESPACE,
          simple: { limit: 60, period: 60 },
        }),

        // Secrets: `.dev.vars` locally; on production, set by `npm run provision`
        // and changed with `npx cf workers secrets update`. The optional ones
        // are "" until the product needs them. Read them with secret() from
        // src/worker/lib/secrets.ts, which also covers Previews.
        BETTER_AUTH_SECRET: bindings.secret(),
        GOOGLE_CLIENT_ID: bindings.secret(),
        GOOGLE_CLIENT_SECRET: bindings.secret(),
        POLAR_ACCESS_TOKEN: bindings.secret(),
        POLAR_WEBHOOK_SECRET: bindings.secret(),
        VAPI_PRIVATE_KEY: bindings.secret(),
        // Declared, a deploy fails where it was never set, and many endpoints need
        // none. Production keeps the secret without this; .dev.vars needs the line.
        ...((environment === "development" || environment === "test") && {
          AI_API_KEY: bindings.secret(),
        }),
        // Previews get Worker secrets only from the dashboard's "Previews Base"
        // settings, so they read one JSON secret from the Secrets Store instead.
        ...(isPreview && {
          PREVIEW_SECRETS: bindings.secretsStoreSecret({
            storeId: SECRETS_STORE_ID,
            secretName: `${APP_NAME}-preview`,
          }),
        }),
      },
    },
  };
});
