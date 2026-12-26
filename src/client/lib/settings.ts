/** How this device behaves in a conversation. Kept on the device: a phone and a laptop differ. */
import { useSyncExternalStore } from "react";

export interface Settings {
  /** on: what they say is written down. tap: listen first, read if you must. */
  captions: "on" | "tap";
  /** auto: you're done when you stop talking. button: you're done when you say so. */
  turns: "auto" | "button";
  /** Seconds of silence before it's their turn. */
  patience: number;
  /** How fast voices speak. */
  rate: number;
  sounds: boolean;
  /**
   * Who plays their partner. It says something about them that's nobody else's business,
   * so it's kept here and not in their account.
   */
  partner?: "male" | "female";
  /** The time of day they last put a conversation into their calendar for. */
  talkAt?: string;
  /** We suggested putting OpenSprech on the home screen, and they've answered. */
  homeScreen?: "asked";
}

const DEFAULTS: Settings = { captions: "on", turns: "auto", patience: 1.6, rate: 1, sounds: true };
const KEY = "opensprech.settings";

function read(): Settings {
  try {
    return { ...DEFAULTS, ...(JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<Settings>) };
  } catch {
    return DEFAULTS;
  }
}

let current = read();
const listeners = new Set<() => void>();

export const settings = {
  get: () => current,
  set(change: Partial<Settings>) {
    current = { ...current, ...change };
    try {
      localStorage.setItem(KEY, JSON.stringify(current));
    } catch {
      // Private windows may refuse; the setting then lasts for this visit
    }
    for (const listener of listeners) listener();
  },
};

export function useSettings(): Settings {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    settings.get,
    () => DEFAULTS,
  );
}
