/** The level check's result waits here until there's an account to put it in. */
import type { Level } from "@/shared/api.ts";
import type { CheckResult } from "@/shared/content/level-check.ts";

const KEY = "opensprech.check";

export function saveCheck(result: CheckResult) {
  try {
    localStorage.setItem(KEY, JSON.stringify(result));
  } catch {
    // Then the level is simply asked for again
  }
}

export function loadCheck(): CheckResult | null {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "null") as CheckResult | null;
  } catch {
    return null;
  }
}

export const checkedLevel = (): Level | null => loadCheck()?.level ?? null;
