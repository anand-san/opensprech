import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vite-plus/test";

import { PlanCards } from "@/client/components/PlanCards.tsx";
import { EXAMPLE_CALL, lineAt } from "@/client/features/example-call.ts";
import { CANCEL, FAQ } from "@/shared/content/front.ts";
import { PLANS } from "@/shared/plans.ts";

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
    for (const gone of ["200 minutes", PLANS.plus.price, PLANS.year.price, "Yearly", "Take plus"]) {
      expect(html).not.toContain(gone);
    }
  });

  it("has them once it can", () => {
    const html = cards(false);
    expect(html).not.toContain("Opens soon");
    for (const back of ["200 minutes", PLANS.plus.price, "Yearly", "Take plus"]) {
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
