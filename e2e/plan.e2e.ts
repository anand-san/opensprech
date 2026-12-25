/** Life with a learning plan: Today, the review, Settings. */
import { expect, type Page, test } from "@playwright/test";

import type { Today } from "../src/shared/api.ts";
import { call, screenshot, signIn, talkToTheEnd } from "./learner.ts";

test.beforeEach(async ({ page }) => {
  if (test.info().project.name === "phone") await page.setViewportSize({ width: 360, height: 740 });
});

const HOME = { goal: "life", need: "home", ease: "fine", level: "A2" };
const lead = (page: Page) =>
  page.getByRole("region", { name: /^Your learning plan: what's next$/ });
const plan = (page: Page) => page.getByRole("region", { name: /^Your learning plan/ }).last();

/** Shows Today as it would be. */
async function pretend(page: Page, change: (today: Today) => void) {
  const today = await call<Today>(page, "GET", "/today");
  change(today);
  await page.route("**/api/today", (route) => route.fulfill({ json: today }));
  await page.reload();
}

test("a conversation of the plan, and what comes after it", async ({ page }) => {
  test.setTimeout(120_000);
  await signIn(page);
  await call(page, "PUT", "/plan", HOME);
  await page.goto("/app");
  await expect(page.getByText("Next in your learning plan: 1 of 3")).toBeVisible();
  await expect(lead(page).getByRole("heading", { name: "Paket beim Nachbarn" })).toBeVisible();
  await expect(plan(page).getByRole("listitem")).toHaveCount(4);
  await expect(page.getByText("What do you have to say in German this week?")).toHaveCount(0);
  await screenshot(page, "today-plan");
  await screenshot(page, "today-plan-screen", false);

  await lead(page).getByRole("button", { name: "Another scene" }).click();
  await expect(lead(page).getByRole("heading", { level: 2 })).not.toHaveText("Paket beim Nachbarn");
  await lead(page).getByRole("button", { name: "Start talking" }).click();
  await expect(page).toHaveURL(/\/talk\//);
  await talkToTheEnd(page);

  await page.goto("/app");
  await expect(page.getByText("Next in your learning plan: 2 of 3")).toBeVisible();
  await expect(lead(page).getByRole("heading", { name: "Your own conversation" })).toBeVisible();
  await expect(plan(page).getByRole("link", { name: /Done/ })).toHaveAttribute(
    "href",
    /\/app\/talk\//,
  );
  await screenshot(page, "today-plan-own");
  await lead(page).getByRole("button", { name: "Describe it" }).click();
  await expect(page.getByLabel("What's coming up?")).toHaveValue(/I have to call my landlord/);
  await page.keyboard.press("Escape");
  await lead(page).getByRole("button", { name: "Nothing coming up" }).click();
  await expect(lead(page).getByRole("button", { name: "Another scene" })).toBeVisible();
});

test("three done, and the next three", async ({ page }) => {
  await signIn(page);
  await call(page, "PUT", "/plan", HOME);
  await page.goto("/app");
  await pretend(page, (today) => {
    today.learningPlan!.over = true;
    today.learningPlan!.steps.forEach((step) => {
      step.done = true;
      step.talkId = "11111111-1111-4111-8111-111111111111";
    });
    today.drill = { topic: "verb-last", reason: "mistakes", mistakes: 3 };
  });
  await expect(page.getByRole("heading", { name: "Three conversations, done" })).toBeVisible();
  await screenshot(page, "today-round");
  await page.unroute("**/api/today");
  await page.route("**/api/plan/next", async (route) =>
    route.fulfill({ json: (await call<Today>(page, "GET", "/today")).learningPlan }),
  );
  await page.getByRole("button", { name: "Plan the next three" }).click();
  await expect(page.getByText("Next in your learning plan: 1 of 3")).toBeVisible();
  // The button is gone, and what they pressed it for has the focus
  await expect(lead(page).getByRole("heading", { level: 2 })).toBeFocused();
});

test("an exam, before and after", async ({ page }) => {
  await signIn(page);
  await page.goto("/app");
  const { day } = await call<Today>(page, "GET", "/today");
  const soon = new Date(Date.parse(day) + 49 * 86_400_000).toISOString().slice(0, 10);
  await call(page, "PUT", "/plan", {
    goal: "exam",
    need: "exam",
    examId: "goethe-b1",
    examDate: soon,
    ease: "fine",
    level: "B1",
  });
  await page.goto("/app");
  await expect(page.getByText("Goethe-Zertifikat B1 in 49 days: 1 of 3")).toBeVisible();
  await expect(page.getByText("until your")).toHaveCount(0);
  await screenshot(page, "today-plan-exam");
  await lead(page).getByRole("button", { name: "Something else" }).click();
  await expect(lead(page).getByRole("heading", { level: 2 })).not.toHaveText(/Gemeinsam/);

  await pretend(page, (today) => {
    today.profile.examDate = "2026-12-01";
    today.learningPlan!.over = true;
  });
  await expect(page.getByRole("heading", { name: "Your exam is behind you" })).toBeVisible();
  await screenshot(page, "today-exam-over");
});

test("the week's conversations are used up, and the plan waits", async ({ page }) => {
  await signIn(page);
  await call(page, "PUT", "/plan", HOME);
  await page.goto("/app");
  await pretend(page, (today) => {
    today.allowance.talk.used = today.allowance.talk.limit;
  });
  await expect(page.getByText("More conversations on Monday.")).toBeVisible();
  await expect(plan(page).getByRole("button")).toHaveCount(0);
  await screenshot(page, "today-plan-limit");
});

test("people from before see one new card, and nobody sends them away", async ({ page }) => {
  await signIn(page);
  await call(page, "PATCH", "/profile", { onboarded: true, level: "A2" });
  await page.goto("/app");
  const card = page.getByRole("link", { name: /Three conversations, picked for you/ });
  await expect(card).toBeVisible();
  await expect(page).toHaveURL(/\/app$/);
  await screenshot(page, "today-offer");
  await card.click();
  await expect(page.getByRole("heading", { name: "What do you need German for?" })).toBeVisible();
  await page.goBack();
  await expect(card).toBeVisible();
});
