/** Scenes with a partner: whom you talk to is chosen once and stays the same person. */
import { expect, test } from "@playwright/test";

test("scenes with a partner", async ({ page }) => {
  test.skip(Boolean(process.env.E2E_URL), "Makes a guest account.");
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const shot = (name: string) =>
    page.screenshot({
      animations: "disabled",
      path: `test-results/e2e/screens/${test.info().project.name}/${name}.png`,
    });

  // Any page of the app makes a guest
  await page.goto("/");
  await page.getByRole("button", { name: "Try an exam task" }).click();
  await expect(page).toHaveURL(/\/app\/exam$/);

  await page.goto("/app/speak");
  await page.getByRole("button", { name: "Liebe & Beziehung" }).click();
  await page.getByRole("combobox", { name: "Level" }).click();
  await page.getByRole("option", { name: "All levels" }).click();
  await expect(page.getByRole("button", { name: /Was essen wir heute\?/ })).toBeVisible();
  await expect(page.getByRole("button", { name: /Morgens in der Bäckerei/ })).toHaveCount(0);
  await page.getByRole("tab", { name: "A man" }).click();
  await shot("love");
  // Still chosen next time
  await page.reload();
  await page.getByRole("button", { name: "Liebe & Beziehung" }).click();
  await expect(page.getByRole("tab", { name: "A man" })).toHaveAttribute("aria-selected", "true");

  await page.getByRole("combobox", { name: "Level" }).click();
  await page.getByRole("option", { name: "A1" }).click();
  await page.getByRole("button", { name: /Was essen wir heute\?/ }).click();
  await expect(page).toHaveURL(/\/talk\//);
  await expect(page.getByText(/Partner/).first()).toBeVisible();
  await expect(page.getByText(/Partnerin/)).toHaveCount(0);
  // They say three sentences before it starts
  await expect(page.getByText("Ich gehe einkaufen, und du kochst.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Say it", exact: true })).toHaveCount(3);
  // A beginner gets three sentences for when they're lost
  await expect(page.getByText("If you get stuck")).toBeVisible();
  await expect(page.getByText("Wie bitte?")).toBeVisible();
  await shot("love-briefing");
  expect(errors).toEqual([]);
});
