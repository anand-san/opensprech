/** What makes it work like an app on a phone: the screen stays on in a call, and it can go on the home screen. */
import { expect, type Page, test } from "@playwright/test";

import { call, screenshot, signIn, talkToTheEnd } from "./learner.ts";

test.skip(Boolean(process.env.E2E_URL), "Uses the scripted AI, which only the local server has.");

/** Counts what holds the screen, and when it was asked for. */
async function watchScreen(page: Page) {
  await page.addInitScript(() => {
    const screen = { held: 0, askedBeforeMic: false, mic: false };
    Object.assign(window, { screenLock: screen });
    const devices = navigator.mediaDevices;
    const open = devices.getUserMedia.bind(devices);
    devices.getUserMedia = async (constraints) => {
      // As long as somebody takes to read the browser's question
      await new Promise((resolve) => setTimeout(resolve, 1000));
      screen.mic = true;
      return open(constraints);
    };
    Object.defineProperty(navigator, "wakeLock", {
      value: {
        request: async () => {
          if (!screen.mic) screen.askedBeforeMic = true;
          screen.held++;
          const lock = {
            released: false,
            release: async () => {
              if (!lock.released) screen.held--;
              lock.released = true;
            },
          };
          return lock;
        },
      },
    });
  });
  return () =>
    page.evaluate(
      () =>
        (window as unknown as { screenLock: { held: number; askedBeforeMic: boolean } }).screenLock,
    );
}

test("the screen stays on during a call, and only then", async ({ page }) => {
  test.setTimeout(90_000);
  const screen = await watchScreen(page);
  await page.goto("/");
  await page.getByRole("button", { name: /Heizung ist kalt/ }).click();
  const dial = page.getByRole("button", { name: "Call", exact: true });
  await expect(dial).toBeVisible();
  expect((await screen()).held).toBe(0);
  await dial.click();
  // Right after the tap, not once the call is there
  await expect.poll(async () => (await screen()).held).toBe(1);
  expect((await screen()).askedBeforeMic).toBe(true);
  await expect(page.getByRole("button", { name: "Finish and review" })).toBeVisible({
    timeout: 20_000,
  });
  expect((await screen()).held).toBe(1);
  // Whoever types touches the screen anyway
  await page.getByRole("button", { name: "Type instead" }).click();
  await expect.poll(async () => (await screen()).held).toBe(0);
  await page.getByRole("button", { name: "Finish and review" }).click();
  await expect(page).toHaveURL(/\/app\/talk\//, { timeout: 40_000 });
  expect((await screen()).held).toBe(0);
});

/** A learner with an account, at the review of their first conversation. */
async function reviewed(page: Page) {
  await signIn(page);
  await call(page, "PATCH", "/profile", { onboarded: true, level: "A2" });
  const { id } = await call<{ id: string }>(page, "POST", "/talks", {
    kind: "scene",
    sceneId: "hausverwaltung-heizung-kalt",
    pace: "patient",
  });
  await page.goto(`/talk/${id}`);
  await talkToTheEnd(page);
}

const suggestion = (page: Page) => page.getByRole("region", { name: "Home screen" });

test.describe("on an iPhone", () => {
  test.use({
    userAgent:
      "Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.1 Mobile/15E148 Safari/604.1",
  });

  test("the review says how to put it on the home screen, once", async ({ page }) => {
    test.setTimeout(90_000);
    await reviewed(page);
    await expect(suggestion(page)).toContainText("Add to Home Screen");
    await expect(suggestion(page)).toContainText("you sign in once more");
    await suggestion(page).scrollIntoViewIfNeeded();
    await screenshot(page, "home-screen-iphone", false);
    await page.emulateMedia({ colorScheme: "dark" });
    await screenshot(page, "home-screen-iphone-dark", false);
    await suggestion(page).getByRole("button", { name: "Got it" }).click();
    await expect(suggestion(page)).toHaveCount(0);
    await page.reload();
    await expect(page.getByRole("heading", { name: "Next time" })).toBeVisible();
    await expect(suggestion(page)).toHaveCount(0);
  });

  test("guests aren't asked, because they'd lose what they did", async ({ page }) => {
    test.setTimeout(90_000);
    await page.goto("/");
    await page.getByRole("button", { name: /Heizung ist kalt/ }).click();
    await talkToTheEnd(page);
    await expect(page.getByRole("link", { name: "Go on with a free account" })).toBeVisible();
    await expect(suggestion(page)).toHaveCount(0);
  });
});

test("on Android the browser's own dialog opens", async ({ page }) => {
  test.setTimeout(90_000);
  await reviewed(page);
  // Chrome only offers it where it can be installed
  await expect(page.getByText("Did this review help you?")).toBeVisible();
  await page.evaluate(() => {
    window.dispatchEvent(
      Object.assign(new Event("beforeinstallprompt", { cancelable: true }), {
        prompt: async () => {
          document.title = "asked";
          return { outcome: "accepted" };
        },
      }),
    );
  });
  await suggestion(page).scrollIntoViewIfNeeded();
  await screenshot(page, "home-screen-android", false);
  await suggestion(page).getByRole("button", { name: "Add it" }).click();
  await expect(page).toHaveTitle("asked");
  await expect(suggestion(page)).toHaveCount(0);
});
