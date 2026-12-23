import { env, exports } from "cloudflare:workers";

import { getAuth } from "@/worker/lib/auth.ts";
import { ensureMigrated } from "@/worker/lib/migrations.ts";
import { loadSecrets } from "@/worker/lib/secrets.ts";

export const BASE = "http://localhost";

/** Send a request to the Worker, as the browser would. */
export function api(path: string, init: RequestInit = {}) {
  const headers = new Headers(init.headers);
  if (!headers.has("cf-connecting-ip")) headers.set("cf-connecting-ip", "192.0.2.1");
  return exports.default.fetch(new Request(`${BASE}${path}`, { ...init, headers }));
}

/** A JSON POST, with extra headers (a session cookie, an IP) merged in. */
export function post(body: unknown, headers?: HeadersInit): RequestInit {
  const merged = new Headers(headers);
  merged.set("content-type", "application/json");
  merged.set("origin", BASE);
  return { method: "POST", headers: merged, body: JSON.stringify(body) };
}

interface TestHelpers {
  createUser(overrides?: Record<string, unknown>): { id: string; email: string };
  saveUser<T>(user: T): Promise<T>;
  login(opts: { userId: string }): Promise<{ headers: Headers }>;
}

/** A new user with a signed-in session. `headers` carries the session cookie. */
export async function signedInUser(overrides: { email?: string; name?: string } = {}) {
  await ensureMigrated(env.DB);
  await loadSecrets();
  const context = (await getAuth().$context) as unknown as { test?: TestHelpers };
  if (!context.test) throw new Error("testUtils plugin is missing: APP_ENV must be 'test'");
  const user = await context.test.saveUser(context.test.createUser(overrides));
  const { headers } = await context.test.login({ userId: user.id });
  return { user, headers };
}

/** Put a user on a plan, as the Polar webhook would. */
export async function setPlan(userId: string, plan: string) {
  await env.DB.prepare(
    "INSERT OR REPLACE INTO billing (user_id, plan, status, updated_at) VALUES (?, ?, 'active', ?)",
  )
    .bind(userId, plan, new Date().toISOString())
    .run();
}

export async function guestSession(ip: string) {
  const response = await api("/api/auth/sign-in/anonymous", post({}, { "cf-connecting-ip": ip }));
  if (!response.ok) throw new Error(`Guest sign-in failed (${response.status})`);
  const cookie = response.headers
    .getSetCookie()
    .map((c) => c.split(";")[0])
    .join("; ");
  return new Headers({ cookie, "cf-connecting-ip": ip });
}
