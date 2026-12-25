/**
 * Secrets, read the same way in every environment: `secret("POLAR_ACCESS_TOKEN")`.
 *
 * Production and local development use Worker secrets (`.dev.vars` locally).
 * Previews can't: each one copies its secrets from the dashboard-only
 * "Previews Base" settings, which no CLI can set. So Previews read one JSON
 * secret from the account's Secrets Store instead (PREVIEW_SECRETS in
 * cloudflare.config.ts), which `npm run provision` creates.
 *
 * Values are loaded once per Worker instance, by the `loadSecrets` middleware
 * before any route runs.
 */
import { env } from "cloudflare:workers";

const NAMES = [
  "BETTER_AUTH_SECRET",
  "GOOGLE_CLIENT_ID",
  "GOOGLE_CLIENT_SECRET",
  "POLAR_ACCESS_TOKEN",
  "POLAR_WEBHOOK_SECRET",
  "VAPI_PRIVATE_KEY",
  "AI_API_KEY",
] as const;

export type SecretName = (typeof NAMES)[number];

let loaded: Record<SecretName, string> | undefined;

export async function loadSecrets(): Promise<void> {
  if (loaded) return;
  // Only Previews have this binding, so the generated Env type doesn't list it.
  const store = (env as { PREVIEW_SECRETS?: SecretsStoreSecret }).PREVIEW_SECRETS;
  const fromStore = store
    ? (JSON.parse(await store.get()) as Partial<Record<SecretName, string>>)
    : {};
  loaded = Object.fromEntries(
    NAMES.map((name) => [name, fromStore[name] ?? (env[name] as string | undefined) ?? ""]),
  ) as Record<SecretName, string>;
}

export function secret(name: SecretName): string {
  if (!loaded) throw new Error("Secrets aren't loaded yet: call loadSecrets() first.");
  return loaded[name];
}
