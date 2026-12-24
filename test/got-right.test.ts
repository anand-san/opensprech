import { describe, expect, it } from "vite-plus/test";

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

  it("isn't praised for the second of two mistakes when only the first is corrected", () => {
    const before = [{ at, corrections: [fix("ich habe kein Zeit", "ich habe keine Zeit")] }];
    const said = "Das geht nicht, weil ich habe keine Zeit. Ich sage ab, weil ich habe keine Zeit.";
    const again = [fix("weil ich habe keine Zeit", "weil ich keine Zeit habe")];
    expect(gotRight([said], review({ corrections: again }), before)).toBeNull();
  });

  it("is also the same rule, kept twice", () => {
    const first = "Ich rufe an, weil meine Heizung seit drei Tagen kaputt ist.";
    const second = "Es ist dringend, weil wir ein Baby haben.";
    expect(gotRight([first, second], review(), earlier)).toEqual({
      at,
      wrong: "weil ich muss arbeiten",
      now: first,
      times: 2,
    });
    const none = (said: string[], change?: Partial<Review>) =>
      expect(gotRight(said, review(change), earlier)).toBeNull();
    none([first]);
    // The reviewer let one slip through: it isn't counted
    none([first, "Es ist dringend, weil wir haben ein Baby."]);
    none([first, "Das geht nicht, weil ich habe gearbeitet und müde war."]);
    none([first, "Es ist dringend, weil ich das Auto will haben."]);
    // Wrong in a sentence that was misheard as well, or that they say isn't theirs
    const wrong = fix("weil es ist kalt", "weil es kalt ist");
    none([first, second], { misheard: [{ heard: "Kalb", corrections: [wrong] }] });
    none([first, second], { dismissed: [wrong] });
    expect(gotRight([first, "Weil ich das Auto haben will."], review(), earlier)?.times).toBe(2);
    // Another word, and one that was wrong today
    none([first, "Ich glaube, dass wir ein Baby haben."]);
    none([first, second, "Und weil es ist kalt."], {
      corrections: [{ ...fix("weil es ist kalt", "weil es kalt ist") }],
    });
  });

  it("isn't about one or two words", () => {
    const small = [{ at, corrections: [fix("der Wohnzimmer", "das Wohnzimmer")] }];
    expect(gotRight(["Und das Wohnzimmer ist kalt."], review(), small)).toBeNull();
  });
});
