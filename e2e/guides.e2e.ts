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
