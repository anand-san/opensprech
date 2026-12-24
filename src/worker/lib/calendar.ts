/**
 * Links to calendar files. They work without signing in, because the app that opens
 * one often isn't the browser it was tapped in: Chrome on an iPhone hands it to
 * Safari, which doesn't know the session. So the link itself is the proof: only its
 * owner gets to see it, and after two days it stops working.
 */
import { secret } from "./secrets.ts";

export type CalendarKind = "appointment" | "next";

const DAY = 86_400;
const encode = (text: string) => new TextEncoder().encode(text);

const signer = () =>
  crypto.subtle.importKey(
    "raw",
    encode(secret("BETTER_AUTH_SECRET")),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"],
  );
const claim = (kind: CalendarKind, id: string, until: string) =>
  encode(`calendar:${kind}:${id}:${until}`);

export async function calendarPath(
  kind: CalendarKind,
  id: string,
  now = Date.now(),
): Promise<string> {
  // The same all day, so what's asked for twice is the same twice
  const until = String((Math.floor(now / 1000 / DAY) + 3) * DAY);
  const key = await crypto.subtle.sign("HMAC", await signer(), claim(kind, id, until));
  return `/api/calendar/${kind}/${id}.ics?until=${until}&key=${new Uint8Array(key).toHex()}`;
}

export async function mayOpen(
  kind: CalendarKind,
  id: string,
  { until = "", key = "" }: { until?: string; key?: string },
  now = Date.now(),
): Promise<boolean> {
  if (!/^[0-9a-f]{64}$/.test(key) || !(Number(until) * 1000 > now)) return false;
  return crypto.subtle.verify(
    "HMAC",
    await signer(),
    Uint8Array.fromHex(key),
    claim(kind, id, until),
  );
}
