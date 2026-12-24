import { resetAnalytics } from "./analytics.ts";

const PARTING = "moin.parting";

/** What was written on this device and not handed in. It goes when its writer goes. */
function forgetDrafts() {
  for (const store of [localStorage, sessionStorage]) {
    for (const key of Object.keys(store)) if (/^(writing|notes):/.test(key)) store.removeItem(key);
  }
}

/**
 * To the front page once the account is signed out or gone. It loads afresh, so
 * nothing of theirs stays in memory and no page still asks for their data.
 */
export function leave(parting?: string) {
  forgetDrafts();
  resetAnalytics();
  if (parting) sessionStorage.setItem(PARTING, parting);
  window.location.replace("/");
}

/** What there was left to say, once. */
export function takeParting(): string | null {
  const parting = sessionStorage.getItem(PARTING);
  sessionStorage.removeItem(PARTING);
  return parting;
}
