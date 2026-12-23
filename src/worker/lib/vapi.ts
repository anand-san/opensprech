/**
 * Vapi, which runs the live calls: starting one, ending it, and deleting what
 * it kept. What the character is told is in talk-prompt.ts, who may call and for
 * how long in live.ts.
 *
 * The browser never sees a key. The Worker creates the call and hands over
 * nothing but the address to join it at, so nobody can start calls of their own
 * on our account.
 */
import { env } from "cloudflare:workers";
import type { CreateAssistantDTO } from "@vapi-ai/web/dist/api";

import { secret } from "./secrets.ts";

/** With two settings the API takes and the package's types don't know. */
export type Assistant = CreateAssistantDTO & {
  /** How long a call waits for somebody to join. */
  customerJoinTimeoutSeconds?: number;
  /** How long it stays up when nobody says anything. */
  silenceTimeoutSeconds?: number;
};

export interface FoundCall {
  ended: boolean;
  seconds: number;
  cost: number;
  /** Where a running call takes orders. */
  controlUrl: string | null;
}

export interface Vapi {
  start(assistant: Assistant): Promise<{ id: string; url: string }>;
  /** null: Vapi doesn't know it (any more). */
  find(id: string): Promise<FoundCall | null>;
  hangUp(controlUrl: string): Promise<void>;
  /** Deletes the transcript and everything else Vapi kept. Only works once a call has ended. */
  forget(id: string): Promise<void>;
}

const API = "https://api.vapi.ai";

const base64url = (data: string | ArrayBuffer) =>
  btoa(typeof data === "string" ? data : String.fromCharCode(...new Uint8Array(data)))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replace(/=+$/, "");

/** Web calls want a "public" token. This is one, good for a minute and signed with the private key. */
export async function publicToken(key: string, orgId: string, now = Date.now()): Promise<string> {
  const head = base64url(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const claims = { orgId, exp: Math.floor(now / 1000) + 60, token: { tag: "public" } };
  const signed = `${head}.${base64url(JSON.stringify(claims))}`;
  const bytes = new TextEncoder();
  const secretKey = await crypto.subtle.importKey(
    "raw",
    bytes.encode(key),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  return `${signed}.${base64url(await crypto.subtle.sign("HMAC", secretKey, bytes.encode(signed)))}`;
}

async function ask(method: string, path: string, token: string, body?: unknown) {
  const response = await fetch(`${API}${path}`, {
    method,
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    ...(body !== undefined && { body: JSON.stringify(body) }),
    signal: AbortSignal.timeout(10_000),
  });
  if (response.status === 404) return null;
  if (!response.ok) {
    // Vapi says what's wrong with the request; it never repeats what somebody said
    throw new Error(
      `Vapi ${method} ${path.split("/")[1]}: ${response.status} ${(await response.text()).slice(0, 500)}`,
    );
  }
  return (await response.json()) as Record<string, unknown>;
}

export const realVapi: Vapi = {
  async start(assistant) {
    const token = await publicToken(secret("VAPI_PRIVATE_KEY"), env.VAPI_ORG_ID);
    const call = await ask("POST", "/call/web", token, { assistant });
    if (typeof call?.id !== "string" || typeof call.webCallUrl !== "string") {
      throw new Error("Vapi started a call without an address");
    }
    return { id: call.id, url: call.webCallUrl };
  },
  async find(id) {
    const call = await ask("GET", `/call/${id}`, secret("VAPI_PRIVATE_KEY"));
    if (!call) return null;
    const { status, startedAt, endedAt, cost, monitor } = call as {
      status?: string;
      startedAt?: string;
      endedAt?: string;
      cost?: number;
      monitor?: { controlUrl?: string };
    };
    return {
      ended: status === "ended",
      seconds:
        startedAt && endedAt
          ? Math.max(0, Math.round((Date.parse(endedAt) - Date.parse(startedAt)) / 1000))
          : 0,
      cost: cost ?? 0,
      controlUrl: monitor?.controlUrl ?? null,
    };
  },
  async hangUp(controlUrl) {
    await fetch(controlUrl, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ type: "end-call" }),
      signal: AbortSignal.timeout(10_000),
    });
  },
  async forget(id) {
    await ask("DELETE", `/call/${id}`, secret("VAPI_PRIVATE_KEY"));
  },
};

/** For tests and e2e: every call lasts 42 seconds. The browser's half is voice/line-fake.ts. */
export const fakeVapi: Vapi = {
  start: async () => ({ id: `fake-${crypto.randomUUID()}`, url: "fake:" }),
  find: async () => ({ ended: true, seconds: 42, cost: 0.06, controlUrl: null }),
  hangUp: async () => {},
  forget: async () => {},
};

/** null when there are no live calls here: conversations then use the device's voice. */
export function vapi(): Vapi | null {
  if (env.AI_MODE === "fake") return fakeVapi;
  return secret("VAPI_PRIVATE_KEY") && env.VAPI_ORG_ID ? realVapi : null;
}
