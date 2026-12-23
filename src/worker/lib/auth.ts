/**
 * Better Auth, mounted at /api/auth/*. Users, sessions and rate-limit
 * counters live in D1 (tables in migrations/0001_auth.sql).
 *
 * Sign-in: a 6-digit code by email (always on), Google (when its client ID
 * is set). No passwords. Polar is wired in when its secrets are set: every
 * new user gets a Polar customer, and checkout, the customer portal and
 * webhooks are served under /api/auth/polar/*.
 *
 * People can try Moin as a guest (the anonymous plugin). When a guest signs
 * in, what they did moves to their account (guests.ts).
 *
 * Changing plugins or options can change the schema: run
 * `npm run db:auth-migration` afterwards and commit the new migration.
 */
import { checkout, polar, portal, webhooks } from "@polar-sh/better-auth";
import { type BetterAuthOptions, betterAuth } from "better-auth";
import { anonymous, emailOTP, testUtils } from "better-auth/plugins";
import { env, waitUntil } from "cloudflare:workers";

import { APP } from "@/shared/app.ts";

import { paymentsEnabled, polarClient, polarProducts, saveCustomerState } from "./billing.ts";
import { recordSignInCode } from "./dev-inbox.ts";
import { sendEmail, signInCodeEmail } from "./email.ts";
import { moveLearner } from "./guests.ts";
import { captureException } from "./posthog.ts";
import { secret } from "./secrets.ts";

export function googleEnabled(): boolean {
  return Boolean(secret("GOOGLE_CLIENT_ID") && secret("GOOGLE_CLIENT_SECRET"));
}

/** The options, kept separate so scripts/auth-migration.mjs can derive the schema from them. */
export function authOptions(): BetterAuthOptions {
  const local = env.APP_ENV === "development" || env.APP_ENV === "test";
  // Without a secret, Better Auth signs sessions with a public default.
  // Deploys require the secret, but a Preview can still start without one.
  if (secret("BETTER_AUTH_SECRET").length < 32) {
    throw new Error(
      "BETTER_AUTH_SECRET is missing or shorter than 32 characters. Locally: .dev.vars. Deployed: npm run provision.",
    );
  }
  const hosts = env.APP_HOSTS as string[];

  return {
    appName: APP.name,
    secret: secret("BETTER_AUTH_SECRET"),
    basePath: "/api/auth",
    // Production, every Preview and the product's own domains; localhost only locally.
    baseURL: {
      allowedHosts: local ? [...hosts, "localhost", "localhost:*", "127.0.0.1:*"] : hosts,
      protocol: local ? "auto" : "https",
    },
    database: env.DB,
    session: {
      // Sessions are checked from a signed cookie for 5 minutes before D1 is asked again.
      cookieCache: { enabled: true, maxAge: 5 * 60 },
    },
    advanced: {
      // The real client IP on Cloudflare. Without it, rate limiting sees no IP and does nothing.
      ipAddress: { ipAddressHeaders: ["cf-connecting-ip"] },
      backgroundTasks: { handler: waitUntil },
    },
    // Counted in D1 so the limits hold across Worker instances.
    rateLimit: {
      enabled: true,
      storage: "database",
      // Every guest gets a conversation for free, so one address can't make many of them
      customRules: { "/sign-in/anonymous": { window: 60 * 60, max: local ? 100 : 6 } },
    },
    socialProviders: googleEnabled()
      ? {
          google: {
            clientId: secret("GOOGLE_CLIENT_ID"),
            clientSecret: secret("GOOGLE_CLIENT_SECRET"),
            prompt: "select_account",
          },
        }
      : {},
    // Tables reference "user" with ON DELETE CASCADE, so deleting the user deletes everything.
    user: { deleteUser: { enabled: true } },
    plugins: [
      anonymous({
        emailDomainName: "guest.invalid",
        onLinkAccount: async ({ anonymousUser, newUser }) => {
          await moveLearner(env.DB, anonymousUser.user.id, newUser.user.id);
        },
      }),
      emailOTP({
        // Local browsers and all Playwright projects share a single IP.
        rateLimit: env.APP_ENV === "development" ? { window: 60, max: 30 } : undefined,
        otpLength: 6,
        expiresIn: 5 * 60,
        allowedAttempts: 3,
        storeOTP: "hashed",
        // Sent in the background so the response time doesn't reveal whether the address exists.
        sendVerificationOTP: async ({ email, otp }) => {
          recordSignInCode(email, otp);
          waitUntil(
            sendEmail(signInCodeEmail(email, otp)).catch((error: unknown) => {
              console.error("Sign-in code email failed", error);
              captureException(error, undefined, { area: "email" });
            }),
          );
        },
      }),
      ...(paymentsEnabled() ? [polarPlugin()] : []),
      // Test helpers (create users, log in without email). Only under Vitest.
      ...(env.APP_ENV === "test" ? [testUtils({ captureOTP: true })] : []),
    ],
  };
}

function polarPlugin() {
  return polar({
    client: polarClient(),
    // Creates a Polar customer with external_id = user.id on sign-up.
    createCustomerOnSignUp: true,
    use: [
      checkout({
        products: polarProducts(),
        successUrl: "/app/billing?checkout_id={CHECKOUT_ID}",
        authenticatedUsersOnly: true,
      }),
      portal(),
      webhooks({
        secret: secret("POLAR_WEBHOOK_SECRET"),
        onCustomerStateChanged: async (payload) => {
          await saveCustomerState(env.DB, payload.data, payload.timestamp);
        },
      }),
    ],
  });
}

function createAuth() {
  return betterAuth(authOptions());
}

export type Auth = ReturnType<typeof createAuth>;
export type Session = Auth["$Infer"]["Session"]["session"];
export type User = Auth["$Infer"]["Session"]["user"];

let auth: Auth | undefined;

export function getAuth(): Auth {
  auth ??= createAuth();
  return auth;
}
