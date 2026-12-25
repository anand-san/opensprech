/**
 * /ingest/* forwards the browser's PostHog traffic to PostHog EU, so ad
 * blockers that block posthog.com don't drop events, and the page only talks
 * to its own origin (CSP connect-src 'self'). PostHog's recommended
 * Cloudflare proxy, as a route.
 */
import { Hono } from "hono";

import { HttpError } from "../lib/errors.ts";
import type { AppEnv } from "../types.ts";

const API_HOST = "eu.i.posthog.com";
const ASSET_HOST = "eu-assets.i.posthog.com";

/** Where posthog-js sends events, exceptions and questions about feature flags. */
const EVENTS = /^\/(e|s|batch|flags|i\/v0\/e)\/?(\?|$)/;

export const ingestRoutes = new Hono<AppEnv>().all("/*", async (c) => {
  if (!c.env.POSTHOG_TOKEN) return c.notFound();
  const url = new URL(c.req.url);
  const path = url.pathname.replace(/^\/ingest/, "") + url.search;
  // Only our own project's files: others could serve their scripts from our address
  const isAsset = path.startsWith("/static/") || path.startsWith(`/array/${c.env.POSTHOG_TOKEN}/`);
  if (!isAsset && !EVENTS.test(path)) return c.notFound();

  if (c.req.method !== "GET" && (isAsset || c.req.method !== "POST")) {
    throw new HttpError(405, "method_not_allowed", "Unsupported analytics request.");
  }
  // One bucket per IP across paths. A changing asset or event URL mustn't reset it.
  const ip = c.req.header("cf-connecting-ip") ?? "anonymous";
  const { success } = await c.env.RATE_LIMITER.limit({ key: `ingest:${ip}` });
  if (!success) throw new HttpError(429, "rate_limited", "Too many analytics requests.");

  if (isAsset) {
    const cache = caches.default;
    const cached = await cache.match(c.req.raw);
    if (cached) return cached;
    const response = await fetch(`https://${ASSET_HOST}${path}`);
    if (response.ok) c.executionCtx.waitUntil(cache.put(c.req.raw, response.clone()));
    return response;
  }

  const headers = new Headers(c.req.raw.headers);
  headers.delete("cookie");
  // The browser only has the public project token. Nobody's private key passes through here.
  if (!headers.get("authorization")?.startsWith("Bearer phc_")) {
    headers.delete("authorization");
  }
  headers.set("X-Forwarded-For", c.req.header("cf-connecting-ip") ?? "");

  return fetch(`https://${API_HOST}${path}`, {
    method: c.req.method,
    headers,
    body: c.req.raw.body,
  });
});
