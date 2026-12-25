/** Life with a learning plan: Today, the review, Settings. */
import { expect, type Page, test } from "@playwright/test";

import type { Talk, Today } from "../src/shared/api.ts";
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

test("a conversation of the plan, and what comes after it", { tag: "@look" }, async ({ page }) => {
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
  // The main button is on the first screen, above the menu at the bottom
  const start = await lead(page).getByRole("button", { name: "Start talking" }).boundingBox();
  const menu = page.viewportSize()!.width < 768 ? 60 : 0;
  expect(start!.y + start!.height).toBeLessThanOrEqual(page.viewportSize()!.height - menu);

  // Until the other scene is there, nothing starts: it would be the old one, and wouldn't count
  await page.route("**/api/plan", async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 1000));
    await route.continue();
  });
  await lead(page).getByRole("button", { name: "Another scene" }).click();
  await expect(lead(page).getByRole("button", { name: "Start talking" })).toBeDisabled();
  await expect(lead(page).getByRole("heading", { level: 2 })).not.toHaveText(/Paket beim Nachbarn/);
  await page.unroute("**/api/plan");
  await lead(page).getByRole("button", { name: "Start talking" }).click();
  await expect(page).toHaveURL(/\/talk\//);
  await talkToTheEnd(page);

  const card = page.getByRole("region", { name: "Your learning plan" });
  await expect(card.getByText("1 of 3 in your learning plan done")).toBeVisible();
  await expect(card.getByText("Next: your own conversation, any day you like.")).toBeVisible();
  await screenshot(page, "review-plan");
  await card.getByRole("button", { name: "Too hard" }).click();
  const reply = card.getByText(
    "Good to know. The next ones are easier, and people will be patient.",
  );
  await expect(reply).toBeFocused();
  await expect(card.getByText("How was it for you?")).toHaveCount(0);
  await card.scrollIntoViewIfNeeded();
  await screenshot(page, "review-plan-hard", false);
  // Asked once in a round
  await page.reload();
  await expect(card.getByText("1 of 3 in your learning plan done")).toBeVisible();
  await expect(card.getByText("How was it for you?")).toHaveCount(0);
  await card.getByRole("link", { name: "See your learning plan" }).click();
  await expect(plan(page).getByRole("listitem").nth(2)).toContainText("A1 ·");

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
  await expect(lead(page).getByRole("button", { name: "Describe it" })).toBeFocused();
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
  await expect(page.getByRole("button", { name: "Start talking" })).toHaveCount(0);
  // It can go into the calendar, for the day there's a conversation again
  await plan(page).getByRole("button", { name: "Put it in Google Calendar" }).click();
  await expect(page.getByLabel("Day")).toContainText(/\w/);
  await page.getByRole("button", { name: "Cancel" }).click();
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

test("a guest's plan moves into the account", async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto("/welcome");
  for (const name of [/Life here/, /Shops and getting around/, /Just starting/]) {
    await page.getByRole("button", { name }).click();
    await page.waitForTimeout(300);
  }
  await page.getByRole("button", { name: "Skip the questions" }).click();
  await page.getByRole("button", { name: "Start talking" }).click();
  await talkToTheEnd(page);
  await expect(page.getByText("1 of 3 in your learning plan done")).toBeVisible();
  await expect(page.getByText(/7 conversations a week/)).toBeVisible();
  await screenshot(page, "review-plan-guest");
  // On Today an account is what's missing
  await page.goto("/app");
  await expect(lead(page).getByRole("link", { name: "Go on with a free account" })).toBeVisible();
  await lead(page).getByRole("link", { name: "Go on with a free account" }).click();
  await expect(page.getByText(/^Your learning plan, your conversation/)).toBeVisible();
  await screenshot(page, "sign-in-plan", false);
  await signIn(page);
  await page.goto("/app");
  await expect(page.getByText("Next in your learning plan: 2 of 3")).toBeVisible();
});

