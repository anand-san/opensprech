/** What the machine hears wrong is never the learner's mistake: on the call, in the review, on the sheet. */
import { type Page, expect, test } from "@playwright/test";

import { toWav } from "../src/client/voice/wav.ts";

test.skip(Boolean(process.env.E2E_URL), "Uses the scripted call and the scripted review.");

async function screenshot(page: Page, name: string) {
  const tooWide = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(tooWide, `${name} is wider than the screen`).toBeLessThanOrEqual(0);
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
  await page.waitForTimeout(700);
  await page.screenshot({
    animations: "disabled",
    path: `test-results/e2e/screens/${test.info().project.name}/${name}.png`,
    fullPage: true,
  });
}

/** What the scripted speech-to-text "hears". */
async function recordingOf(text: string): Promise<Buffer> {
  const data = Buffer.from(`TEXT:${text}`);
  const wav = Buffer.from(await toWav(new Float32Array(16_000 + data.length)).arrayBuffer());
  data.copy(wav, wav.length - data.length);
  return wav;
}

test("say on a call that it isn't what you said", async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto("/");
  await page.getByRole("button", { name: /Heizung ist kalt/ }).click();
  await page.getByRole("button", { name: "Call", exact: true }).click();
  const line = page.locator("main").getByText(/seit drei Tage\./);
  await expect(line).toBeVisible({ timeout: 30_000 });
  const object = page.getByRole("button", { name: "Not what I said" });
  await expect(object).toBeVisible();
  const path = `test-results/e2e/screens/${test.info().project.name}`;
  await page.screenshot({ path: `${path}/call-not-what-i-said.png` });
  await object.click();
  await expect(page.getByText("Nein, ich meinte …")).toBeVisible();
  await expect(page.locator("s").getByText(/seit drei Tage\./)).toBeVisible();
  await expect(object).toBeHidden();
  await page.screenshot({ path: `${path}/call-misheard.png` });
  // They ask again, and it's said again
  await expect(page.getByText("Wie bitte? Können Sie das noch einmal sagen?").last()).toBeVisible();
  await expect(page.locator("s")).toHaveCount(0, { timeout: 10_000 });
  await expect(line).toBeVisible();
  await expect(page).toHaveURL(/\/app\/talk\//, { timeout: 60_000 });
  // Said twice, but only counted once
  await page.getByRole("button", { name: "The whole conversation" }).click();
  await expect(page.getByRole("listitem").getByText(/seit drei Tage\./)).toHaveCount(1);
});

test(
  "what was misheard doesn't count, unless they did say it",
  { tag: "@look" },
  async ({ page, baseURL }) => {
    test.setTimeout(60_000);
    await page.goto("/");
    await page.getByRole("button", { name: /Heizung ist kalt/ }).click();
    await expect(page).toHaveURL(/\/talk\//);
    const id = new URL(page.url()).pathname.split("/").at(-1)!;
    const headers = { origin: baseURL! };
    for (const text of [
      "Guten Tag, ich rufe an, weil meine Heizung ist kaputt seit drei Tage.",
      "Das Problem ist in the Shadowland, glaube ich.",
      "Und dann noch eine Frage. Kann ich mit Barr sein?",
    ]) {
      const response = await page.request.post(`/api/talks/${id}/turn`, {
        headers: { ...headers, "content-type": "audio/wav" },
        data: await recordingOf(text),
      });
      expect(response.ok()).toBe(true);
    }
    expect((await page.request.post(`/api/talks/${id}/finish`, { headers })).ok()).toBe(true);
    await page.goto(`/app/talk/${id}`);
    const section = page.locator("section", { hasText: "We may have misheard this" });
    await expect(section.getByText("Kann ich mit Barr sein?")).toBeVisible();
    await expect(section.getByText("so they don't count as mistakes")).toBeVisible();
    await expect(page.getByText("Fix 2 things")).toBeVisible();
    await expect(page.getByText("We heard: weil meine Heizung ist kaputt")).toBeAttached();
    await screenshot(page, "review-misheard");

    await page.goto(`/app/talk/${id}/sheet`);
    await expect(page.getByText("weil meine Heizung seit drei Tagen kaputt ist")).toBeVisible();
    await expect(page.getByText(/Barr|Shadowland/)).toHaveCount(0);

    await page.goto(`/app/talk/${id}`);
    await section.getByRole("button", { name: "I did say that" }).click();
    await expect(page.getByText("Fix 3 things")).toBeVisible();
    await expect(section.getByText("Kann ich mit Barr sein?")).toBeHidden();
    await expect(section.getByText("Shadowland")).toBeVisible();
    await screenshot(page, "review-misheard-said");
  },
);
