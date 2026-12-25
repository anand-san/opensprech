/** What the tests of the learning plan share. */
import { expect, type Page, test } from "@playwright/test";

/** As people see it: one screen, or the whole page. */
export async function screenshot(page: Page, name: string, fullPage = true) {
  const tooWide = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(tooWide, `${name} is wider than the screen`).toBeLessThanOrEqual(0);
  await page.waitForTimeout(700);
  await page.screenshot({
    animations: "disabled",
    path: `test-results/e2e/screens/${test.info().project.name}/${name}.png`,
    fullPage,
  });
}

const originOf = (page: Page) => ({ origin: new URL(page.url()).origin });

/** Signs in without the form. */
export async function signIn(page: Page, email = `welcome-${crypto.randomUUID()}@example.com`) {
  if (page.url() === "about:blank") await page.goto("/privacy");
  const headers = originOf(page);
  await page.request.post("/api/auth/email-otp/send-verification-otp", {
    data: { email, type: "sign-in" },
    headers,
  });
  await expect(async () => {
    const response = await page.request.get(`/api/dev/sign-in-code?email=${email}`);
    const { code } = (await response.json()) as { code: string };
    const signedIn = await page.request.post("/api/auth/sign-in/email-otp", {
      data: { email, otp: code },
      headers,
    });
    expect(signedIn.ok()).toBe(true);
  }).toPass();
}

/** The API, as the page would use it. */
export async function call<T>(page: Page, method: string, path: string, data?: object): Promise<T> {
  const response = await page.request.fetch(`/api${path}`, {
    method,
    ...(data && { data }),
    headers: originOf(page),
  });
  expect(response.ok(), `${method} ${path}: ${response.status()}`).toBe(true);
  return (await response.json()) as T;
}

/** A conversation held by typing, up to its review. */
export async function talkToTheEnd(page: Page) {
  await page.getByRole("button", { name: "Type instead" }).click();
  const answer = page.getByLabel("Your answer in German");
  const send = page.getByRole("button", { name: "Send" });
  await expect(answer).toBeVisible({ timeout: 20_000 });
  for (const text of [
    "Guten Tag, ich rufe an, weil meine Heizung ist kaputt seit drei Tage.",
    "Ich habe nicht Zeit am Montag. Geht es heute?",
    "Ja, das passt. Vielen Dank! Tschüss!",
  ]) {
    await answer.fill(text);
    // The other person finishes speaking first
    await expect(send).toBeEnabled({ timeout: 20_000 });
    await send.click();
  }
  await expect(page).toHaveURL(/\/app\/talk\//, { timeout: 40_000 });
}
