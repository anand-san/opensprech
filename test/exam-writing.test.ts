import { describe, expect, it } from "vite-plus/test";

import { EXAMS } from "@/shared/content/exams.ts";
import { errorCode } from "@/worker/lib/ai.ts";
import { capForLength, toSie, WRITTEN_RULES } from "@/worker/lib/review.ts";

describe("a written exam", () => {
  it("has rules of its own: nothing is excused as misheard", () => {
    expect(WRITTEN_RULES).not.toMatch(/machine|misheard|read as two sentences/i);
    expect(WRITTEN_RULES).toContain("a mistake in anything formal");
    expect(WRITTEN_RULES).toContain("A missing article");
    expect(WRITTEN_RULES).toContain("two-way");
  });

  it("knows who is addressed as Sie", () => {
    const task = (id: string) =>
      EXAMS.flatMap((e) => e.parts.flatMap((p) => p.prompts)).find((p) => p.id === id)!.task;
    expect(toSie(task("chef-frei"), "Hallo,")).toBe(true);
    expect(toSie("Schreiben Sie an das Fundbüro.", "Sehr geehrte Damen und Herren,")).toBe(true);
    expect(toSie("Schreiben Sie Ihrem Freund Ben.", "Lieber Ben,")).toBe(false);
  });

  it("costs points when it's far too short", () => {
    const bands = { task: "A", interaction: "A", vocabulary: "A", grammar: "A" } as const;
    const task = (count: number) => capForLength({ ...bands }, count, 80, [0.25, 0.5, 0.75]).task;
    expect([15, 35, 55, 62].map(task)).toEqual(["E", "D", "C", "A"]);
  });
});

it("logs what a provider calls an error, never what it says", () => {
  expect(errorCode('{"error":{"code":"rate_limit_exceeded","message":"Ich heiße Anna"}}')).toBe(
    "rate_limit_exceeded",
  );
  expect(errorCode('{"error":{"code":"Ich heiße Anna"}}')).toBe("");
  expect(errorCode("Ich heiße Anna")).toBe("");
});
