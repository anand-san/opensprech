import { describe, expect, it } from "vitest";

import { DECKS } from "@/shared/content/decks.ts";
import { EXAMS, readiness, scoreBands } from "@/shared/content/exams.ts";
import {
  CHECK_ITEMS,
  CHECK_LENGTH,
  type CheckAnswer,
  checkResult,
  nextItem,
  nextLevel,
} from "@/shared/content/level-check.ts";
import { TOPIC_IDS } from "@/shared/content/topics.ts";
import { genderOf, wordKey } from "@/shared/german/text.ts";
import { seeded } from "@/shared/random.ts";

/** Someone who gets everything up to and including `level` right. */
function sit(level: number, random = seeded(level + 1)): CheckAnswer[] {
  const answers: CheckAnswer[] = [];
  for (;;) {
    const item = nextItem(answers, random);
    if (!item) return answers;
    answers.push({ id: item.id, right: ["A1", "A2", "B1", "B2"].indexOf(item.level) <= level });
  }
}

describe("level check", () => {
  it("has clean items", () => {
    for (const item of CHECK_ITEMS) {
      expect(new Set(item.options).size, item.sentence).toBe(3);
      expect(item.sentence).toContain("___");
      if (item.topic !== "word-choice") expect(TOPIC_IDS).toContain(item.topic);
    }
  });

  it.each([
    [0, "A1"],
    [1, "A2"],
    [2, "B1"],
    [3, "B2"],
  ] as const)("places level %i as %s", (level, name) => {
    for (let seed = 0; seed < 30; seed++) {
      const answers = sit(level, seeded(seed));
      expect(answers).toHaveLength(CHECK_LENGTH);
      expect(new Set(answers.map((a) => a.id)).size).toBe(CHECK_LENGTH);
      expect(checkResult(answers).level).toBe(name);
    }
  });

  it("waits for a full round and allows one slip", () => {
    const answers = sit(1).slice(0, 4);
    answers[0]!.right = false;
    expect(nextLevel(answers.slice(0, 1))).toBe(1);
    expect(nextLevel(answers.slice(0, 3))).toBe(1);
    expect(nextLevel(answers)).toBe(2);
    answers[1]!.right = false;
    expect(nextLevel(answers)).toBe(0);
    expect(checkResult(sit(-1)).level).toBe("A1");
  });

  it.each([
    [2, 2, "A1"],
    [2, 3, "A1"],
    [3, 3, "A2"],
    [3, 4, "A2"],
    [5, 8, "A1"],
    [6, 8, "A2"],
  ])("places %i right out of %i at A2 as %s", (right, total, level) => {
    const answers = Array.from({ length: total }, (_, i) => ({ id: `A2-${i}`, right: i < right }));
    expect(checkResult(answers).level).toBe(level);
  });
});

describe("decks", () => {
  it("has complete, unique entries", () => {
    for (const deck of DECKS) {
      expect(deck.entries.length, deck.id).toBeGreaterThanOrEqual(12);
      expect(new Set(deck.entries.map((e) => wordKey(e.de))).size, deck.id).toBe(
        deck.entries.length,
      );
      for (const entry of deck.entries) {
        expect(entry.en && entry.example, entry.de).toBeTruthy();
        // Single nouns must carry their article
        if (/^\p{Lu}\p{Ll}+$/u.test(entry.de)) expect(genderOf(entry.de), entry.de).not.toBeNull();
      }
    }
  });
});

describe("exam scoring", () => {
  it("turns bands into percentages in code", () => {
    expect(scoreBands({ task: "A", interaction: "A", vocabulary: "A", grammar: "A" }).percent).toBe(
      100,
    );
    expect(scoreBands({ task: "B", interaction: "B", vocabulary: "C", grammar: "C" })).toEqual({
      percent: 63,
      low: 55,
      high: 71,
    });
    expect(scoreBands({ task: "E", interaction: "A", vocabulary: "A", grammar: "A" }).percent).toBe(
      0,
    );
  });

  it("has weights that add up and unique ids", () => {
    for (const exam of EXAMS) {
      for (const skill of ["speaking", "writing"] as const) {
        const parts = exam.parts.filter((p) => p.skill === skill);
        expect(
          parts.reduce((s, p) => s + p.weight, 0),
          `${exam.id} ${skill}`,
        ).toBe(100);
      }
      expect(new Set(exam.parts.map((p) => p.id)).size).toBe(exam.parts.length);
      for (const part of exam.parts) {
        if (part.kind === "writing") expect(part.words).toBeGreaterThan(0);
        else expect(part.partner).toBeTruthy();
      }
    }
  });

  it("only gives a verdict once every part was tried, and keeps a margin", () => {
    const exam = EXAMS[0]!;
    const score = (percent: number) => ({ percent, low: percent - 8, high: percent + 8 });
    expect(readiness(exam, "speaking", new Map([["planen", score(90)]])).verdict).toBe("unknown");
    const at = (n: number) =>
      readiness(
        exam,
        "speaking",
        new Map([
          ["planen", score(n)],
          ["praesentieren", score(n)],
        ]),
      ).verdict;
    expect([at(40), at(60), at(72)]).toEqual(["not-yet", "close", "ready"]);
  });
});
