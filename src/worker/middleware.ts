import { env } from "cloudflare:workers";
import { createMiddleware } from "hono/factory";
import { routePath } from "hono/route";

import { getAuth } from "./lib/auth.ts";
import { HttpError } from "./lib/errors.ts";
import { ensureMigrated } from "./lib/migrations.ts";
import { loadSecrets } from "./lib/secrets.ts";
import type { AppEnv, AuthedEnv } from "./types.ts";

/**
 * Refuses writes that a page on another origin started. Every app, Preview and
 * service under the same domain is the "same site" to a browser, so SameSite=Lax
 * cookies go along with their requests, and a simple POST (text/plain, form)
 * needs no CORS preflight. Browsers label such requests with Sec-Fetch-Site,
 * or older ones with Origin. Requests with neither (curl, tests, webhooks)
 * don't come from a page and pass.
 */
export const sameOrigin = createMiddleware<AppEnv>(async (c, next) => {
  if (!["GET", "HEAD", "OPTIONS"].includes(c.req.method)) {
    const site = c.req.header("sec-fetch-site");
    const origin = c.req.header("origin");
    const foreign = site
      ? site !== "same-origin" && site !== "none"
      : origin !== undefined && origin !== new URL(c.req.url).origin;
    if (foreign) {
      throw new HttpError(403, "cross_origin", "Requests from other sites aren't allowed.");
    }
  }
  await next();
});

/** Loads secrets (from the Secrets Store on Previews) before anything reads them. */
export const secrets = createMiddleware<AppEnv>(async (_c, next) => {
  await loadSecrets();
  await next();
});

/** Brings the D1 schema up to date before the first query (once per instance). */
export const migrate = createMiddleware<AppEnv>(async (_c, next) => {
  await ensureMigrated(env.DB);
  await next();
});

/** Sets `user` and `session` (null when signed out). */
export const loadSession = createMiddleware<AppEnv>(async (c, next) => {
  // With a dynamic baseURL, Better Auth reads the host from the Host header,
  // which requests built in code (tests, service bindings) may lack.
  const headers = new Headers(c.req.raw.headers);
  if (!headers.has("host")) headers.set("host", new URL(c.req.url).host);
  const result = await getAuth().api.getSession({ headers });
  c.set("user", result?.user ?? null);
  c.set("session", result?.session ?? null);
  await next();
});

/** 401 unless signed in. After it, `c.get("user")` is never null. */
export const requireUser = createMiddleware<AuthedEnv>(async (c, next) => {
  if (!c.get("user")) {
    throw new HttpError(401, "unauthorized", "Sign in to continue.");
  }
  await next();
});

/**
 * Limits requests per signed-in user (or IP) per route: 60 a minute by
 * default (RATE_LIMITER in cloudflare.config.ts). Counts are per Cloudflare
 * location and approximate; Better Auth has its own stricter limits for
 * sign-in.
 */
export const rateLimit = createMiddleware<AppEnv>(async (c, next) => {
  const who = c.get("user")?.id ?? c.req.header("cf-connecting-ip") ?? "anonymous";
  const { success } = await env.RATE_LIMITER.limit({
    key: `${who}:${c.req.method}:${routePath(c)}`,
  });
  if (!success) {
    throw new HttpError(429, "rate_limited", "Too many requests. Wait a minute and try again.");
  }
  await next();
});
