/** From "what do you need German for?" to a learning plan, and through it. */
import { expect, type Page, test } from "@playwright/test";

import { CHECK_ITEMS } from "../src/shared/content/level-check.ts";
import { screenshot, signIn } from "./learner.ts";

test.beforeEach(async ({ page }) => {
  // The smallest phone people still have
  if (test.info().project.name === "phone") await page.setViewportSize({ width: 360, height: 740 });
});

const button = (page: Page, name: string | RegExp) => page.getByRole("button", { name });
const heading = (page: Page, name: string | RegExp) => page.getByRole("heading", { name });
const steps = (page: Page) => page.getByRole("listitem");

/** Answers one question of the level check. */
async function answer(page: Page, right: boolean) {
  const sentence = page.locator("p[lang=de]");
  await expect(sentence).toHaveCount(1);
  const shown = await sentence.innerText();
  const text = shown.replace(/gap/, "").replace(/\s+/g, " ").trim();
  if (!right) {
    await button(page, "I don't know").click();
  } else {
    const plain = (s: string) => s.replace(/_+/, "").replace(/\s+/g, " ").trim();
    const item = CHECK_ITEMS.find((i) => plain(i.sentence) === text);
    expect(item, `Which question is "${text}"?`).toBeDefined();
    await page.getByRole("button", { name: item!.answer, exact: true }).click();
  }
  // The old one leaves before the next one comes
  await expect.poll(async () => (await sentence.allInnerTexts()).includes(shown)).toBe(false);
}

test(
  "a stranger answers six questions and is in the first conversation",
  { tag: "@look" },
  async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto("/welcome");
    await expect(heading(page, "What do you need German for?")).toBeFocused();
    await expect(page.getByRole("progressbar", { name: "Progress" })).toHaveAttribute(
      "aria-valuenow",
      "0",
    );
    await screenshot(page, "welcome-1-goal", false);
    await button(page, /Life here/).click();
    await expect(heading(page, "What's coming up?")).toBeFocused();
    await screenshot(page, "welcome-2-need", false);
    await button(page, /Meeting people/).click();
    await expect(heading(page, "How is your German?")).toBeFocused();
    await screenshot(page, "welcome-3-level");
    await button(page, /Holding a conversation/).click();
    await expect(page.getByText("About six questions.")).toBeVisible();
    await screenshot(page, "welcome-4-check", false);
    await answer(page, true);

    // A reload in the middle loses nothing
    await page.reload();
    await expect(page.getByText("What fits?")).toBeVisible();
    await expect(page.getByText("About six questions.")).toHaveCount(0);
    for (const right of [true, true, false, false]) await answer(page, right);

    await expect(heading(page, /Somebody speaks German to you/)).toBeFocused();
    await screenshot(page, "welcome-5-speaking", false);
    // Back to the question before, not into the check
    await page.goBack();
    await expect(heading(page, "How is your German?")).toBeVisible();
    await expect(button(page, /Holding a conversation/)).toHaveAttribute("aria-pressed", "true");
    await button(page, /Holding a conversation/).click();
    await expect(heading(page, /Somebody speaks German to you/)).toBeVisible();
    await button(page, /the words don't come/).click();

    await expect(heading(page, "Three conversations, picked for you")).toBeFocused();
    await expect(page.getByText("For getting to know people. We'd start you at B1.")).toBeVisible();
    await expect(page.getByText(/the first one is a level easier/)).toBeVisible();
    await expect(steps(page)).toHaveCount(3);
    await expect(steps(page).nth(0)).toContainText("A2 · Face to face");
    await expect(steps(page).nth(1)).toContainText("Your own conversation");
    await expect(button(page, "Start talking")).toBeInViewport();
    await screenshot(page, "welcome-6-plan");
    await screenshot(page, "welcome-6-plan-screen", false);

    await button(page, "Start talking").click();
    await expect(page).toHaveURL(/\/talk\//);
    expect(errors).toEqual([]);
  },
);

test("the plan shows, even when Today was asked for while it was being saved", async ({ page }) => {
  // On a real connection, the page hears of the new guest first, and asks before the plan is there
  let asked = 0;
  await page.route("**/api/today", async (route) => {
    const early = asked++ === 0;
    const response = await route.fetch();
    if (early) await new Promise((resolve) => setTimeout(resolve, 2000));
    await route.fulfill({ response });
  });
  await page.route("**/api/plan", async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 1000));
    await route.continue();
  });
  await page.goto("/welcome");
  await button(page, /Life here/).click();
  await button(page, /My flat/).click();
  await button(page, /Just starting/).click();
  for (const right of [false, false]) await answer(page, right);
  await expect(button(page, "Start talking")).toBeVisible({ timeout: 10_000 });
  await expect(steps(page)).toHaveCount(3);
});