test("a page with help is no place for a plan", async ({ page }) => {
  await signIn(page);
  await call(page, "PUT", "/plan", HOME);
  await page.goto("/app");
  await lead(page).getByRole("button", { name: "Start talking" }).click();
  await talkToTheEnd(page);
  const id = page.url().split("/").pop()!;
  const talk = await call<Talk>(page, "GET", `/talks/${id}`);
  talk.review!.care = true;
  await page.route(`**/api/talks/${id}`, (route) => route.fulfill({ json: talk }));
  await page.reload();
  await expect(page.getByRole("heading", { name: "Take care of yourself" })).toBeVisible();
  await expect(page.getByText(/learning plan|How was it for you|Next:/)).toHaveCount(0);
});

test("Settings: changing the plan, and going without one", async ({ page }) => {
  await signIn(page);
  await call(page, "PUT", "/plan", HOME);
  await page.goto("/app/settings");
  const section = page.getByRole("region", { name: "Your learning plan" });
  await expect(section.getByText("Life here: My flat")).toBeVisible();
  await expect(section.getByText("0 of 3 done")).toBeVisible();
  await expect(page.getByRole("combobox", { name: "German for" })).toHaveCount(0);
  await screenshot(page, "settings-plan", false);
  // Another level, another plan
  await page.getByRole("combobox", { name: "Level" }).click();
  await page.getByRole("option", { name: /^B1/ }).click();
  await expect
    .poll(async () => (await call<Today>(page, "GET", "/today")).learningPlan!.steps[0]!.level)
    .toBe("B1");
  await section.getByRole("button", { name: "Remove" }).click();
  await expect(
    section.getByText("No plan any more. You can make one here any time."),
  ).toBeVisible();
  await expect(page.getByRole("combobox", { name: "German for" })).toBeVisible();
  await screenshot(page, "settings-no-plan", false);
  await section.getByRole("link", { name: "Start" }).click();
  await expect(page.getByRole("heading", { name: "What do you need German for?" })).toBeVisible();
});

test("the front page and the level check lead to a plan", async ({ page }) => {
  await page.goto("/");
  const line = page.getByRole("link", { name: "Make a learning plan" });
  // Everything there is to tap, on one screen of a small phone
  for (const door of ["The heating is broken", "I have a speaking exam", "Something else"]) {
    await expect(page.getByRole("button", { name: door })).toBeInViewport({ ratio: 1 });
  }
  await expect(line).toBeInViewport({ ratio: 1 });
  await screenshot(page, "front-plan", false);
  await line.click();
  await expect(page.getByRole("heading", { name: "What do you need German for?" })).toBeFocused();

  await page.goto("/check");
  for (let question = 0; question < 4; question++) {
    await page.getByRole("button", { name: "I don't know" }).click();
    await page.waitForTimeout(350);
  }
  await screenshot(page, "check-plan");
  await page.getByRole("link", { name: "Make a learning plan" }).click();
  await page.getByRole("button", { name: /Life here/ }).click();
  await page.getByRole("button", { name: /My flat/ }).click();
  // The level is known, and beginners aren't asked how speaking feels
  await expect(page.getByText("We'd start you at A1.")).toBeVisible();
});

