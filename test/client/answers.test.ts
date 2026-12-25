import { afterEach, describe, expect, it, vi } from "vite-plus/test";

import {
  afterSignIn,
  type Answers,
  answersWait,
  checkStart,
  forgetAnswers,
  type Known,
  levelOf,
  loadAnswers,
  openStep,
  planInput,
  saveAnswers,
  stepAfter,
  stepBefore,
} from "@/client/lib/answers.ts";
import { NOT_SURE, startAt } from "@/shared/content/level-check.ts";

const NOBODY: Known = { level: null, examLevel: null };
const mei: Answers = { goal: "life", need: "people", claim: "B1" };
const checked = (from: "B1" | "unsure", level: "A1" | "A2" | "B1" | "B2" | null): Answers => ({
  ...mei,
  claim: from,
  check: { from, level, weak: [] },
});

describe("the way to a learning plan", () => {
  it("asks one thing after the other", () => {
    expect(openStep({}, NOBODY)).toBe("goal");
    expect(openStep({ goal: "life" }, NOBODY)).toBe("need");
    expect(openStep({ goal: "life", need: "people" }, NOBODY)).toBe("level");
    expect(openStep(mei, NOBODY)).toBe("check");
    expect(openStep(checked("B1", "B1"), NOBODY)).toBe("speaking");
    expect(openStep({ ...checked("B1", null), ease: "freeze" }, NOBODY)).toBe("plan");
  });

  it("doesn't ask beginners how speaking feels: nothing is easier than A1", () => {
    expect(openStep(checked("B1", "A1"), NOBODY)).toBe("plan");
    expect(stepAfter("check", checked("B1", "A1"), NOBODY)).toBe("plan");
    expect(planInput(checked("B1", "A1"), NOBODY, [])).toMatchObject({ level: "A1", ease: "fine" });
  });

  it("asks for no level it knows", () => {
    const known: Known = { level: "B1", examLevel: null };
    const answers: Answers = { goal: "life", need: "people" };
    expect(stepAfter("need", answers, known)).toBe("speaking");
    expect(stepBefore("speaking", answers, known)).toBe("need");
    expect(planInput({ ...answers, ease: "fine" }, known, ["dativ"])).toMatchObject({
      level: "B1",
      weak: ["dativ"],
    });
  });

  it("takes an exam's level, and asks nobody what they think theirs is", () => {
    const known: Known = { level: null, examLevel: "B1" };
    const daniel: Answers = { goal: "exam", need: "exam", examId: "dtz", examDate: null };
    expect(stepAfter("need", daniel, known)).toBe("check");
    expect(checkStart(daniel, known)).toEqual(startAt("B1"));
    expect(levelOf(daniel, known)).toBe("B1");
    const better: Answers = { ...daniel, check: { from: "B1", level: "B2", weak: [] } };
    expect(levelOf(better, known)).toBe("B2");
    expect(planInput({ ...better, ease: "fine" }, known, [])).toMatchObject({
      need: "exam",
      examId: "dtz",
      examDate: null,
    });
  });

  it("wants another answer when the goal is another one", () => {
    expect(openStep({ ...mei, goal: "work" }, NOBODY)).toBe("need");
    expect(openStep({ goal: "exam", need: "exam" }, NOBODY)).toBe("need");
  });

  it("takes the lower one of what they say and what the check says", () => {
    expect(levelOf(checked("B1", "B2"), NOBODY)).toBe("B1");
    expect(levelOf(checked("B1", "A2"), NOBODY)).toBe("A2");
    expect(levelOf(checked("B1", null), NOBODY)).toBe("B1");
    expect(levelOf(checked("unsure", "B2"), NOBODY)).toBe("B2");
    expect(levelOf(checked("unsure", null), NOBODY)).toBe("A2");
    expect(checkStart({ ...mei, claim: "unsure" }, NOBODY)).toBe(NOT_SURE);
  });

  it("checks again only when they say something else", () => {
    const done = checked("B1", "B1");
    expect(stepAfter("level", done, NOBODY)).toBe("speaking");
    expect(stepAfter("level", { ...done, claim: "B2" }, NOBODY)).toBe("check");
    // Back leads past the check, not into the middle of it
    expect(stepBefore("speaking", done, NOBODY)).toBe("level");
    expect(stepBefore("goal", done, NOBODY)).toBeNull();
  });
});

describe("answers on the device", () => {
  afterEach(() => vi.unstubAllGlobals());
  function storage(data = new Map<string, string>()) {
    vi.stubGlobal("window", {
      localStorage: {
        getItem: (key: string) => data.get(key) ?? null,
        setItem: (key: string, value: string) => data.set(key, value),
        removeItem: (key: string) => data.delete(key),
      },
    });
    return data;
  }

  it("stay for a day", () => {
    storage();
    saveAnswers(mei);
    expect(loadAnswers()).toEqual(mei);
    expect(loadAnswers(Date.now() + 25 * 3_600_000)).toEqual({});
    forgetAnswers();
    expect(loadAnswers()).toEqual({});
  });

  it("lead back here after signing in, if only an account was missing", () => {
    storage();
    saveAnswers(mei);
    expect(afterSignIn()).toBe("/app");
    saveAnswers(mei, true);
    expect(answersWait()).toBe(true);
    expect(afterSignIn()).toBe("/welcome");
  });

  it("break nothing when they're broken, or can't be kept", () => {
    const data = storage(new Map([["opensprech.answers", "{oops"]]));
    expect(loadAnswers()).toEqual({});
    data.set("opensprech.answers", "null");
    expect(loadAnswers()).toEqual({});
    vi.stubGlobal("window", {
      get localStorage() {
        throw new DOMException("Blocked", "SecurityError");
      },
    });
    saveAnswers(mei);
    expect(loadAnswers()).toEqual({});
    expect(afterSignIn()).toBe("/app");
  });
});
