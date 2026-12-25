/**
 * The main path through the app, with a screenshot of each screen. Extend it
 * as the product grows: one test per workflow that matters.
 */
import { type APIRequestContext, type Page, expect, test } from "@playwright/test";

import { HAS_OPERATOR } from "../src/shared/app.ts";

const deployed = Boolean(process.env.E2E_URL);
/** A session for a deployed environment: E2E_COOKIE="$(npm run -s sign-in -- <url>)". */
const cookie = process.env.E2E_COOKIE;

/** Saves a full-page screenshot to test-results/e2e/screens/<project>/<name>.png. */
async function screenshot(page: Page, name: string) {
  const tooWide = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(tooWide, `${name} is wider than the screen`).toBeLessThanOrEqual(0);
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
  // Entrances and corrections finish moving first
  await page.waitForTimeout(700);
  await page.screenshot({
    animations: "disabled",
    path: `test-results/e2e/screens/${test.info().project.name}/${name}.png`,
    fullPage: true,
  });
}

/** Collects uncaught exceptions and console errors, so a test can assert there were none. */
function watchErrors(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  return errors;
}

/** The code just sent to `email`, from the dev-only endpoint. */
async function signInCode(request: APIRequestContext, email: string) {
  for (let attempt = 0; attempt < 20; attempt++) {
    const response = await request.get(`/api/dev/sign-in-code?email=${encodeURIComponent(email)}`);
    if (response.ok()) return ((await response.json()) as { code: string }).code;
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error(`No sign-in code arrived for ${email}`);
}

/** Signs in through the form, as a person would. */
async function signIn(page: Page, request: APIRequestContext, email: string) {
  await page.getByLabel("Email").fill(email);
  const sent = page.waitForResponse("**/api/auth/email-otp/send-verification-otp");
  await page.getByRole("button", { name: "Email me a code" }).click();
  const response = await sent;
  expect(response.ok(), `Emailing the code failed (HTTP ${response.status()})`).toBe(true);
  await page.getByLabel("Code").fill(await signInCode(request, email));
  const verified = page.waitForResponse("**/api/auth/sign-in/email-otp");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  const result = await verified;
  expect(result.ok(), `Verifying the code failed (HTTP ${result.status()})`).toBe(true);
}

const newEmail = () =>
  `e2e-${Date.now()}-${Math.floor(Math.random() * 1e6)}-${test.info().project.name}@example.com`;

/** What's said is on the page a second time for screen readers. This is the one to see. */
const onScreen = (page: Page, text: RegExp) =>
  page.getByText(text).and(page.locator(":not(.sr-only)"));

/** Types through the scripted conversation until its review opens. */
async function talkToTheEnd(page: Page) {
  await page.getByRole("button", { name: "Type instead" }).click();
  const answer = page.getByLabel("Your answer in German");
  const send = page.getByRole("button", { name: "Send" });
  await expect(answer).toBeVisible({ timeout: 20_000 });
  await screenshot(page, "talk");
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
  await expect(page.getByText("weil meine Heizung kaputt ist").first()).toBeAttached();
}

test("public pages", async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(/Say it wrong here/);
  await expect(page.getByRole("button", { name: /See the scene/ })).toHaveCount(5);
  await screenshot(page, "landing");
  // What to say, one situation per page
  await page.getByRole("link", { name: "Calling the doctor" }).click();
  await expect(page).toHaveURL("/say/doctor");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    /^Doctor's appointment in German/,
  );
  await expect(page.getByText("Sind Sie gesetzlich oder privat versichert?")).toBeVisible();
  await screenshot(page, "guide");

  await page.goto("/check");
  // Two wrong at A2 and two at A1: that's the answer
  for (let question = 0; question < 4; question++) {
    await page.getByRole("button", { name: "I don't know" }).click();
    // The next question slides in; the last answer opens the result
    await page.waitForTimeout(350);
  }
  await expect(page.getByRole("heading", { name: /^A1/ })).toBeVisible();
  await screenshot(page, "check");
  if (!deployed) {
    await page.route("**/api/talks", (route) =>
      route.fulfill({
        status: 403,
        json: {
          error: {
            code: "guest_limit",
            message:
              "Many people are trying OpenSprech without an account today. Sign in for free and start right away.",
          },
        },
      }),
    );
    await page.getByRole("button", { name: "Now say something" }).click();
    await expect(page.getByRole("link", { name: "Sign in for free" })).toHaveAttribute(
      "href",
      "/sign-in",
    );
    await screenshot(page, "check-limit");
    // This test expects a 403 from the mocked limit.
    expect(errors.pop()).toContain("403");
    // The people are gone then, and the page is shorter
    await page.goto("/");
    await page
      .getByRole("button", { name: /See the scene/ })
      .last()
      .click();
    await expect(page.getByRole("link", { name: "Sign in for free" })).toBeInViewport();
    expect(errors.pop()).toContain("403");
    await page.goto("/say/heating");
    await page.getByRole("button", { name: "Practise this call" }).first().click();
    await expect(page.getByRole("link", { name: "Sign in for free" }).first()).toBeInViewport();
    expect(errors.pop()).toContain("403");
  }

  await page.goto("/privacy");
  await expect(page.getByRole("heading", { level: 1, name: "Privacy" })).toBeVisible();
  await expect(page.getByText(/IP address and browser/)).toBeVisible();
  // No imprint before there is something to put in it (src/shared/app.ts)
  await expect(page.getByRole("link", { name: "Imprint" })).toHaveCount(HAS_OPERATOR ? 1 : 0);
  await page.goto("/nowhere");
  await expect(page.getByRole("link", { name: "Go home" })).toBeVisible();
  expect(errors).toEqual([]);
});

