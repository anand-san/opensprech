import { describe, expect, it } from "vitest";

import type { Correction, Review } from "@/shared/api.ts";
import { gotRight } from "@/shared/german/corrected.ts";

const fix = (wrong: string, right: string): Correction => ({
  wrong,
  right,
  why: "",
  topic: "verb-last",
  weight: "noticeable",
});
const review = (change: Partial<Review> = {}): Review => ({
  outcome: "reached",
  summary: "",
  wentWell: [],
  corrections: [],
  checkFailed: false,
  native: [],
  words: [],
  tip: "",
  ...change,
});
const at = "2026-12-22T10:00:00.000Z";
const earlier = [{ at, corrections: [fix("weil ich muss arbeiten", "weil ich arbeiten muss")] }];
const now = "Am Montag geht es nicht, weil ich arbeiten muss.";

describe("wrong the last time, right today", () => {
  it("is found in another sentence", () => {
    expect(gotRight(["Hallo.", now], review(), earlier)).toEqual({
      at,
      wrong: "weil ich muss arbeiten",
      now,
    });
  });

  it("is shown as the few words when the sentence is long", () => {
    const long = `Also am Montag geht es bei mir wirklich nicht so gut, weil ich arbeiten muss.`;
    expect(gotRight([long], review(), earlier)?.now).toBe("weil ich arbeiten muss");
  });

  it("isn't praised when it may still be wrong", () => {
    const none = (said: string[], change?: Partial<Review>) =>
      expect(gotRight(said, review(change), earlier)).toBeNull();
    // Said both ways
    none([now, "Und Dienstag auch, weil ich muss arbeiten."]);
    // Something else in the sentence was wrong
    none([now], { corrections: [fix("Am Montag geht es nicht", "Am Montag geht das nicht")] });
    none([now], { misheard: [{ heard: "weil ich arbeiten muss", corrections: [] }] });
    none([now], { recast: [{ from: now, to: null }] });
    // Nobody could check it
    none([now], { checkFailed: true });
    none([now], { checkFailed: undefined });
    none(["Am Montag muss ich arbeiten."]);
  });

  it("isn't about one or two words", () => {
    const small = [{ at, corrections: [fix("der Wohnzimmer", "das Wohnzimmer")] }];
    expect(gotRight(["Und das Wohnzimmer ist kalt."], review(), small)).toBeNull();
  });
});