test("for an exam, the exam says where the questions begin", async ({ page }) => {
  await page.goto("/welcome");
  await button(page, /An exam/).click();
  await expect(heading(page, "Which exam?")).toBeFocused();
  await screenshot(page, "welcome-2-exam", false);
  await page.getByLabel("When?").click();
  await page.getByRole("button", { name: "Go to the Next Month" }).click();
  await page.locator("[role=gridcell] button:not([disabled])").nth(14).click();
  await button(page, "Continue").click();
  // Nobody asks how good they are
  await expect(page.getByText("What fits?")).toBeVisible();
  for (const right of [false, true, true, true, false, false]) await answer(page, right);
  await button(page, /I answer in German/).click();
  await expect(
    page.getByText(/^For your Goethe-Zertifikat B1, in \d+ days\. We'd start you at B1\.$/),
  ).toBeVisible();
  await expect(steps(page).nth(0)).toContainText("Teil 1: Gemeinsam etwas planen");
  await screenshot(page, "welcome-6-exam");
  await page.getByRole("link", { name: "Practise this part" }).click();
  await expect(page).toHaveURL(/\/app\/exam\/goethe-b1\/planen$/);
});

test("a level that isn't theirs can be put right on the plan", async ({ page }) => {
  await page.goto("/welcome");
  await button(page, /My partner/).click();
  await expect(heading(page, "Who do you want to talk to?")).toBeFocused();
  await button(page, /My partner/).click();
  await button(page, /Holding a conversation/).click();
  for (const right of [false, false, true, true, true]) await answer(page, right);
  await button(page, /We end up in English/).click();
  await expect(page.getByText("You said B1. The questions point to A2")).toBeVisible();
  // At home they speak English too, and that's the third conversation
  await expect(steps(page).nth(2)).toContainText("You bring them back to German");
  await screenshot(page, "welcome-6-note");
  await page.getByRole("tab", { name: "A man" }).click();
  await button(page, "Start at B1 anyway").click();
  await expect(page.getByText("We'd start you at B1.")).toBeVisible();
  await expect(page.getByText("You said B1")).toHaveCount(0);

  await button(page, "Add the date").click();
  await page.getByLabel("When is the real one?").click();
  await page.locator("[role=gridcell] button:not([disabled])").nth(1).click();
  await expect(steps(page).nth(0)).toContainText("Before the real one tomorrow.");
  await expect(button(page, "Describe it")).toBeVisible();
  await screenshot(page, "welcome-6-date");
  await button(page, "Describe it").click();
  await expect(page.getByLabel("What's coming up?")).toHaveValue(/I want to tell my partner/);
  await screenshot(page, "welcome-7-own", false);
});

test("beginners aren't asked how speaking feels, and see their plan after the questions", async ({
  page,
}) => {
  await page.goto("/welcome");
  await button(page, /Life here/).click();
  await button(page, /My flat/).click();
  await button(page, /Just starting/).click();
  for (const right of [false, false]) await answer(page, right);
  await expect(page.getByText("We'd start you at A1.")).toBeVisible();
  await expect(steps(page).nth(0)).toContainText("Neu im Haus");
  // Back doesn't end in a circle
  await page.goBack();
  await expect(heading(page, "How is your German?")).toBeVisible();
  await page.goForward();
  await expect(heading(page, "Three conversations, picked for you")).toBeVisible();
  await page.reload();
  await expect(steps(page)).toHaveCount(3);
});

test("Not now leads into the app, and never back here", async ({ page }) => {
  await page.goto("/welcome");
  await button(page, "Not now").click();
  await expect(page).toHaveURL("/");

  await signIn(page);
  await page.goto("/app");
  await expect(page).toHaveURL(/\/welcome$/);
  await button(page, "Not now").click();
  await expect(page).toHaveURL(/\/app$/);
  await page.reload();
  await expect(heading(page, /^Hallo/)).toBeVisible();
  await expect(page).toHaveURL(/\/app$/);
});

test("when there's no room for another guest, signing in makes the plan", async ({ page }) => {
  await page.route("**/api/auth/sign-in/anonymous", (route) =>
    route.fulfill({ status: 429, json: { message: "Too many" } }),
  );
  // Nothing else on the page is still moving when the plan arrives
  await page.route("**/api/plan", async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 1000));
    await route.continue();
  });
  await page.goto("/welcome");
  await button(page, /Because I like it/).click();
  await button(page, /Shops and getting around/).click();
  await button(page, /Getting by/).click();
  await button(page, "Skip the questions").click();
  await button(page, /I answer in German/).click();
  await expect(page.getByText(/Many people are trying OpenSprech/)).toBeVisible();
  await screenshot(page, "welcome-refused", false);
  await page.getByRole("link", { name: "Sign in for free" }).click();

  const email = `welcome-${crypto.randomUUID()}@example.com`;
  await page.getByLabel("Email").fill(email);
  await button(page, "Email me a code").click();
  await expect(page.getByLabel("Code")).toBeVisible();
  await expect(async () => {
    const response = await page.request.get(`/api/dev/sign-in-code?email=${email}`);
    const { code } = (await response.json()) as { code: string };
    await page.getByLabel("Code").fill(code);
  }).toPass();
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(heading(page, "Three conversations, picked for you")).toBeVisible();
  await expect(steps(page)).toHaveCount(3);
  // And it stays, also after a reload
  await expect(page).toHaveURL(/step=plan$/);
  // In their account, not as a guest
  const me = (await (await page.request.get("/api/me")).json()) as { user: { email: string } };
  expect(me.user.email).toBe(email);
});

