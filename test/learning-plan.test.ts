/** The rules of the learning plan, with the examples they were written for. */
import { describe, expect, it } from "vite-plus/test";

import type { Goal, Level } from "@/shared/api.ts";
import { DECKS } from "@/shared/content/decks.ts";
import { EXAM_BY_ID, EXAMS } from "@/shared/content/exams.ts";
import { LEVELS } from "@/shared/content/level-check.ts";
import {
  COMING_UP,
  DECK_TITLES,
  deckFor,
  EASE_IDS,
  type Ease,
  ENGLISH,
  NEED_IDS,
  needFits,
  needFor,
  type NeedId,
  NEEDS,
} from "@/shared/content/needs.ts";
import { TOPIC_BY_ID } from "@/shared/content/topics.ts";
import {
  chooseFocus,
  firstShift,
  inOrder,
  planSteps,
  shiftAfter,
  shiftForNext,
  type Situation,
  type Slot,
  SLOTS,
  type Step,
  swapStep,
  whyOf,
} from "@/worker/lib/learning-plan.ts";
import { LOVE, SCENE_BY_ID, SCENES } from "@/worker/lib/scenes.ts";

const DAY = "2027-01-11";
const GOALS = Object.keys(COMING_UP) as Goal[];

/** Nothing played, nothing rehearsed, a free account's exam tasks. */
function at(
  goal: Goal,
  need: NeedId,
  level: Level,
  ease: Ease = "fine",
  more: Partial<Situation> = {},
): Situation {
  return {
    goal,
    need,
    level,
    ease,
    shift: firstShift(ease, level),
    round: 1,
    examId: null,
    examDays: null,
    examTasks: 5,
    tried: new Map(),
    played: new Map(),
    own: true,
    sequel: null,
    words: 0,
    ...more,
  };
}
const played = (...ids: string[]) => new Map(ids.map((id) => [id, 1]));
const short = (steps: readonly Step[]) =>
  steps.map(({ kind, id }) => (id ? id.split("/").at(-1) : kind));
const plan = (s: Situation) => short(planSteps(s));

describe("what plans are made of", () => {
  it("exists, and has the level it's listed under", () => {
    for (const id of NEED_IDS) {
      const { scenes, focus, deck } = NEEDS[id];
      for (const [i, level] of LEVELS.entries()) {
        expect(scenes[level].length, `${id} ${level}`).toBeGreaterThan(0);
        for (const scene of scenes[level]) {
          expect(SCENE_BY_ID.get(scene)?.level, scene).toBe(level);
          expect(SCENE_BY_ID.get(scene)?.season, scene).toBeUndefined();
          expect(SCENE_BY_ID.get(scene)?.english, scene).toBeUndefined();
        }
        const topic = TOPIC_BY_ID.get(focus[level])!;
        expect(LEVELS.indexOf(topic.level), `${id} ${topic.id}`).toBeLessThanOrEqual(i);
      }
      expect(DECKS.some((d) => d.id === deck)).toBe(true);
    }
    for (const byLevel of Object.values(ENGLISH)) {
      for (const [level, id] of Object.entries(byLevel)) {
        expect(SCENE_BY_ID.get(id)).toMatchObject({ level, english: expect.anything() });
      }
    }
  });

  it("names its sets of words as they're called", () => {
    for (const goal of GOALS) {
      for (const { id } of COMING_UP[goal].options) {
        for (const level of LEVELS) {
          const deck = DECKS.find((d) => d.id === deckFor(goal, id, level))!;
          expect(DECK_TITLES[deck.id]).toBe(deck.en);
        }
      }
    }
    expect(deckFor("life", "health", "A1")).toBe("ankommen");
  });

  it("knows which answers belong together", () => {
    expect(needFits("life", "home")).toBe(true);
    expect(needFits("work", "home")).toBe(false);
    expect(needFor("work", "home")).toBe("any");
    expect(needFor("exam", "home")).toBe("exam");
    expect(needFor("love", "partner")).toBe("partner");
  });
});

