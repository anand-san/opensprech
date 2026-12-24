import { resetAnalytics } from "./analytics.ts";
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

/** What was written on this device and not handed in, and who their partner is. It goes when they go. */
function forgetDrafts() {
  settings.set({ partner: undefined });
  for (const name of ["localStorage", "sessionStorage"] as const) {
    withStorage(name, (store) => {
      for (const key of Object.keys(store))
        if (/^(writing|notes):/.test(key)) store.removeItem(key);
    });
  }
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
