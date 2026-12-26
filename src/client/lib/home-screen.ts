/** Whether OpenSprech can go on this phone's home screen, and how. */
import { useSyncExternalStore } from "react";

/** Chrome's own dialog. It can be opened once, and only from a tap. */
interface Offer extends Event {
  prompt(): Promise<{ outcome: "accepted" | "dismissed" }>;
}

let offer: Offer | null = null;
const listeners = new Set<() => void>();
function change(next: Offer | null) {
  offer = next;
  for (const listener of listeners) listener();
}

/** From the start: the browser says it once, soon after the page has loaded. */
export function awaitOffer() {
  window.addEventListener("beforeinstallprompt", (event) => {
    // We ask ourselves, when they know what it's good for
    event.preventDefault();
    change(event as Offer);
  });
  window.addEventListener("appinstalled", () => change(null));
}

/**
 * On an iPhone it takes the Share menu, which browsers inside other apps don't have (they
 * don't call themselves Safari). Before iOS 18.4 the screen went dark in the middle of a
 * conversation there, see voice/awake.ts.
 */
export function sharesToHome(userAgent: string): boolean {
  const [, major, minor] = /iPhone OS (\d+)_(\d+)/.exec(userAgent) ?? [];
  if (!major || !/ Safari\//.test(userAgent)) return false;
  return Number(major) > 18 || (Number(major) === 18 && Number(minor) >= 4);
}

/** offer: the browser has a dialog for it. share: they do it themselves. null: not here, or it's there already. */
function way(): "offer" | "share" | null {
  if (matchMedia("(display-mode: standalone)").matches) return null;
  if (offer) return matchMedia("(pointer: coarse)").matches ? "offer" : null;
  return sharesToHome(navigator.userAgent) ? "share" : null;
}

export const useHomeScreen = () =>
  useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    way,
    () => null,
  );

/** true: it's on the home screen now. */
export async function addToHomeScreen(): Promise<boolean> {
  const answer = await offer?.prompt().catch(() => null);
  change(null);
  return answer?.outcome === "accepted";
}
