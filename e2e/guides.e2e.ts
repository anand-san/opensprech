/** The pages people find through a search: what to say, and the way from there into a conversation. */
import { type Page, expect, test } from "@playwright/test";

import { GUIDE_LINKS, guidePath } from "../src/shared/content/guide-links.ts";

const deployed = Boolean(process.env.E2E_URL);

async function screenshot(page: Page, name: string) {
  const tooWide = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(tooWide, `${name} is wider than the screen`).toBeLessThanOrEqual(0);
  await page.screenshot({
    animations: "disabled",
    path: `test-results/e2e/screens/${test.info().project.name}/${name}.png`,
    fullPage: true,
  });
}

test("every guide starts with the way to practise it", async ({ page }) => {
  for (const { slug, title } of GUIDE_LINKS) {
    await page.goto(guidePath(slug));
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(title);
    await expect(page).toHaveTitle(new RegExp(`^${title}`));
    await expect(page.getByRole("button", { name: /^Practise/ }).first()).toBeInViewport();
    await expect(page.getByText("Five minutes, free, no account.").first()).toBeInViewport();
    await screenshot(page, `guide-${slug}`);
  }
});

test("one tap leads from a guide into its scene", async ({ page }) => {
  test.skip(deployed, "Makes a guest account.");
  await page.goto("/say/doctor");
  await page.getByRole("button", { name: "Practise this call" }).first().click();
  await expect(page).toHaveURL(/\/talk\//);
  await expect(page.getByText("Ein Termin beim Hausarzt")).toBeVisible();
});

test("the message to send is one tap away", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto("/say/calling-in-sick");
  await page.getByRole("button", { name: "Copy the message" }).click();
  await expect(page.getByRole("button", { name: "Copied" })).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toMatch(
    /^Guten Morgen, Frau \[Weber\],\n\nich bin leider krank/,
  );
});

test("the exam guide leads into a planning task, in the format you pick", async ({ page }) => {
  test.skip(deployed, "Makes a guest account.");
  await page.goto("/say/gemeinsam-etwas-planen");
  await page.getByRole("button", { name: "the DTZ" }).first().click();
  await expect(page).toHaveURL(/\/talk\//);
  await expect(page.getByText("Zusammen Deutsch üben")).toBeVisible();
  await expect(page.getByText("6 minutes in the real exam")).toBeVisible();
  await screenshot(page, "guide-exam-briefing");
  // Not once you've used it up
  const today = await (await page.request.get("/api/today")).json();
  today.allowance.exam.used = today.allowance.exam.limit;
  await page.route("**/api/today", (route) => route.fulfill({ json: today }));
  await page.goto("/say/gemeinsam-etwas-planen");
  await expect(page.getByText("You've used your guest exam task.").first()).toBeVisible();
  await expect(page.getByRole("link", { name: "Sign in for free" }).first()).toBeInViewport();
  await screenshot(page, "guide-exam-limit");
});
