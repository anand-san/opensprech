import { describe, expect, it } from "vitest";

import { DECKS } from "@/shared/content/decks.ts";
import { EXAM_DOOR } from "@/shared/content/doorstep.ts";
import { ARTICLE_AFTER, ARTICLE_LINKS } from "@/shared/content/article-links.ts";
import { GUIDE_LINKS } from "@/shared/content/guide-links.ts";
import { GUIDES } from "@/shared/content/guides.ts";
import { EXAMS, type ExamId, readiness, scoreBands } from "@/shared/content/exams.ts";
import {
  CHECK_ITEMS,
  type CheckAnswer,
  checkResult,
  type CheckStart,
  checkState,
  type Level,
  LEVELS,
  nextItem,
  NOT_SURE,
  startAt,
} from "@/shared/content/level-check.ts";
import { TOPIC_IDS } from "@/shared/content/topics.ts";
import { genderOf, wordKey } from "@/shared/german/text.ts";
import { seeded } from "@/shared/random.ts";
import { OPENERS } from "@/worker/content/openers.ts";
import { likelyWords } from "@/worker/lib/likely-words.ts";
import { briefingOf, inSeason, SCENES } from "@/worker/lib/scenes.ts";
import { chooseScene } from "@/worker/routes/learner.ts";

/** Goes through the check, answering each question as `knows` says. */
function sit(
  start: CheckStart,
  knows: (level: Level, asked: number) => boolean,
  random = seeded(1),
): CheckAnswer[] {
  const answers: CheckAnswer[] = [];
  for (;;) {
    const item = nextItem(answers, start, random);
    if (!item) return answers;
    answers.push({ id: item.id, right: knows(item.level, answers.length) });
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

  // R right, W wrong; the spaces are where a round ends
  it.each([
    [startAt("A1"), "WW", "A1"],
    [startAt("A1"), "RRR RRR", "A2"],
    [startAt("A1"), "RRR WW", "A1"],
    [startAt("B1"), "RRR WW", "B1"],
    [startAt("B1"), "RWRR WRW", "B1"],
    [startAt("B1"), "WW RRR", "A2"],
    [startAt("B1"), "WW WW", "A1"],
    [startAt("B2"), "RRR", "B2"],
    [startAt("B2"), "WW WW", "A2"],
    [startAt("B2"), "WRW RWRR", "B1"],
    [NOT_SURE, "RRR RRR RRR", "B2"],
    [NOT_SURE, "RRR RRR WW", "B1"],
    [NOT_SURE, "WW RRR", "A1"],
    [NOT_SURE, "WW WW", "A1"],
  ] as const)("from %o, %s is %s", (start, given, level) => {
    const rights = given
      .replaceAll(" ", "")
      .split("")
      .map((x) => x === "R");
    const answers = sit(start, (_, i) => rights[i]!);
    // It asks exactly this much, no more
    expect(answers).toHaveLength(rights.length);
    expect(checkResult(answers, start)).toMatchObject({
      level,
      total: rights.length,
      right: rights.filter(Boolean).length,
    });
  });

  it("asks at most 8 questions after a claim and 12 without, none twice, and moves forward", () => {
    for (const start of [...LEVELS.map(startAt), NOT_SURE]) {
      for (let seed = 0; seed < 200; seed++) {
        const luck = seeded(seed);
        const answers = sit(start, () => luck() < 0.6, seeded(seed + 1));
        expect(answers.length).toBeLessThanOrEqual(start.rounds === 2 ? 8 : 12);
        expect(new Set(answers.map((a) => a.id)).size).toBe(answers.length);
        let before = -1;
        for (let i = 0; i < answers.length; i++) {
          const state = checkState(answers.slice(0, i), start);
          if (state.done) throw new Error("It went on after the end");
          expect(state.asked).toBeGreaterThan(before);
          before = state.asked;
        }
      }
    }
  });

  it("finds the level of somebody who knows everything up to it", () => {
    for (const [i, level] of LEVELS.entries()) {
      const knows = (asked: Level) => LEVELS.indexOf(asked) <= i;
      expect(checkResult(sit(NOT_SURE, knows), NOT_SURE).level).toBe(level);
      expect(checkResult(sit(startAt(level), knows), startAt(level)).level).toBe(level);
    }
  });

  it("names what went wrong once, easiest first, and no words", () => {
    const wrong = ["B2-0", "B2-4", "B2-5", "A2-2", "B1-0"].map((id) => ({ id, right: false }));
    const answers = [...wrong, { id: "A1-0", right: true }];
    expect(checkResult(answers, NOT_SURE).weak).toEqual(["verb-last", "relative", "connectors"]);
  });
});

