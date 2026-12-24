/** What was written on this device and not handed in. It goes when its writer goes. */
export function forgetDrafts() {
  for (const store of [localStorage, sessionStorage]) {
    for (const key of Object.keys(store)) if (/^(writing|notes):/.test(key)) store.removeItem(key);
  }
}
