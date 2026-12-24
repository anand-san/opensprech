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
  /** The character, if it was saved for this call. */
  assistantId: string | null;
}

export interface Vapi {
  /**
   * A deleted call loses what was said, but keeps the instructions it began with.
   * If those say anything about the learner (`personal`), they're saved on their
   * own for this one call, so they can be deleted too. That takes a second longer.
   */
  start(assistant: Assistant, personal: boolean): Promise<{ id: string; url: string }>;
  /** null: Vapi doesn't know it (any more). */
  find(id: string): Promise<FoundCall | null>;
  hangUp(controlUrl: string): Promise<void>;
  /** Deletes what was said and what the character was told. Only works once a call has ended. */
  forget(id: string, assistantId: string | null): Promise<void>;
  /** Deletes saved characters from before then: whatever went wrong, none may stay. */
  sweep(before: string): Promise<void>;
}

/** What characters are called at Vapi. Everything with this name is deleted after its call. */
export const ONE_CALL = "OpenSprech, for one call";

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
  async start(assistant, personal) {
    const key = secret("VAPI_PRIVATE_KEY");
    const saved = personal ? await ask("POST", "/assistant", key, assistant) : null;
    if (personal && typeof saved?.id !== "string") throw new Error("Vapi saved no assistant");
    try {
      const token = await publicToken(key, env.VAPI_ORG_ID);
      const call = await ask(
        "POST",
        "/call/web",
        token,
        saved ? { assistantId: saved.id } : { assistant },
      );
      if (typeof call?.id !== "string" || typeof call.webCallUrl !== "string") {
        throw new Error("Vapi started a call without an address");
      }
      return { id: call.id, url: call.webCallUrl };
    } catch (error) {
      if (saved) {
        await ask("DELETE", `/assistant/${String(saved.id)}`, key).catch((left: unknown) =>
          console.error("A saved character is left for the hourly sweep", left),
        );
      }
      throw error;
    }
  },
  async find(id) {
    const call = await ask("GET", `/call/${id}`, secret("VAPI_PRIVATE_KEY"));
    if (!call) return null;
    const { status, startedAt, endedAt, cost, monitor, assistantId } = call as {
      status?: string;
      startedAt?: string;
      endedAt?: string;
      cost?: number;
      monitor?: { controlUrl?: string };
      assistantId?: string;
    };
    return {
      ended: status === "ended",
      seconds:
        startedAt && endedAt
          ? Math.max(0, Math.round((Date.parse(endedAt) - Date.parse(startedAt)) / 1000))
          : 0,
      cost: cost ?? 0,
      controlUrl: monitor?.controlUrl ?? null,
      assistantId: assistantId ?? null,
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
  async forget(id, assistantId) {
    const key = secret("VAPI_PRIVATE_KEY");
    if (assistantId) await ask("DELETE", `/assistant/${assistantId}`, key);
    await ask("DELETE", `/call/${id}`, key);
  },
  async sweep(before) {
    const key = secret("VAPI_PRIVATE_KEY");
    const query = new URLSearchParams({ limit: "100", createdAtLt: before });
    const found = (await ask("GET", `/assistant?${query.toString()}`, key)) as unknown as
      | { id: string; name?: string }[]
      | null;
    for (const { id, name } of found ?? []) {
      if (name !== ONE_CALL) continue;
      // One that can't be deleted mustn't keep the others
      await ask("DELETE", `/assistant/${id}`, key).catch((error: unknown) =>
        console.error("A saved character couldn't be deleted", error),
      );
    }
  },
};

/** For tests and e2e: every call lasts 42 seconds. The browser's half is voice/line-fake.ts. */
export const fakeVapi: Vapi = {
  start: async () => ({ id: `fake-${crypto.randomUUID()}`, url: "fake:" }),
  find: async () => ({ ended: true, seconds: 42, cost: 0.06, controlUrl: null, assistantId: null }),
  hangUp: async () => {},
  forget: async () => {},
  sweep: async () => {},
};

/** null when there are no live calls here: conversations then use the device's voice. */
export function vapi(): Vapi | null {
  if (env.AI_MODE === "fake") return fakeVapi;
  return secret("VAPI_PRIVATE_KEY") && env.VAPI_ORG_ID ? realVapi : null;
}