test("the whole way with the keyboard", { tag: "@desktop" }, async ({ page }) => {
  await page.goto("/welcome");
  /** Tabs from the heading to a button and presses it. */
  const press = async (name: RegExp | string) => {
    const target = page.getByRole("button", { name });
    for (let i = 0; i < 12; i++) {
      await page.keyboard.press("Tab");
      if (await target.evaluate((el) => el === document.activeElement)) break;
    }
    await expect(target).toBeFocused();
    await page.keyboard.press("Enter");
  };
  await expect(heading(page, "What do you need German for?")).toBeFocused();
  await press(/^Work/);
  await expect(heading(page, "What's coming up at work?")).toBeFocused();
  await press(/A job interview/);
  await expect(heading(page, "How is your German?")).toBeFocused();
  await press(/Fairly fluent/);
  // 0: I don't know
  for (let i = 0; i < 4; i++) {
    const before = await page.locator("p[lang=de]").innerText();
    await page.keyboard.press("0");
    await expect
      .poll(async () => (await page.locator("p[lang=de]").allInnerTexts())[0])
      .not.toBe(before);
  }
  await expect(heading(page, /Somebody speaks German to you/)).toBeFocused();
  await press(/I answer in German/);
  await expect(heading(page, "Three conversations, picked for you")).toBeFocused();
  await press("Start at B2 anyway");
  await expect(page.getByText("We'd start you at B2.")).toBeVisible();
  await press("Start talking");
  await expect(page).toHaveURL(/\/talk\//);
});
