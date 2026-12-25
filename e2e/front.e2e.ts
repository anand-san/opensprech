/** The front page: what a stranger sees first, and the ways in. */
import { expect, type Page, test } from "@playwright/test";

test.skip(Boolean(process.env.E2E_URL), "Makes guest accounts, which only the local server has.");

const PHONE = { width: 390, height: 844 };

async function shot(page: Page, name: string, fullPage = false) {
  await page.waitForTimeout(500);
  await page.screenshot({
    path: `test-results/e2e/screens/${test.info().project.name}/${name}.png`,
    fullPage,
  });
}

const whoIsHere = async (page: Page) =>
  ((await (await page.request.get("/api/me")).json()) as { user: { isAnonymous?: boolean } | null })
    .user;

test(
  "the first screen says what it is, what it costs and shows a correction",
  { tag: "@look" },
  async ({ page }) => {
    if (test.info().project.name === "phone") await page.setViewportSize(PHONE);
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toBeInViewport({ ratio: 1 });
    await expect(page.getByText("Practise speaking German")).toBeInViewport({ ratio: 1 });
    // It's there again at the end of the page
    const free = page.getByText("Try one for free, no account. Speak or type.").first();
    await expect(free).toBeInViewport({ ratio: 1 });
    const doors = page.getByRole("group", { name: "What do you have to say in German this week?" });
    await expect(doors.getByRole("button")).toHaveText([
      "The heating is broken",
      "I need a doctor",
      "I have to register",
      "I have a first date",
      "I have a speaking exam",
      "Something else",
    ]);
    for (const door of await doors.getByRole("button").all()) {
      await expect(door).toBeInViewport({ ratio: 1 });
    }
    const demo = page.getByRole("figure");
    // Its sentence is in the upper half. Where the system font is wide, as on
    // GitHub's machines, the buttons take more rows and its lower edge slides out
    await expect(demo).toBeInViewport({ ratio: 0.6 });
    await shot(page, "front");

    // It stops when somebody asks it to
    await page.getByRole("button", { name: "Pause the example" }).click();
    await expect(page.getByRole("button", { name: "Play the example" })).toBeVisible();

    // No recording yet, so no button that leads nowhere
    await expect(page.getByRole("button", { name: /Hear 20 seconds/ })).toHaveCount(0);

    const prices = page.locator("#prices");
    await expect(prices.getByText("Opens soon")).toBeVisible();
    await expect(prices.getByText(/80 minutes|€9\.90|Yearly/)).toHaveCount(0);
  },
);

test("whoever reads to the end gets back to the start with one tap", async ({ page }) => {
  await page.goto("/");
  const mistake = page.getByRole("heading", { name: "What happens to a mistake" });
  await mistake.scrollIntoViewIfNeeded();
  await expect(
    page.getByText("Der Termin passt mir nicht, weil ich bis fünf arbeite."),
  ).toBeVisible();
  await page.getByRole("link", { name: "Say it here first" }).click();
  await expect(page.getByRole("button", { name: "I need a doctor" })).toBeInViewport();
});

test("without motion, both sentences are there", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  const demo = page.getByRole("figure");
  const seen = demo.locator("[lang=de] > .sr-only");
  await expect(seen).toHaveText([
    "Ich rufe an, weil meine Heizung ist kaputt.",
    "Ich rufe an, weil meine Heizung kaputt ist.",
  ]);
  await shot(page, "front-still");
  await demo.getByRole("button", { name: "Another example" }).click();
  await expect(seen.last()).toHaveText("Guten Morgen, ich brauche einen Termin.");
});