describe("scenes", () => {
  it("all say what to get done, and what their words mean", () => {
    for (const scene of SCENES) {
      expect(scene.mission, scene.id).toMatch(/[.?!]$/);
      expect(Object.keys(scene.glosses ?? {}), scene.id).toEqual(scene.keyVocab);
    }
    expect(new Set(SCENES.map((s) => s.id)).size).toBe(SCENES.length);
  });

  it('never call the character "dein Gegenüber": in the prompt that\'s the learner', () => {
    for (const { id, goal, complication, stock } of SCENES)
      expect([goal, complication, stock].join(" "), id).not.toMatch(/Gegenüber/);
  });

  it("don't begin with somebody who speaks English", () => {
    const played = new Map(["a", "b", "c"].map((id) => [id, 1]));
    const seeds = Array.from({ length: 200 }, (_, i) => `learner ${i}`);
    const offers = (before: Map<string, number>) =>
      seeds.map((seed) => chooseScene(before, "A1", "2027-02-01", seed));
    expect(offers(new Map()).some((scene) => scene.english)).toBe(false);
    expect(offers(played).some((scene) => scene.english)).toBe(true);
  });

  it("come from work for whoever needs German there", () => {
    const at = (played: string[], level = "B1", day = "2026-12-24") =>
      chooseScene(new Map(played.map((id) => [id, 1])), level, day, "somebody", "work");
    const work = SCENES.filter((s) => s.category === "Arbeit" && s.level === "B1");
    expect(work.map((s) => s.id)).toContain(at([]).id);
    expect(at([]).english).toBeFalsy();
    // Once they've warmed up: the colleague who switches to English
    expect(at(["a", "b", "c"]).id).toBe("mittagspause-auf-englisch");
    // All played, or none at this level: like everybody else
    expect(at(work.map((s) => s.id)).category).not.toBe("Arbeit");
    expect(at([], "A2", "2027-02-01").category).toBe("Arbeit");
    expect(at([], "A1").id).toBe("arbeit-erster-tag");
    expect(chooseScene(new Map(), "A1", "2027-02-01", "x").id).toBe("cafe-kaffee-bestellen");
    const first = SCENES.filter((s) => s.category === "Arbeit" && s.level === "A1");
    expect(
      at(
        first.map((s) => s.id),
        "A1",
      ).category,
    ).not.toBe("Arbeit");
  });

  it("belong to the time of year they happen in", () => {
    const offered = (day: string, played = new Map<string, number>()) =>
      chooseScene(played, "A2", day, "somebody").id;
    expect(offered("2026-12-24")).toBe("weihnachtsmarkt-stehtisch");
    expect(offered("2026-12-27")).toBe("silvester-einladung");
    const played = new Map([["silvester-einladung", 1]]);
    expect(offered("2026-12-27", played)).not.toMatch(/^(silvester|weihnachtsmarkt|einladung)-/);
    for (const [day, barbecue] of [
      ["2027-01-15", false],
      ["2027-07-01", true],
    ] as const) {
      const now = SCENES.filter((s) => inSeason(s, day)).map((s) => s.id);
      expect(now.includes("einladung-zum-grillen"), day).toBe(barbecue);
      expect(now).not.toContain("silvester-einladung");
    }
  });
});

describe("sentences to say before a first conversation", () => {
  it("are there for every scene at A1, short, and in the right tone", () => {
    const scenes = SCENES.filter((scene) => scene.level === "A1");
    expect(Object.keys(OPENERS).toSorted()).toEqual(scenes.map((scene) => scene.id).toSorted());
    for (const scene of scenes) {
      const said = briefingOf(scene).openers!;
      expect(said, scene.id).toHaveLength(3);
      for (const [de, en] of said) {
        expect(de.split(" ").length, de).toBeLessThanOrEqual(8);
        // It's checked word by word, so there can't be a gap in it
        expect(de).toMatch(/^[^…]+[.?!]$/);
        expect(en).not.toBe("");
        if (scene.register === "du") expect(de).not.toMatch(/ (Sie|Ihnen|Ihre?)\b/);
        else expect(de).not.toMatch(/\b(du|dir|dich|deine?)\b/);
      }
    }
  });
});