describe("a learning plan", () => {
  const amara = at("life", "home", "A1");
  const daniel = at("exam", "exam", "B1", "fine", { examId: "goethe-b1", examDays: 49 });
  const mei = at("life", "people", "B1", "freeze");

  it.each<[string, Situation, string[]]>([
    ["Amara", amara, ["neu-im-haus", "own", "paket-beim-nachbarn"]],
    ["Daniel", daniel, ["planen", "besprechungsraum-doppelt-gebucht", "praesentieren"]],
    [
      "Daniel, 6 days to go",
      { ...daniel, examDays: 6 },
      ["planen", "praesentieren", "email-privat"],
    ],
    [
      "Daniel, the second time",
      {
        ...daniel,
        round: 2,
        tried: new Map([
          ["planen", 60],
          ["praesentieren", 70],
        ]),
        played: played("besprechungsraum-doppelt-gebucht"),
      },
      ["email-privat", "zug-stillstand-mitreisender", "forum"],
    ],
    ["Mei", mei, ["sportverein-probetraining", "own", "hausparty-verwechslung"]],
    [
      "Mei, the second time",
      {
        ...mei,
        shift: shiftForNext(-1, "right"),
        round: 2,
        own: false,
        words: 3,
        played: played("sportverein-probetraining", "hausparty-verwechslung"),
      },
      ["zug-stillstand-mitreisender", "kita-elterngespraech", "words"],
    ],
    [
      "at work, and it ends in English",
      at("work", "colleagues", "B1", "english"),
      ["kaffeekueche-kaffeekasse", "own", "mittagspause-auf-englisch"],
    ],
    [
      "the doctor, B2",
      at("life", "health", "B2"),
      ["facharzt-knie-op", "own", "hausarzt-krankschreibung"],
    ],
    [
      "for fun",
      at("fun", "everyday", "A2"),
      ["spaeti-kartenzahlung", "wirtshaus-bestellen", "supermarkt-kasse-angebot"],
    ],
    [
      "DTZ",
      at("exam", "exam", "B1", "fine", { examId: "dtz", examDays: 30 }),
      ["vorstellen", "besprechungsraum-doppelt-gebucht", "bild"],
    ],
  ])("%s", (_, situation, steps) => expect(plan(situation)).toEqual(steps));

  it("gets easier when it was too hard, and what's done stays", () => {
    const { shift } = shiftAfter("hard", mei);
    const done: Step[] = [{ slot: "first", kind: "scene", id: "sportverein-probetraining" }];
    expect(
      short(planSteps({ ...mei, shift, played: played("sportverein-probetraining") }, done)),
    ).toEqual(["sportverein-probetraining", "own", "kneipe-fussball"]);
  });

  it("never gets harder after too hard, not even where a list has only one easy scene", () => {
    for (const goal of GOALS.filter((g) => g !== "exam")) {
      for (const need of NEED_IDS.filter((id) => needFits(goal, id))) {
        for (const level of LEVELS) {
          const s = at(goal, need, level);
          const first = planSteps(s)[0]!;
          const { shift } = shiftAfter("hard", s);
          const steps = planSteps({ ...s, shift, hard: true, played: played(first.id!) }, [first]);
          const top = LEVELS.indexOf(SCENE_BY_ID.get(first.id!)!.level);
          for (const { kind, id } of steps.slice(1)) {
            if (kind !== "scene") continue;
            expect(
              LEVELS.indexOf(SCENE_BY_ID.get(id!)!.level),
              `${need} ${level} ${id}`,
            ).toBeLessThanOrEqual(top);
          }
        }
      }
    }
  });

  it("goes on with the same person, then with the words", () => {
    const s = at("life", "home", "B1", "fine", {
      round: 2,
      sequel: "talk-1",
      words: 3,
      own: false,
    });
    expect(planSteps(s)).toEqual([
      { slot: "first", kind: "next", id: "talk-1" },
      { slot: "second", kind: "scene", id: "hausverwaltung-heizung-kalt" },
      { slot: "third", kind: "words" },
    ]);
    expect(plan({ ...s, round: 1 })).not.toContain("words");
    expect(plan({ ...s, words: 2 })).not.toContain("words");
  });

  it("puts their own conversation first when the real one is close", () => {
    const steps = planSteps(amara).map((step) => ({ ...step, done: false }));
    const order = (real: string | null, from = steps) => short(inOrder(from, DAY, real));
    expect(order(null)).toEqual(["neu-im-haus", "own", "paket-beim-nachbarn"]);
    for (const day of ["2027-01-11", "2027-01-12", "2027-01-13"]) {
      expect(order(day)).toEqual(["own", "neu-im-haus", "paket-beim-nachbarn"]);
    }
    expect(order("2027-01-14")).toEqual(["neu-im-haus", "own", "paket-beim-nachbarn"]);
    // Yesterday's is over
    expect(order("2027-01-10")).toEqual(["neu-im-haus", "own", "paket-beim-nachbarn"]);
    const third = steps.map((step) => ({ ...step, done: step.slot === "third" }));
    expect(order("2027-01-12", third)).toEqual(["paket-beim-nachbarn", "own", "neu-im-haus"]);
  });

  it("says why", () => {
    const why = (s: Situation, slot: Slot, real: string | null = null) => {
      const steps = planSteps(s);
      return whyOf(
        steps.find((x) => x.slot === slot)!,
        steps,
        s,
        DAY,
        real,
      );
    };
    expect(why(amara, "first")).toMatch(/^To get going/);
    expect(why(amara, "second")).toMatch(/^Tell us what's coming up/);
    expect(why(amara, "second", "2027-01-14")).toBe("Before the real one on Thursday.");
    expect(why(amara, "second", "2027-01-12")).toBe("Before the real one tomorrow.");
    expect(why(amara, "second", "2027-01-18")).toBe("Before the real one on 18 January.");
    expect(why(amara, "second", "2027-01-10")).toMatch(/^Tell us/);
    expect(why(amara, "third")).toBe("A little harder than the first one.");
    expect(why(mei, "first")).toMatch(/^A level easier/);
    expect(why(daniel, "second")).toBe("The same skill, without a task sheet.");
    expect(why(at("work", "colleagues", "B1", "english"), "third")).toMatch(
      /^They'll answer in English/,
    );
    expect(why(at("fun", "everyday", "A2"), "third")).toMatch(/^About as hard/);
  });

  it("always has three different steps, whoever it's for", () => {
    const everything = new Map(SCENES.map((s) => [s.id, 2]));
    let count = 0;
    for (const goal of GOALS) {
      for (const { id: need } of COMING_UP[goal].options) {
        for (const level of LEVELS) {
          for (const ease of EASE_IDS) {
            for (const shift of [-2, -1, 0, 1]) {
              for (const round of [1, 2]) {
                for (const done of [new Map<string, number>(), everything]) {
                  for (const exam of goal === "exam" ? EXAMS : [null]) {
                    for (const examTasks of goal === "exam" ? [0, 1, 5] : [5]) {
                      const s = at(goal, need, level, ease, {
                        shift,
                        round,
                        played: done,
                        examId: exam?.id ?? null,
                        examTasks,
                      });
                      const steps = planSteps(s);
                      const said = `${goal} ${need} ${level} ${ease} ${shift} ${round} ${exam?.id}`;
                      count++;
                      expect(
                        steps.map((x) => x.slot),
                        said,
                      ).toEqual([...SLOTS]);
                      expect(new Set(steps.map((x) => x.id ?? x.kind)).size, said).toBe(3);
                      expect(steps.filter((x) => x.kind === "exam").length).toBeLessThanOrEqual(
                        examTasks,
                      );
                      for (const step of steps) {
                        const scene = step.kind === "scene" && SCENE_BY_ID.get(step.id!);
                        if (!scene) continue;
                        expect(scene.season, said).toBeUndefined();
                        if (goal !== "love") expect(scene.category, said).not.toBe(LOVE);
                        if (step.slot !== "third") expect(scene.english, said).toBeUndefined();
                      }
                    }
                  }
                }
              }
            }
          }
        }
      }
    }
    expect(count).toBeGreaterThan(2000);
  });

  it("offers no exam tasks once the exam is over", () => {
    expect(planSteps({ ...daniel, examDays: -1 }).every((s) => s.kind === "scene")).toBe(true);
  });

  it("swaps through the whole list and starts over", () => {
    const s = at("life", "home", "B1", "fine", { own: false });
    let steps = planSteps(s);
    const others = short(steps.slice(1));
    const seen: string[] = [];
    for (let i = 0; i < 6; i++) {
      const next = swapStep(s, steps, "first");
      expect(others).not.toContain(next.id);
      seen.push(next.id!);
      steps = steps.map((step) => (step.slot === "first" ? next : step));
    }
    // Seven in the list, two of them are in the plan already
    expect(new Set(seen.slice(0, 5)).size).toBe(5);
    expect(seen[4]).toBe("hausverwaltung-heizung-kalt");
    expect(seen[5]).toBe(seen[0]);
  });

  it("finds something else also where the list has only one", () => {
    let steps = planSteps(amara);
    const seen = new Set(["neu-im-haus"]);
    for (let i = 0; i < 5; i++) {
      const next = swapStep(amara, steps, "first");
      expect(SCENE_BY_ID.get(next.id!)).toMatchObject({ level: "A1" });
      expect(seen).not.toContain(next.id);
      seen.add(next.id!);
      steps = steps.map((step) => (step.slot === "first" ? next : step));
    }
  });

  it("swaps their own for a scene, and an exam part for the next one", () => {
    expect(swapStep(amara, planSteps(amara), "second")).toMatchObject({
      kind: "scene",
      id: "rauchmelder-wartung-anruf",
    });
    const steps = planSteps(daniel);
    expect(swapStep(daniel, steps, "first")).toEqual({
      slot: "first",
      kind: "exam",
      id: "goethe-b1/email-privat",
    });
    expect(swapStep({ ...daniel, examTasks: 0 }, steps, "first")).toMatchObject({ kind: "scene" });
    expect(EXAM_BY_ID.get("goethe-b1")!.parts).toHaveLength(5);
  });

  it("goes up and down with how it felt, and no further than there is", () => {
    expect(shiftAfter("hard", { level: "B1", shift: 0 })).toEqual({ shift: -1, most: false });
    expect(shiftAfter("hard", { level: "A2", shift: -1 })).toEqual({ shift: -1, most: true });
    expect(shiftAfter("hard", { level: "B2", shift: -2 })).toEqual({ shift: -2, most: true });
    expect(shiftAfter("easy", { level: "B1", shift: 0 })).toEqual({ shift: 1, most: false });
    expect(shiftAfter("easy", { level: "B2", shift: 0 })).toEqual({ shift: 0, most: true });
    expect(shiftAfter("right", { level: "B1", shift: -1 }).shift).toBe(-1);
    expect(shiftForNext(-1, null)).toBe(0);
    expect(shiftForNext(-2, "right")).toBe(-1);
    expect(shiftForNext(-1, "hard")).toBe(-1);
    expect(shiftForNext(0, "right")).toBe(0);
    expect(firstShift("freeze", "A1")).toBe(0);
  });

  it("drills what went wrong, then what was missed, then what they'll need", () => {
    expect(chooseFocus(amara, null)).toEqual({ topic: "modal", why: "need" });
    expect(chooseFocus(daniel, null, ["verb-last", "relative"])).toEqual({
      topic: "verb-last",
      why: "check",
    });
    expect(chooseFocus(amara, null, ["verb-last"])).toEqual({ topic: "modal", why: "need" });
    expect(chooseFocus(daniel, "dativ", ["verb-last"])).toEqual({
      topic: "dativ",
      why: "mistakes",
    });
  });
});