test("a guest talks first and signs up later", async ({ page, request }) => {
  test.skip(deployed, "Uses the scripted AI, which only the local server has.");
  test.setTimeout(120_000);
  const errors = watchErrors(page);
  await page.goto("/");
  await page.getByRole("button", { name: /Heizung ist kalt/ }).click();
  await expect(page).toHaveURL(/\/talk\//);
  await expect(page.getByText(/Your German: B1 · Explanations in English/)).toBeVisible();
  await screenshot(page, "briefing");
  await page.getByRole("button", { name: "Change", exact: true }).click();
  await page.getByRole("combobox", { name: "Your German" }).click();
  await page.getByRole("option", { name: "A2" }).click();
  await page.getByRole("combobox", { name: "Explanations in" }).click();
  await page.getByRole("option", { name: "Français" }).click();
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText(/Your German: A2 · Explanations in French/)).toBeVisible();
  expect(await (await page.request.get("/api/profile")).json()).toMatchObject({
    level: "A2",
    language: "fr",
    levelKnown: true,
  });
  await talkToTheEnd(page);
  // The story goes on, with an account
  await expect(page.getByRole("link", { name: "Go on with a free account" })).toHaveAttribute(
    "href",
    "/sign-in",
  );
  await screenshot(page, "review");
  const review = page.url();
  await page.getByRole("button", { name: "Not really" }).click();
  await page.getByLabel("What was off?").fill("The second correction was too strict.");
  await screenshot(page, "review-feedback");
  await page.getByRole("button", { name: "Send", exact: true }).click();
  await expect(page.getByText("Thank you. That makes OpenSprech better.")).toBeVisible();

  await page.getByRole("link", { name: "Keep my progress" }).first().click();
  await expect(page.getByRole("heading", { name: "Keep what you've done" })).toBeVisible();
  await screenshot(page, "sign-in");
  await signIn(page, request, newEmail());
  await expect(page).toHaveURL(/\/app$/);
  await expect(page.getByRole("link", { name: /2 cards due/ })).toBeVisible();
  await expect(page.getByRole("region", { name: "What happened next" })).toBeVisible();
  await screenshot(page, "today-next");
  await page.getByRole("button", { name: /What do you have to say in German this week/ }).click();
  await expect(page.getByRole("dialog", { name: "Rehearse a real conversation" })).toBeVisible();
  await page.keyboard.press("Escape");

  const today = await (await page.request.get("/api/today")).json();
  today.allowance.talk.used = today.allowance.talk.limit;
  today.mistake = { id: "yesterday", wrong: "Ich habe nicht Zeit.", front: "Ich habe keine Zeit." };
  await page.route("**/api/today", (route) => route.fulfill({ json: today }));
  await page.reload();
  await expect(page.getByText("Your next free conversation: Monday")).toBeVisible();
  await expect(page.getByRole("button", { name: "Take the call" })).toHaveCount(0);
  await page.getByRole("button", { name: "Show me" }).click();
  await expect(page.getByRole("button", { name: "Listen: Ich habe keine Zeit." })).toBeVisible();
  await expect(page).toHaveURL(/\/app$/);
  await screenshot(page, "today-limit");
  await page.unroute("**/api/today");
  await page.reload();
  await page.getByRole("button", { name: "Take the call" }).click();
  await expect(page.getByText("Der Termin hat sich geändert")).toBeVisible();
  await screenshot(page, "briefing-next");

  // The conversation moved along
  await page.goto(review);
  await expect(page.getByText("weil meine Heizung kaputt ist").first()).toBeAttached();

  // Misheard: the correction goes, and comes back
  const fixes = page.getByRole("button", { name: "I didn't say that" });
  await expect(fixes).toHaveCount(3);
  await fixes.first().click();
  await expect(fixes).toHaveCount(2);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(fixes).toHaveCount(3);

  await page.getByRole("link", { name: "Take it with you" }).click();
  await expect(page.getByText("How you open")).toBeVisible();
  await expect(page.getByText(/^Vielen Dank für Ihre Hilfe/)).toBeVisible();
  await screenshot(page, "sheet");
  expect(errors).toEqual([]);
});

