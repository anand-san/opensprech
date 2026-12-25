/** The articles: they read well everywhere, their demos run, and they lead into the app. */
import { type Page, expect, test } from "@playwright/test";

import { ARTICLE_LINKS, articlePath } from "../src/shared/content/article-links.ts";

const deployed = Boolean(process.env.E2E_URL);

async function screenshot(page: Page, name: string) {
  const tooWide = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(tooWide, `${name} is wider than the screen`).toBeLessThanOrEqual(0);
  // Down the page once, so the pictures load and the demos run
  const height = await page.evaluate(() => document.documentElement.scrollHeight);
  for (let y = 0; y < height; y += 400) {
    await page.evaluate((top) => window.scrollTo({ top, behavior: "instant" }), y);
    await page.waitForTimeout(150);
  }
  await page.waitForTimeout(1500);
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
  await page.screenshot({
    animations: "disabled",
    path: `test-results/e2e/screens/${test.info().project.name}/${name}.png`,
    fullPage: true,
  });
}

test("every article can be found and read", async ({ page }) => {
  test.setTimeout(90_000);
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  await page.goto("/say/heating");
  await expect(
    page.getByRole("link", { name: "A German phone call, practised from start to finish" }),
  ).toBeVisible();
  await page.getByRole("contentinfo").getByRole("link", { name: "Articles" }).click();
  await expect(page).toHaveURL("/blog");
  await screenshot(page, "articles");
  for (const { slug, title } of ARTICLE_LINKS) {
    await page.goto("/blog");
    await page.getByRole("link", { name: title }).click();
    await expect(page).toHaveURL(articlePath(slug));
    await expect(page).toHaveTitle(new RegExp(`^${title.replace("?", "\\?")}`));
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(title);
    await screenshot(page, `article-${slug}`);
  }
  await page.goto("/blog/nothing-here");
  await expect(page.getByRole("link", { name: "Go home" })).toBeVisible();
  expect(errors).toEqual([]);
});

test("the pictures are there, one for each theme", { tag: "@look" }, async ({ page }) => {
  await page.goto(articlePath("german-phone-call-start-to-finish"));
  const pictures = page.getByRole("img", { name: /call|card/i }).and(page.locator("img"));
  await expect(pictures).toHaveCount(4);
  for (const picture of await pictures.all()) {
    await picture.scrollIntoViewIfNeeded();
    await expect
      .poll(() => picture.evaluate((img) => (img as HTMLImageElement).naturalWidth))
      .toBe(780);
    const dark = test.info().project.name === "dark";
    await expect(picture).toHaveAttribute("src", dark ? /-dark\.webp$/ : /-light\.webp$/);
  }
});

test("a sentence puts itself right, again if you like", async ({ page }) => {
  await page.goto(articlePath("german-phone-call-start-to-finish"));
  const demo = page.getByRole("figure").filter({ hasText: "After weil, the verb goes to the end" });
  await demo.scrollIntoViewIfNeeded();
  const sentence = demo.locator("[aria-hidden] .sr-only");
  await expect(sentence).toHaveText("weil meine Heizung kaputt ist");
  await demo.getByRole("button", { name: "Watch it again" }).click();
  await expect(sentence).toHaveText("weil meine Heizung ist kaputt");
  await expect(sentence).toHaveText("weil meine Heizung kaputt ist");
});

test("one tap leads from an article into its scene", async ({ page }) => {
  test.skip(deployed, "Makes a guest account.");
  await page.goto(articlePath("german-phone-call-start-to-finish"));
  await page.getByRole("button", { name: "Make this call" }).click();
  await expect(page).toHaveURL(/\/talk\//);
  await expect(page.getByText("Die Heizung ist kalt")).toBeVisible();
});
