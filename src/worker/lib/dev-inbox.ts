/**
 * Local development only: the last sign-in code sent to each address, so
 * agents and the e2e tests can sign in without an inbox. Served by
 * GET /api/dev/sign-in-code, which exists only when APP_ENV is "development".
 * Deployed environments never record codes here.
 */
import { env } from "cloudflare:workers";

const codes = new Map<string, string>();

export function devInboxEnabled(): boolean {
  return env.APP_ENV === "development";
}

export function recordSignInCode(email: string, code: string) {
  if (devInboxEnabled()) codes.set(email.toLowerCase(), code);
}

export function lastSignInCode(email: string): string | undefined {
  return devInboxEnabled() ? codes.get(email.toLowerCase()) : undefined;
}