test("words for what's coming up, with one tap", async ({ page }) => {
  await signIn(page);
  await call(page, "PUT", "/plan", HOME);
  await page.goto("/app");
  const card = page.getByRole("button", { name: /Words you'll need/ });
  await expect(card).toContainText("Finding and keeping a flat: a dozen or so to begin with.");
  await screenshot(page, "today-words");
  await card.click();
  await expect(page.getByRole("link", { name: /\d+ cards due/ })).toBeVisible();
  await expect(card).toHaveCount(0);
});

test("the next conversation goes into Google Calendar, by hand", async ({ page, context }) => {
  // Nobody has to reach Google for this
  await context.route("https://calendar.google.com/**", (route) =>
    route.fulfill({ contentType: "text/html", body: "Google's form" }),
  );
  await page.clock.setFixedTime(new Date("2026-12-25T18:30:00+01:00"));
  await signIn(page);
  await call(page, "PUT", "/plan", { ...HOME, timezone: "Europe/Berlin" });
  await page.goto("/app");
  await pretend(page, (today) => {
    today.day = "2026-12-25";
  });
  await expect(page.getByRole("button", { name: "Put it in Google Calendar" })).toHaveCount(1);
  // Only the keyboard
  await page.getByRole("button", { name: "Put it in Google Calendar" }).focus();
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog", { name: "When will you talk?" });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByLabel("Time")).toHaveValue("19:00");
  await screenshot(page, "plan-calendar", false);
  const link = dialog.getByRole("link", { name: "Open Google Calendar" });
  const dates = async () => new URL((await link.getAttribute("href"))!).searchParams.get("dates");
  expect(await dates()).toBe("20261226T180000Z/20261226T181500Z");
  await expect(link).toHaveAttribute("target", "_blank");
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Put it in Google Calendar" })).toBeFocused();

  // Today, and too late for that
  await page.keyboard.press("Enter");
  await dialog.getByLabel("Day").click();
  await page.getByRole("button", { name: /December 25th/ }).click();
  expect(await dates()).toBe("20261225T180000Z/20261225T181500Z");
  await dialog.getByLabel("Time").fill("18:00");
  await expect(dialog.getByText("That time is over. Pick a later one.")).toBeVisible();
  await expect(link).toHaveCount(0);
  await expect(dialog.getByRole("button", { name: "Open Google Calendar" })).toBeDisabled();
  await screenshot(page, "plan-calendar-over", false);
  await dialog.getByLabel("Time").fill("20:15");
  const tab = context.waitForEvent("page");
  await link.click();
  expect((await tab).url()).toContain("calendar.google.com/calendar/render");
  await expect(dialog).toHaveCount(0);

  // The time is remembered, and Cancel changes nothing
  await page.getByRole("button", { name: "Put it in Google Calendar" }).click();
  await expect(dialog.getByLabel("Time")).toHaveValue("20:15");
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(dialog).toHaveCount(0);
});

test("whoever talked first is asked only what we don't know", async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto("/");
  await page.getByRole("button", { name: "The heating is broken" }).click();
  await expect(page).toHaveURL(/\/talk\//);
  // As they can in the briefing
  await call(page, "PATCH", "/profile", { level: "B1" });
  await talkToTheEnd(page);
  await signIn(page);
  await page.goto("/app");
  // Not sent to /welcome: the plan is offered here
  const card = page.getByRole("link", { name: /Three conversations, picked for you/ });
  await expect(card).toContainText("Go on from your last conversation.");
  await expect(page).toHaveURL(/\/app$/);
  await screenshot(page, "today-offer-talked");
  await card.click();
  // What they played says what it's about
  await expect(page.getByRole("button", { name: /Life here/ })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await page.getByRole("button", { name: /Life here/ }).click();
  await expect(page.getByRole("button", { name: /My flat/ })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await page.getByRole("button", { name: /My flat/ }).click();
  await page.getByRole("button", { name: /I answer in German/ }).click();
  const first = page.getByRole("listitem").first();
  await expect(first).toContainText("Die Heizung ist kalt");
  await expect(first).toContainText("Done");
  await expect(page.getByRole("button", { name: "Describe it" })).toBeVisible();
  await screenshot(page, "welcome-6-done");
});

test("their own conversation, with its date", async ({ page }) => {
  test.setTimeout(120_000);
  await signIn(page);
  const { day } = await call<Today>(page, "GET", "/today");
  const tomorrow = new Date(Date.parse(day) + 86_400_000).toISOString().slice(0, 10);
  await call(page, "PUT", "/plan", { ...HOME, realDay: tomorrow });
  await page.goto("/app");
  await expect(lead(page).getByText("Before the real one tomorrow.")).toBeVisible();
  await lead(page).getByRole("button", { name: "Describe it" }).click();
  await page.getByRole("button", { name: "Set the scene" }).click();
  await expect(page).toHaveURL(/\/talk\//, { timeout: 20_000 });
  await talkToTheEnd(page);
  await expect(page.getByText("1 of 3 in your learning plan done")).toBeVisible();
  await page.goto("/app");
  // The date is an appointment like any other, and the plan goes on below it
  await expect(page.getByRole("region", { name: "Your appointment" })).toBeVisible();
  await expect(plan(page).getByRole("link", { name: /Your own conversation/ })).toContainText(
    "Done",
  );
  await expect(plan(page).getByRole("button", { name: "Start talking" })).toBeVisible();
  await screenshot(page, "today-appointment");
});