describe("words to listen for", () => {
  it("has some for every scene, and none that turn a sentence around", () => {
    for (const scene of SCENES) {
      const words = likelyWords(scene, { name: "Katrin Neumann" });
      expect(words.length, scene.id).toBeGreaterThan(14);
      expect(words.length, scene.id).toBeLessThanOrEqual(40);
      expect(words[0]).toBe("Katrin Neumann");
      expect(words.filter((word) => word.length > 30 || /\bkein/i.test(word))).toEqual([]);
    }
    const bakery = SCENES.find((s) => s.id === "baeckerei-morgens")!;
    const heard = likelyWords(bakery, { name: "Murat Demir" });
    expect(heard).toEqual(expect.arrayContaining(["Ciabatta", "Franzbrötchen", "Kartenzahlung"]));
  });

  it("go on with the story", () => {
    const heating = SCENES.find((s) => s.id === "hausverwaltung-heizung-kalt")!;
    const next = {
      ...heating,
      id: `${heating.id}/done`,
      keyVocab: ["die Schraube"],
      after: "a-talk",
    };
    expect(likelyWords(next, { name: "Katrin Neumann" })).toEqual(
      expect.arrayContaining(["Schraube", "Thermostat"]),
    );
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

  it("has unique ids, the right number of points and 100% per skill", () => {
    const points: Record<ExamId, Record<string, number | number[]>> = {
      "goethe-a1": { vorstellen: 7, fragen: 5, mitteilung: 3 },
      "goethe-a2": { fragen: 4, erzaehlen: 4, planen: 4, sms: 3, email: 3 },
      "goethe-b1": { planen: 5, praesentieren: 5, "email-privat": 3, forum: 2, "email-formell": 3 },
      "goethe-b2": { vortrag: 3, diskussion: 3, forum: 4, nachricht: 4 },
      "telc-b1": { kontakt: 6, thema: 3, planen: [5, 6], brief: 4 },
      dtz: { vorstellen: 5, bild: 2, planen: 4, brief: 4 },
    };
    expect(new Set(EXAMS.map((e) => e.id)).size).toBe(EXAMS.length);
    const ids = new Set<string>();
    for (const exam of EXAMS) {
      for (const skill of ["speaking", "writing"] as const) {
        const parts = exam.parts.filter((p) => p.skill === skill);
        expect(
          parts.reduce((s, p) => s + p.weight, 0),
          `${exam.id} ${skill}`,
        ).toBe(100);
      }
      expect(exam.parts.map((p) => p.id)).toEqual(Object.keys(points[exam.id]));
      for (const part of exam.parts) {
        expect(part.prompts.length).toBeGreaterThan(0);
        const count = points[exam.id][part.id];
        for (const prompt of part.prompts) {
          expect(ids.has(prompt.id), prompt.id).toBe(false);
          ids.add(prompt.id);
          expect(Array.isArray(count) ? count : [count], prompt.id).toContain(prompt.points.length);
          expect(new Set(prompt.points).size).toBe(prompt.points.length);
        }
        if (part.kind === "writing") expect(part.words).toBeGreaterThan(0);
        else expect(part.partner).toBeTruthy();
      }
    }
  });

  it("only judges readiness for skills with their own minimum", () => {
    for (const exam of EXAMS) {
      const latest = new Map(exam.parts.map((p) => [p.id, { percent: 85, low: 77, high: 93 }]));
      const speaking = readiness(exam, "speaking", latest);
      const writing = readiness(exam, "writing", latest);
      expect(speaking.verdict, exam.id).toBe(
        ["goethe-a1", "dtz"].includes(exam.id) ? "estimate" : "ready",
      );
      expect(writing.verdict, exam.id).toBe(
        ["goethe-b1", "goethe-b2"].includes(exam.id) ? "ready" : "estimate",
      );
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

describe("guides", () => {
  it("has a page for every link, and somewhere to practise each one", () => {
    expect(GUIDES.map((g) => g.slug)).toEqual(GUIDE_LINKS.map((l) => l.slug));
    for (const { slug, practice } of GUIDES) {
      if ("sceneId" in practice.start) {
        const { sceneId } = practice.start;
        expect(SCENES.find((s) => s.id === sceneId)?.motif, slug).toBe(practice.motif);
      } else {
        for (const { id } of practice.start.exams) {
          expect(EXAM_DOOR[id].partId, `${slug} ${id}`).toBe("planen");
        }
      }
    }
  });

  it("fits into search results", () => {
    for (const { slug, title } of GUIDE_LINKS) expect(title.length, slug).toBeLessThanOrEqual(60);
    for (const { slug, description } of GUIDES) {
      expect(description.length, slug).toBeLessThanOrEqual(155);
    }
  });
});

describe("articles", () => {
  it("fits into search results", () => {
    for (const { slug, title, description } of ARTICLE_LINKS) {
      expect(title.length, slug).toBeLessThanOrEqual(60);
      expect(description.length, slug).toBeLessThanOrEqual(155);
    }
  });

  it("follows from every guide", () => {
    expect(Object.keys(ARTICLE_AFTER).sort()).toEqual(GUIDE_LINKS.map((l) => l.slug).sort());
  });
});
