import { resetAnalytics } from "./analytics.ts";
import { authClient } from "./auth.ts";
import { settings } from "./settings.ts";

const PARTING = "opensprech.parting";

/** Even reading the storage property can throw in a private window. */
export function withStorage<T>(
  name: "localStorage" | "sessionStorage",
  use: (store: Storage) => T,
): T | null {
  try {
    return use(window[name]);
  } catch {
    return null;
  }
}

/**
 * What was written on this device and not handed in, what they've said about themselves on the
 * way to a learning plan, their level, and who their partner is. It goes when they go.
 */
function forgetDrafts() {
  settings.set({ partner: undefined });
  for (const name of ["localStorage", "sessionStorage"] as const) {
    withStorage(name, (store) => {
      for (const key of Object.keys(store))
        if (/^(writing:|notes:|opensprech\.(answers|check)$)/.test(key)) store.removeItem(key);
    });
  }
}

/** For guests: they have no other way out, and somebody else may use this device next. */
export async function leaveAsGuest() {
  const { error } = await authClient.deleteAnonymousUser().catch(() => ({ error: true }));
  if (error) throw new Error("That didn't work. Try again in a minute.");
  leave("What you did as a guest is gone");
}

/**
 * The page a browser froze when they left comes back as it was, with what they
 * saw. It has to ask again who's there.
 */
export function reloadWhenThawed() {
  window.addEventListener("pageshow", (event) => {
    if (event.persisted) window.location.reload();
  });
}

/**
 * To the front page once the account is signed out or gone. It loads afresh, so
 * nothing of theirs stays in memory and no page still asks for their data.
 */
export function leave(parting?: string) {
  try {
    forgetDrafts();
    if (parting) withStorage("sessionStorage", (store) => store.setItem(PARTING, parting));
    resetAnalytics();
  } finally {
    window.location.replace("/");
  }
}

/** What there was left to say, once. */
export function takeParting(): string | null {
  return withStorage("sessionStorage", (store) => {
    const parting = store.getItem(PARTING);
    if (parting) store.removeItem(PARTING);
    return parting;
  });
}