test("every door is one tap from its briefing", async ({ page }) => {
  for (const [door, title] of [
    ["The heating is broken", "Die Heizung ist kalt"],
    ["I need a doctor", "Ein Termin beim Hausarzt"],
    ["I have to register", "Anmeldung im Bürgeramt"],
    ["I have a speaking exam", "Abschiedsfest"],
  ] as const) {
    await page.goto("/");
    await page.getByRole("button", { name: door }).click();
    await expect(page).toHaveURL(/\/talk\//);
    await expect(page.getByRole("heading", { level: 1 })).toContainText(title);
  }
  await shot(page, "front-exam-briefing", true);
  await expect(page.getByRole("link", { name: "Another exam or task" })).toHaveAttribute(
    "href",
    "/app/exam",
  );
  expect(await whoIsHere(page)).toMatchObject({ isAnonymous: true });
});

test("somebody describes their own conversation without an account", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Something else" }).click();
  const dialog = page.getByRole("dialog", { name: "Rehearse a real conversation" });
  await expect(dialog.getByLabel("What's coming up?")).toHaveValue("");
  await expect(dialog.getByText("Try one for free, no account. Speak or type.")).toBeVisible();
  await shot(page, "front-rehearse");
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();

  await page.getByRole("button", { name: "I moved out six months ago" }).click();
  await expect(dialog.getByLabel("What's coming up?")).toHaveValue(
    "I moved out six months ago and still don't have my deposit back.",
  );
  // Reading and writing makes nobody a guest
  expect(await whoIsHere(page)).toBeNull();
  await dialog.getByRole("button", { name: "Set the scene" }).click();
  await expect(page).toHaveURL(/\/talk\//, { timeout: 20_000 });
  expect(await whoIsHere(page)).toMatchObject({ isAnonymous: true });
});

test("the doors know who's signed in", async ({ page }) => {
  const email = `front-${Date.now()}-${test.info().project.name}@example.com`;
  await page.request.post("/api/auth/email-otp/send-verification-otp", {
    data: { email, type: "sign-in" },
  });
  let code: string | undefined;
  await expect(async () => {
    const response = await page.request.get(
      `/api/dev/sign-in-code?email=${encodeURIComponent(email)}`,
    );
    expect(response.ok()).toBe(true);
    ({ code } = (await response.json()) as { code: string });
  }).toPass();
  await page.request.post("/api/auth/sign-in/email-otp", { data: { email, otp: code } });
  await page.request.patch("/api/profile", { data: { examId: "dtz", onboarded: true } });

  // Slower than the tap: nobody may lose their account to a guest's
  await page.route("**/api/auth/get-session", async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 1500));
    await route.continue();
  });
  await page.goto("/");
  await page.getByRole("button", { name: "I have a speaking exam" }).click();
  await expect(page).toHaveURL(/\/talk\//);
  // Their exam, not the usual one
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Zusammen Deutsch üben");
  expect(await whoIsHere(page)).toMatchObject({ email });
  await page.unrouteAll();

  await page.route("**/api/talks", (route) =>
    route.fulfill({
      status: 403,
      json: {
        error: { code: "plan_limit", message: "You've used your 7 conversations for this week." },
      },
    }),
  );
  await page.goto("/");
  await page.getByRole("button", { name: "I need a doctor" }).click();
  await expect(page.getByText("You've used your 7 conversations for this week.")).toBeVisible();
  await expect(page.getByRole("link", { name: "See what else you can do" })).toHaveAttribute(
    "href",
    "/app",
  );
});

test("a guest who's had their conversation gets a way on", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "The heating is broken" }).click();
  await expect(page).toHaveURL(/\/talk\//);
  const id = page.url().split("/").pop();
  await page.request.post(`/api/talks/${id}/turn`, { data: { text: "Meine Heizung ist kalt." } });

  await page.goto("/");
  await expect(page.getByText(/You've used your guest conversation/)).toBeInViewport();
  await expect(page.getByRole("link", { name: "Sign in for free" })).toBeInViewport();
  await expect(page.getByRole("button", { name: "The heating is broken" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Sign in and rehearse yours" })).toBeVisible();
  await shot(page, "front-limit");
  // The exam task is one of its own
  await page.getByRole("button", { name: "Try an exam task" }).first().click();
  await expect(page).toHaveURL(/\/talk\//);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Abschiedsfest");
});

test("prices are there once Plus can be bought", async ({ page }) => {
  await page.route("**/api/config", async (route) => {
    const response = await route.fetch();
    const config = (await response.json()) as object;
    await route.fulfill({ json: { ...config, payments: { enabled: true, plans: ["plus"] } } });
  });
  await page.goto("/#prices");
  const prices = page.locator("#prices");
  await expect(prices.getByText("€9.90")).toBeVisible();
  await expect(prices.getByText(/80 minutes/)).toBeVisible();
  await expect(prices.getByRole("link", { name: "Get Plus" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Can I cancel?" })).toBeVisible();
});

test("a guest gets into the app, however late the page hears of their account", async ({
  page,
}) => {
  test.skip(Boolean(process.env.E2E_URL), "Makes a guest account.");
  // The sign-in library tells the page after 10 ms. On a busy phone that's later than everything else
  await page.addInitScript(() => {
    const wait = window.setTimeout.bind(window);
    window.setTimeout = ((run: () => void, ms?: number, ...rest: unknown[]) =>
      wait(run, ms === 10 ? 1500 : ms, ...rest)) as typeof window.setTimeout;
  });
  await page.goto("/");
  await page.getByRole("button", { name: "Try an exam task" }).last().click();
  await expect(page).toHaveURL(/\/app\/exam$/);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await page.waitForTimeout(2000);
  await expect(page).toHaveURL(/\/app\/exam$/);
});
