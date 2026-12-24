import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vite-plus/test";

import { PlanCards } from "@/client/components/PlanCards.tsx";
import { EXAMPLE_CALL, lineAt } from "@/client/features/example-call.ts";
import type { Correction, Review } from "@/shared/api.ts";
import { CANCEL, FAQ, GO_ON, MISTAKE, SCENE_COUNT } from "@/shared/content/front.ts";
import { gotRight } from "@/shared/german/corrected.ts";
import { gendersIn } from "@/shared/german/genders-in.ts";
import { PLANS } from "@/shared/plans.ts";
import scenes from "@/worker/content/scenes.json";
import { SEQUELS } from "@/worker/content/sequels.ts";

describe("prices on the front page", () => {
  const cards = (soon: boolean) =>
    renderToStaticMarkup(createElement(PlanCards, { soon, action: (plan) => `Take ${plan}` }));

  it("promises neither a price nor minutes while Plus can't be bought", () => {
    const html = cards(true);
    expect(html).toContain("Opens soon");
    expect(html).toContain("More live calls with natural voices");
    // The free plan's numbers stay
    expect(html).toContain("30 minutes of live calls");
    expect(html).toContain("Take free");
    for (const gone of ["80 minutes", PLANS.plus.price, PLANS.year.price, "Yearly", "Take plus"]) {
      expect(html).not.toContain(gone);
    }
  });

  it("has them once it can", () => {
    const html = cards(false);
    expect(html).not.toContain("Opens soon");
    for (const back of ["80 minutes", PLANS.plus.price, "Yearly", "Take plus"]) {
      expect(html).toContain(back);
    }
  });

  it("only talks about cancelling when there's something to cancel", () => {
    expect(FAQ.map(({ q }) => q)).not.toContain(CANCEL.q);
  });
});

describe("the example call", () => {
  it("shows the line that's being said", () => {
    expect(lineAt(0)).toBe(EXAMPLE_CALL[0]);
    expect(lineAt(EXAMPLE_CALL[1]!.at - 0.1)).toBe(EXAMPLE_CALL[0]);
    expect(lineAt(EXAMPLE_CALL[1]!.at)).toBe(EXAMPLE_CALL[1]);
    expect(lineAt(60)).toBe(EXAMPLE_CALL.at(-1));
  });

  it("has its lines in order, and takes about 20 seconds", () => {
    const starts = EXAMPLE_CALL.map((line) => line.at);
    expect(starts).toEqual([...starts].sort((a, b) => a - b));
    expect(starts.at(-1)).toBeLessThan(20);
  });
});

describe("what happens to a mistake", () => {
  const fix: Correction = { ...MISTAKE.fix, why: "", topic: "verb-last", weight: "noticeable" };
  const review: Review = {
    outcome: "reached",
    summary: "",
    wentWell: [],
    corrections: [],
    checkFailed: false,
    native: [],
    words: [],
    tip: "",
  };

  it("is what the app does with these sentences", () => {
    expect(MISTAKE.said.join("")).toContain(fix.wrong);
    expect(MISTAKE.said.join("").replace(fix.wrong, fix.right)).toBe(MISTAKE.right);
    const at = "2026-12-22T10:00:00.000Z";
    expect(
      gotRight([MISTAKE.answers.join("")], review, [{ at, corrections: [fix] }]),
    ).toMatchObject({ wrong: fix.wrong, now: expect.stringContaining(fix.right) });
    // The poster has a shape to show
    expect(gendersIn(MISTAKE.right)).toEqual(["m"]);
  });

  it("counts the scenes, and those that go on", () => {
    expect(scenes).toHaveLength(SCENE_COUNT);
    // "scene/done" is the third call of the same story
    expect(Object.keys(SEQUELS).filter((id) => !id.includes("/"))).toHaveLength(GO_ON);
  });
});