test("a guest starts an exam task without signing in", async ({ page }) => {
  test.skip(deployed, "Makes a guest account.");
  await page.goto("/");
  await page.route("**/api/exams", (route) =>
    route.fulfill({ status: 400, json: { error: { message: "History unavailable" } } }),
  );
  await page.getByRole("button", { name: "Try an exam task" }).click();
  await expect(page).toHaveURL(/\/app\/exam$/);
  await expect(page.getByText("History unavailable")).toBeVisible();
  await expect(page.getByText("Not known yet")).toHaveCount(0);
  // Loading ahead asks as well, and would bring the page back by itself
  await page.waitForLoadState("networkidle");
  await page.unroute("**/api/exams");
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByRole("combobox", { name: "Your exam" })).toBeVisible();
});

test("a guest can train straight from the level check", async ({ page }) => {
  test.skip(deployed, "Makes a guest account.");
  await page.goto("/check");
  for (let i = 0; i < 4; i++) {
    await page.getByRole("button", { name: "I don't know" }).click();
    await page.waitForTimeout(350);
  }
  await page
    .getByRole("button", { name: /^Train / })
    .first()
    .click();
  await expect(page).toHaveURL(/\/train\//);
  await expect(page.getByRole("progressbar")).toBeVisible();
  expect(await (await page.request.get("/api/profile")).json()).toMatchObject({
    level: "A1",
    levelKnown: true,
  });
});

test("a guest brings a letter", async ({ page }) => {
  test.skip(deployed, "Makes a guest account.");
  const errors = watchErrors(page);
  await page.goto("/");
  await page.getByRole("button", { name: "Try it with your letter" }).click();
  await expect(page).toHaveURL(/\/app\/letters$/);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await screenshot(page, "letters-guest");
  expect(errors).toEqual([]);
});

test("a guest can type without a microphone and delete their data", async ({ page }) => {
  test.skip(deployed, "Uses the local scripted call.");
  if (test.info().project.name === "phone") await page.setViewportSize({ width: 360, height: 800 });
  await page.addInitScript(() => {
    Object.defineProperty(window, "sessionStorage", {
      get() {
        throw new DOMException("Blocked", "SecurityError");
      },
    });
    speechSynthesis.getVoices = () => [{ lang: "de-DE" } as SpeechSynthesisVoice];
    AudioContext.prototype.createOscillator = () => {
      throw new Error("Unexpected dial tone");
    };
    navigator.mediaDevices.getUserMedia = async () => {
      throw new DOMException("Blocked", "NotAllowedError");
    };
  });
  await page.goto("/say/heating");
  await page.getByRole("button", { name: "Practise this call" }).first().click();
  await page.getByRole("button", { name: "Call", exact: true }).click();
  await expect(
    page.getByText("We couldn't use your microphone. You can type instead."),
  ).toBeVisible();
  const box = page.getByLabel("Your answer in German");
  await expect(box).toBeEnabled();
  await expect(page.getByRole("button", { name: "What does that mean?" })).toBeVisible();
  // Typing is silent until you want to hear them
  const replies = page.getByRole("button", { name: "Hear replies" });
  await replies.click();
  await expect(page.getByRole("button", { name: "Mute replies" })).toBeVisible();
  // Looking around was free. This is what counts
  await page.goto("/#talk");
  await expect(page.getByRole("button", { name: /Heizung ist kalt/ })).toBeVisible();
  await page.goBack();
  await page.getByRole("button", { name: /Type instead/ }).click();
  await expect(replies).toBeVisible();
  // Two words aren't enough for a review, and leaving says so
  await box.fill("Guten Tag.");
  await page.getByRole("button", { name: "Send", exact: true }).click();
  await expect(box).toBeEnabled({ timeout: 20_000 });
  await expect(onScreen(page, /Guten Tag\./)).toBeVisible();
  await page.getByRole("button", { name: "Hang up" }).click();
  await expect(page.getByText(/Say a little more to get a review/)).toBeVisible();
  await page.getByRole("button", { name: "Carry on" }).click();
  await box.fill("Guten Tag, meine Heizung ist kalt.");
  await page.getByRole("button", { name: "Send", exact: true }).click();
  await expect(onScreen(page, /das nehme ich auf/)).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole("button", { name: "Finish and review" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await screenshot(page, "typing");
  await page.route("**/api/talks/*/translate", (route) => route.abort(), { times: 1 });
  await page.getByRole("button", { name: "What does that mean?" }).click();
  await expect(page.getByText("We couldn't translate that line.")).toBeVisible();
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByText(/Since when has the heating been cold/)).toBeVisible();
  await page.goto("/#talk");
  const signIn = page.getByRole("link", { name: "Sign in for free" });
  await expect(signIn).toHaveAttribute("href", "/sign-in");
  await signIn.scrollIntoViewIfNeeded();
  await page.screenshot({
    path: `test-results/e2e/screens/${test.info().project.name}/guest-limit.png`,
  });
  await page.goto("/app/settings");
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  const removed = page.waitForResponse("**/api/auth/delete-anonymous-user");
  await page.getByRole("button", { name: "Delete everything" }).click();
  expect((await removed).ok()).toBe(true);
  await expect(page).toHaveURL("/");
});

test("a guest can start in turns when live minutes run out", async ({ page }) => {
  test.skip(deployed, "Uses a local guest.");
  await page.route(/\/api\/talks\/[^/]+$/, async (route) => {
    const response = await route.fetch();
    await route.fulfill({ response, json: { ...(await response.json()), live: 0 } });
  });
  await page.goto("/");
  await page.getByRole("button", { name: /Heizung ist kalt/ }).click();
  await expect(page.getByText(/take turns with your device's voice/)).toBeVisible();
  await screenshot(page, "briefing-turns");
  await page.evaluate(() => {
    navigator.mediaDevices.getUserMedia = async () => {
      throw new DOMException("Missing", "NotFoundError");
    };
  });
  await page.getByRole("button", { name: "Call", exact: true }).click();
  await expect(page.getByText(/No microphone found/)).toBeVisible();
  await expect(page.getByLabel("Your answer in German")).toBeVisible();
});

test("a live call", async ({ page }) => {
  test.skip(deployed, "Uses the scripted line. A real call costs money.");
  test.setTimeout(120_000);
  const errors = watchErrors(page);
  await page.goto("/");
  await page.getByRole("button", { name: /Heizung ist kalt/ }).click();
  await expect(page.getByText(/This is a live call/)).toBeVisible();
  await page.getByRole("button", { name: "Call", exact: true }).click();
  await expect(onScreen(page, /Was kann ich für Sie tun/)).toBeVisible({ timeout: 20_000 });
  const off = page.getByRole("button", { name: "Turn the microphone off" });
  await off.click();
  await expect(page.getByText("Your microphone is off. Tap to turn it on.")).toBeVisible();
  await page.getByRole("button", { name: "Turn the microphone on" }).click();
  await expect(off).toBeVisible();
  await expect(onScreen(page, /natürlich nicht schön/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Finish and review" })).toBeVisible();
  await screenshot(page, "live-call");
  // They say goodbye, and the review is about what was said on the call
  await expect(page).toHaveURL(/\/app\/talk\//, { timeout: 40_000 });
  await expect(page.getByText("weil meine Heizung kaputt ist").first()).toBeAttached();
  expect(errors).toEqual([]);
});

test("retry saves a live call before asking for the review", async ({ page }) => {
  test.skip(deployed, "Uses the local scripted call.");
  const saving = "**/api/talks/*/turns";
  await page.route(saving, (route) => route.abort());
  const reviewing = Promise.withResolvers<void>();
  await page.route(
    "**/api/talks/*/finish",
    async (route) => {
      await reviewing.promise;
      await route.abort();
    },
    { times: 1 },
  );
  await page.goto("/");
  await page.getByRole("button", { name: /Heizung ist kalt/ }).click();
  await page.getByRole("button", { name: "Call", exact: true }).click();
  await page.getByRole("button", { name: "Finish and review" }).click({ timeout: 20_000 });
  await expect(page.getByText(/Some of your answers aren't saved yet/)).toBeVisible({
    timeout: 10_000,
  });
  await page.unroute(saving);
  const retry = page.getByRole("button", { name: "Try again" });
  await retry.click();
  await expect(page.getByText("Saved. Now we're checking your German.")).toBeVisible();
  reviewing.resolve();
  await expect(
    page.getByText("Your conversation is saved. Only the review didn't work."),
  ).toBeVisible();
  await retry.click();
  await expect(page).toHaveURL(/\/app\/talk\//);
});

test("leaving while it connects leaves no microphone open", async ({ page }) => {
  test.skip(deployed, "Uses the scripted line.");
  await page.addInitScript(() => {
    const devices = navigator.mediaDevices;
    const open = devices.getUserMedia.bind(devices);
    const tracks: MediaStreamTrack[] = [];
    Object.assign(window, { tracks });
    devices.getUserMedia = async (constraints) => {
      const stream = await open(constraints);
      tracks.push(...stream.getTracks());
      return stream;
    };
  });
  const live = () =>
    page.evaluate(() =>
      (window as unknown as { tracks: MediaStreamTrack[] }).tracks.map((t) => t.readyState),
    );
  const calls: string[] = [];
  page.on("request", (request) => {
    if (request.url().endsWith("/live")) calls.push(request.url());
  });
  await page.goto("/");
  await page.getByRole("button", { name: /Heizung ist kalt/ }).click();
  const call = page.getByRole("button", { name: "Call", exact: true });

  // During the dial tone
  await call.click();
  await page.getByRole("link", { name: "Not now" }).click();
  await expect(page).toHaveURL(/\/app\/speak$/);
  await page.waitForTimeout(2500);
  expect(calls).toEqual([]);
  expect(await live()).toEqual(["ended"]);

  // And while the call is being made
  await page.route("**/api/talks/*/live", async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 1500));
    await route.continue();
  });
  await page.goBack();
  await call.click();
  await page.waitForRequest("**/api/talks/*/live");
  const answered = page.waitForResponse("**/api/talks/*/live");
  await page.getByRole("link", { name: "Not now" }).click();
  await answered;
  await page.waitForTimeout(500);
  expect(await live()).toEqual(["ended", "ended"]);
  await expect(page.getByText(/device's voice instead/)).toBeHidden();
});

test("a learner's first day", async ({ page, request }) => {
  test.skip(deployed, "Uses the scripted AI and the local sign-in code.");
  test.setTimeout(120_000);
  const errors = watchErrors(page);
  await page.goto("/sign-in");
  await signIn(page, request, newEmail());

  await expect(page).toHaveURL(/\/welcome$/);
  await page.getByRole("button", { name: /An exam/ }).click();
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("button", { name: "Skip the questions" }).click();
  await page.getByRole("button", { name: /I answer in German/ }).click();
  await page.getByRole("link", { name: "Look around first" }).click();
  // They're here for an exam, so its next part leads
  await expect(page.getByRole("link", { name: "Practise this part" })).toBeVisible();
  await screenshot(page, "today");

  // Whoever skips the questions gets the level of their exam
  await page.goto("/app/speak");
  await expect(page.getByText("Die Heizung ist kalt")).toBeVisible();
  await screenshot(page, "speak");

  await page.goto("/app/train");
  await expect(page.getByRole("link", { name: /weil, dass, wenn/ }).first()).toBeVisible();
  await screenshot(page, "train");
  await page.goto("/train/verb-last");
  await expect(page.getByRole("progressbar")).toBeVisible();
  await screenshot(page, "drill");

  await page.goto("/app/words");
  await page.getByRole("tab", { name: "Starter sets" }).click();
  await page
    .getByRole("button", { name: /^Add 12 cards$/ })
    .first()
    .click();
  await expect(page.getByText("12 cards added")).toBeVisible();
  await page.getByRole("button", { name: "Import" }).click();
  await page
    .getByLabel("Your list")
    .fill("der Mietvertrag; rental contract\nBescheid geben; let know");
  await page.getByRole("button", { name: "Add 2 cards" }).click();
  await page.getByRole("tab", { name: "My cards" }).click();
  await expect(page.getByText("Bescheid geben")).toBeVisible();
  await screenshot(page, "words");

  await page.getByRole("button", { name: "Start one" }).click();
  await expect(page.getByText("Try to say these")).toBeVisible();
  await screenshot(page, "words-talk");

  await page.goto("/cards");
  await page.getByRole("button", { name: /Turn it over/ }).click();
  await screenshot(page, "cards");
  const graded = page.waitForResponse(/\/api\/cards\/.+\/review/);
  await page.getByRole("button", { name: /^Good/ }).click();
  expect((await graded).ok()).toBe(true);

  await page.goto("/app/exam");
  await screenshot(page, "exam");
  await page.getByRole("link", { name: /Aufgabe 1/ }).click();
  await page.getByRole("button", { name: "Write this" }).first().click();
  await page
    .getByLabel("Your text")
    .fill(
      "Lieber Samir, seit Montag arbeite ich in einer Bäckerei. Das frühe Aufstehen fällt mir schwer.",
    );
  await page.getByRole("button", { name: "Hand it in" }).click();
  await expect(page).toHaveURL(/\/app\/exam\/try\//);
  await expect(page.getByText("What you wrote")).toBeVisible();
  await screenshot(page, "exam-result");

  await page.goto("/app/exam");
  await page.getByRole("combobox", { name: "Your exam" }).click();
  await page.getByRole("option", { name: /DTZ/ }).click();
  await expect(page.getByText(/Deutsch-Test für Zuwanderer/)).toBeVisible();
  await screenshot(page, "dtz");
  await page.getByRole("link", { name: /Teil 2: Über Erfahrungen/ }).click();
  await expect(page.getByText(/^Auf dem Bild/).first()).toBeVisible();
  await screenshot(page, "dtz-pictures");
  await page.getByRole("button", { name: "Take this task" }).first().click();
  await page.getByRole("button", { name: "Type instead" }).click();
  await expect(page.getByLabel("Your answer in German")).toBeEnabled();
  await expect(page.getByRole("button", { name: /Give me an idea|Need an idea/ })).toHaveCount(0);
  await page.goBack();
  await page.getByRole("link", { name: /DTZ/ }).click();
  await page.getByRole("link", { name: /Brief oder E-Mail/ }).click();
  await page.getByRole("button", { name: "Write this" }).first().click();
  await page
    .getByLabel("Your text")
    .fill(
      "Sehr geehrte Frau Yilmaz, nächste Woche arbeite ich länger. Meine Schwester Lara holt meinen Sohn am Montag und Dienstag um 15 Uhr ab. Braucht sie eine Vollmacht?",
    );
  await page.getByRole("button", { name: "Hand it in" }).click();
  await expect(page.getByText(/Deutsch-Test für Zuwanderer/)).toBeVisible();
  await expect(page.getByText(/would pass|wouldn't pass/)).toHaveCount(0);
  await screenshot(page, "dtz-result");

  await page.goto("/app/letters");
  await page.getByRole("button", { name: "Paste the text" }).click();
  await page
    .getByLabel("The letter, as text")
    .fill(
      "Sehr geehrte Damen und Herren, bitte überweisen Sie den offenen Betrag bis zum 15.01.2027.",
    );
  await page.getByRole("button", { name: "Explain it" }).click();
  await expect(page.getByRole("button", { name: "Mark as done" })).toBeVisible();
  await expect(page.getByText("By 8 January 2027", { exact: true })).toBeVisible();
  await screenshot(page, "letter");

  await page.goto("/app/progress");
  await expect(page.getByRole("heading", { level: 1, name: "Progress" })).toBeVisible();
  await screenshot(page, "progress");
  await page.goto("/app/billing");
  await expect(page.getByRole("heading", { name: "Free or Plus" })).toBeVisible();
  await screenshot(page, "billing");
  if (!deployed) {
    // Back from paying, a moment before the subscription is there
    let asked = 0;
    await page.route("**/api/billing/refresh", (route) =>
      route.fulfill({
        json: {
          plan: asked++ ? "plus" : "free",
          status: asked > 1 ? "active" : null,
          currentPeriodEnd: null,
          cancelAtPeriodEnd: false,
        },
      }),
    );
    await page.goto("/app/billing?checkout_id=test");
    await expect(page.getByText("You're on Plus. Thank you!")).toBeVisible();
    await expect(page).toHaveURL("/app/billing");
    expect(asked).toBe(2);
    await page.unroute("**/api/billing/refresh");
  }

  // Everything goes with the account
  await page.goto("/app/settings");
  await screenshot(page, "settings");
  await page.getByRole("button", { name: "Write", exact: true }).click();
  await page.getByLabel("What's wrong, what's missing, what helped?").fill("More scenes at work.");
  await page.getByRole("button", { name: "Send", exact: true }).click();
  await expect(page.getByText("Thank you. That makes OpenSprech better.")).toBeVisible();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await page.getByRole("button", { name: "Delete everything" }).click();
  await expect(page.getByText("Your account and everything in it is gone")).toBeVisible();
  await expect(page).toHaveURL(/\/$/);
  expect(errors).toEqual([]);
});

/**
 * Deployed, with a session from `npm run sign-in`: every screen opens. It
 * starts nothing, so it uses up neither the AI allowance nor the plan's limits.
 */
test("signed-in screens open", async ({ page, baseURL }) => {
  test.skip(!cookie, 'Needs a session: E2E_COOKIE="$(npm run -s sign-in -- <url>)".');
  const errors = watchErrors(page);
  await page.context().addCookies(
    cookie!.split("; ").map((pair) => {
      const at = pair.indexOf("=");
      return { name: pair.slice(0, at), value: pair.slice(at + 1), url: baseURL! };
    }),
  );
  const saved = await page.request.patch("/api/profile", {
    data: { level: "A2", onboarded: true },
    headers: { origin: new URL(baseURL!).origin },
  });
  expect(saved.ok(), "E2E_COOKIE is not a valid session; run npm run sign-in again").toBe(true);
  for (const path of [
    "",
    "/speak",
    "/train",
    "/words",
    "/exam",
    "/letters",
    "/progress",
    "/settings",
  ]) {
    await page.goto(`/app${path}`);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await screenshot(page, `app${path.replace("/", "-")}`);
  }
  expect(errors).toEqual([]);
});
