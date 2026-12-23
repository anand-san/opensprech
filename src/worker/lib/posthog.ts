/**
 * Server-side PostHog: product events, exceptions and LLM calls, next to
 * what the browser sends. Off when POSTHOG_TOKEN is empty.
 *
 * One module-level client with Cloudflare's `waitUntil`, so events are sent
 * after the response without holding it up.
 */
import { env, waitUntil } from "cloudflare:workers";
import { PostHog } from "posthog-node";

export const POSTHOG_HOST = "https://eu.i.posthog.com";

let client: PostHog | null | undefined;

export function posthog(): PostHog | null {
  if (client === undefined) {
    client = env.POSTHOG_TOKEN
      ? new PostHog(env.POSTHOG_TOKEN, { host: POSTHOG_HOST, waitUntil })
      : null;
  }
  return client;
}

/** Events from requests without a signed-in user. */
const ANONYMOUS = "server";

export function capture(
  event: string,
  distinctId: string | undefined,
  properties: Record<string, unknown> = {},
) {
  posthog()?.capture({
    event,
    distinctId: distinctId ?? ANONYMOUS,
    properties: { environment: env.APP_ENV, ...properties },
  });
}

export function captureException(
  error: unknown,
  distinctId: string | undefined,
  properties: Record<string, unknown> = {},
) {
  posthog()?.captureException(error, {
    distinctId: distinctId ?? ANONYMOUS,
    properties: { environment: env.APP_ENV, ...properties },
  });
}
