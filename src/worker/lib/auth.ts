/**
 * Better Auth, mounted at /api/auth/*. Users, sessions and rate-limit
 * counters live in D1 (tables in migrations/0001_auth.sql).
 *
 * Sign-in: a 6-digit code by email (always on), Google (when its client ID
 * is set). No passwords. Polar is wired in when its secrets are set: every
 * new user gets a Polar customer, and checkout, the customer portal and
 * webhooks are served under /api/auth/polar/*.
 *
 * People can try OpenSprech as a guest (the anonymous plugin). When a guest signs
 * in, what they did moves to their account (guests.ts).
 *
 * Changing plugins or options can change the schema: run
 * `npm run db:auth-migration` afterwards and commit the new migration.
 */
import { checkout, polar, portal, webhooks } from "@polar-sh/better-auth";
import { type BetterAuthOptions, betterAuth } from "better-auth";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { anonymous, emailOTP, testUtils } from "better-auth/plugins";
import { env, waitUntil } from "cloudflare:workers";

import { APP } from "@/shared/app.ts";

import {
  forgetCustomer,
  hasSubscription,
  paymentsEnabled,
  polarClient,
  polarProducts,
  saveCustomerState,
} from "./billing.ts";
import { recordSignInCode } from "./dev-inbox.ts";
import { sendEmail, signInCodeEmail } from "./email.ts";
import { moveLearner } from "./guests.ts";
import { getProfile, localDay } from "./learner.ts";
import { settleUser } from "./live.ts";
import { addressKey, keepCalls, returnCalls } from "./plans.ts";
import { captureException } from "./posthog.ts";
import { secret } from "./secrets.ts";

/**
 * Without a sender, a code reaches nobody in production, but could still be
 * guessed, for anybody whose address is known. Only test accounts can sign in
 * that way then: `npm run sign-in` reads their code from the logs. Without an
 * address: whether the form is shown.
 */
export function emailSignIn(email?: unknown): boolean {
  if (env.APP_ENV !== "production" || env.EMAIL_FROM) return true;
  return typeof email === "string" && email.trim().toLowerCase().endsWith("@example.com");
}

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
      // Checked from a signed cookie for a minute before D1 is asked again: opening a page makes
      // several requests. A deleted account is gone from other devices as quickly.
      cookieCache: { enabled: true, maxAge: 60 },
    },
    advanced: {
      // The real client IP on Cloudflare. Without it, rate limiting sees no IP and does nothing.
      // An IPv6 line at home comes with 256 networks or more. They count as one.
      ipAddress: { ipAddressHeaders: ["cf-connecting-ip"], ipv6Subnet: 56 },
      backgroundTasks: { handler: waitUntil },
    },
    // Counted in D1 so the limits hold across Worker instances.
    rateLimit: {
      enabled: true,
      storage: "database",
      customRules: {
        "/get-session": false,
        // Counts until nobody has come for a whole window, so a long one locks out
        // schools and mobile networks, where many people share an address. What a
        // guest may use has its own budget (plans.ts).
        "/sign-in/anonymous": { window: 10 * 60, max: local ? 10_000 : 30 },
      },
    },
    hooks: {
      // Check before issuing a code so a refused request can't invalidate the last one.
      before: createAuthMiddleware(async (ctx) => {
        if (ctx.path.includes("email-otp") && !emailSignIn(ctx.body?.email)) {
          throw new APIError("FORBIDDEN", { message: "Sign in with Google." });
        }
        if (
          ![
            "/email-otp/send-verification-otp",
            "/email-otp/request-password-reset",
            "/forget-password/email-otp",
          ].includes(ctx.path)
        )
          return;
        const email = ctx.body?.email;
        if (typeof email !== "string") return;
        const key = await addressKey(email.trim().toLowerCase());
        const [, sent] = await env.DB.batch([
          env.DB.prepare("DELETE FROM starts WHERE kind = 'code' AND at <= unixepoch() - 3600"),
          env.DB.prepare(`INSERT INTO starts (kind, address)
             SELECT 'code', ?1 WHERE (SELECT COUNT(*) FROM starts WHERE kind = 'code' AND address = ?1) < 5`).bind(
            key,
          ),
        ]);
        if (!sent!.meta.changes) {
          throw new APIError("TOO_MANY_REQUESTS", {
            message: "Too many codes sent. Try again in an hour.",
          });
        }
      }),
    },
    databaseHooks: {
      user: {
        create: {
          after: async (user) => {
            if (!user.isAnonymous) await returnCalls(env.DB, user);
          },
        },
        delete: {
          before: async (user) => {
            if (!user.isAnonymous) await keepCalls(env.DB, user);
            await settleUser(env.DB, user.id);
            // The plugin does this too, but afterwards, and only logs it when it fails
            const customer = paymentsEnabled() || (await hasSubscription(env.DB, user.id));
            if (customer && !user.isAnonymous) await forgetCustomer(user.id);
          },
        },
      },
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
          const id = newUser.user.id;
          await moveLearner(env.DB, anonymousUser.user.id, id);
          // Keep the guest flag for the shared budget, but count the seconds on the new plan.
          const { timezone } = await getProfile(env.DB, id);
          await env.DB.prepare(
            "UPDATE live_call SET period = ? WHERE user_id = ? AND period = 'guest'",
          )
            .bind(localDay(timezone).slice(0, 7), id)
            .run();
        },
      }),
      emailOTP({
        // Local browsers and all Playwright projects share a single IP.
        // The browser tests sign in dozens of people from one address
        rateLimit: env.APP_ENV === "development" ? { window: 60, max: 1000 } : undefined,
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
              captureException(error, { area: "email" });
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
