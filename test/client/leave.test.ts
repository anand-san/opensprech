import { afterEach, expect, it, vi } from "vite-plus/test";

import { leave, takeParting } from "@/client/lib/leave.ts";
import { settings } from "@/client/lib/settings.ts";

afterEach(() => vi.unstubAllGlobals());

it("leaves and clears local drafts even when the session storage getter throws", () => {
  const removeItem = vi.fn();
  const replace = vi.fn();
  vi.stubGlobal("window", {
    localStorage: {
      "writing:1": "text",
      "opensprech.settings": "settings",
      "opensprech.answers": "{}",
      "opensprech.check": "{}",
      removeItem,
    },
    get sessionStorage() {
      throw new DOMException("Blocked", "SecurityError");
    },
    location: { replace },
  });
  expect(takeParting()).toBeNull();
  settings.set({ partner: "male", rate: 1.1 });
  leave("Gone");
  expect(removeItem.mock.calls).toEqual([
    ["writing:1"],
    // What they said about themselves, and their level
    ["opensprech.answers"],
    ["opensprech.check"],
  ]);
  // Nobody else's business. How fast voices speak may stay
  expect(settings.get()).toMatchObject({ partner: undefined, rate: 1.1 });
  expect(replace).toHaveBeenCalledWith("/");
});

it("clears session notes and leaves when local storage is blocked and session storage is full", () => {
  const removeItem = vi.fn();
  const replace = vi.fn();
  vi.stubGlobal("window", {
    get localStorage() {
      throw new DOMException("Blocked", "SecurityError");
    },
    sessionStorage: {
      "notes:1": "text",
      removeItem,
      setItem() {
        throw new DOMException("Full", "QuotaExceededError");
      },
    },
    location: { replace },
  });
  leave("Gone");
  expect(removeItem).toHaveBeenCalledWith("notes:1");
  expect(replace).toHaveBeenCalledWith("/");
});

it("shows a parting message only once when storage works", () => {
  const data = new Map<string, string>();
  vi.stubGlobal("window", {
    sessionStorage: {
      getItem: (key: string) => data.get(key) ?? null,
      setItem: (key: string, value: string) => data.set(key, value),
      removeItem: (key: string) => data.delete(key),
    },
    location: { replace: vi.fn() },
  });
  leave("Gone");
  expect(takeParting()).toBe("Gone");
  expect(takeParting()).toBeNull();
});
