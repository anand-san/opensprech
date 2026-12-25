/** The real conversation behind a rehearsal: its date, the days around it, and how it went. */
import { readFile } from "node:fs/promises";

import { type Page, expect, test } from "@playwright/test";

import type { Talk } from "@/shared/api.ts";

test.skip(Boolean(process.env.E2E_URL), "Uses the scripted AI and the local sign-in code.");

async function screenshot(page: Page, name: string) {
  const tooWide = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(tooWide, `${name} is wider than the screen`).toBeLessThanOrEqual(0);
  // A dialog or a menu belongs to the screen, not to the page behind it
  const open = (await page.getByRole("dialog").or(page.getByRole("menu")).count()) > 0;
  if (!open) await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
  await page.waitForTimeout(700);
  await page.screenshot({
    animations: "disabled",
    path: `test-results/e2e/screens/${test.info().project.name}/${name}.png`,
    fullPage: !open,
  });
}

/** The API, as this page's learner. */
async function call<T>(
  page: Page,
  method: "GET" | "POST" | "PATCH" | "PUT",
  path: string,
  data?: object,
) {
  const response = await page.request.fetch(`/api${path}`, { method, ...(data && { data }) });
  expect(response.ok(), `${method} ${path}: HTTP ${response.status()}`).toBe(true);
  return (await response.json().catch(() => undefined)) as T;
}

/** A learner who knows their way around. */
async function learner(page: Page) {
  const email = `e2e-${Date.now()}-${Math.floor(Math.random() * 1e6)}@example.com`;
  await call(page, "POST", "/auth/email-otp/send-verification-otp", { email, type: "sign-in" });
  let otp = "";
  await expect(async () => {
    otp = (await call<{ code: string }>(page, "GET", `/dev/sign-in-code?email=${email}`)).code;
  }).toPass();
  await call(page, "POST", "/auth/sign-in/email-otp", { email, otp });
  await call(page, "PATCH", "/profile", {
    level: "B1",
    onboarded: true,
    timezone: await page.evaluate(() => Intl.DateTimeFormat().resolvedOptions().timeZone),
  });
}

/** Says something in it and gets the review. */
async function finish(page: Page, id: string) {
  await page.request.post(`/api/talks/${id}/turn`, {
    data: { text: "Guten Tag, ich rufe an, weil meine Heizung ist kaputt seit drei Tage." },
  });
  return call<Talk>(page, "POST", `/talks/${id}/finish`, {});
}

const day = (offset: number) => {
  const date = new Date();
  date.setDate(date.getDate() + offset);
  return new Intl.DateTimeFormat("en-CA").format(date);
};

test("a rehearsal with a date", { tag: "@look" }, async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto("/check");
  await learner(page);
  await page.goto("/app/speak?rehearse=1");
  await page
    .getByLabel("What's coming up?")
    .fill("I have to call my insurance because of water damage in the kitchen.");
  await page.getByRole("tab", { name: "On the phone" }).click();
  await expect(page.getByLabel("Time")).toBeDisabled();
  // Today can be picked. Tapped again it's gone, and the time with it
  const pick = page.getByLabel("When is it?");
  const cell = page.locator('[role="gridcell"][data-today="true"]');
  await pick.click();
  await cell.click();
  await page.getByLabel("Time").fill("23:45");
  await pick.click();
  await cell.click();
  await expect(page.getByLabel("Time")).toBeDisabled();
  await expect(page.getByLabel("Time")).toHaveValue("");
  await pick.click();
  const tomorrow = new Date(`${day(1)}T12:00:00`);
  if (tomorrow.getDate() === 1) {
    await page.getByRole("button", { name: /next month/i }).click();
  }
  await screenshot(page, "rehearse-calendar");
  const name = tomorrow.toLocaleDateString("en-US", { month: "long", day: "numeric" });
  await page.getByRole("gridcell", { name: new RegExp(`${name}(st|nd|rd|th),`) }).click();
  await page.getByLabel("Time").fill("10:30");
  await screenshot(page, "rehearse-date");
  await page.getByRole("button", { name: "Set the scene" }).click();
  await expect(page).toHaveURL(/\/talk\//);
  const id = page.url().split("/").at(-1)!;

  // Not rehearsed yet
  await page.goto("/app");
  const lead = page.getByRole("region", { name: "Your appointment" });
  await expect(lead.getByRole("heading", { name: "Tomorrow, 10:30" })).toBeVisible();
  await expect(lead.getByText("You haven't rehearsed it yet")).toBeVisible();
  await expect(lead.getByRole("link", { name: "Rehearse it" })).toHaveAttribute(
    "href",
    `/talk/${id}`,
  );
  await screenshot(page, "today-appointment-fresh");

  await finish(page, id);
  await page.reload();
  await expect(lead.getByText("Your sentences are ready.")).toBeVisible();
  await screenshot(page, "today-appointment");
  await lead.getByRole("link", { name: "Open your sheet" }).click();
  await expect(page.getByText("Tomorrow, 10:30")).toBeVisible();
  await screenshot(page, "sheet-date");

  await page.getByRole("link", { name: "Back to the review" }).click();
  const real = page.getByRole("region", { name: "The real one" });
  await expect(real.getByText("Tomorrow, 10:30")).toBeVisible();
  await screenshot(page, "review-date");

  // Into their own calendar, and from there to the sheet
  await real.getByRole("button", { name: "Add to my calendar" }).click();
  await expect(page.getByRole("menuitem", { name: "Google Calendar" })).toHaveAttribute(
    "href",
    /^https:\/\/calendar\.google\.com\/calendar\/render\?action=TEMPLATE&text=Anruf/,
  );
  await screenshot(page, "add-to-calendar");
  const download = page.waitForEvent("download");
  await page.getByRole("menuitem", { name: "Apple or Outlook" }).click();
  const file = await download;
  expect(file.suggestedFilename()).toBe("opensprech.ics");
  const event = (await readFile(await file.path(), "utf8")).replaceAll("\r\n ", "");
  expect(event).toContain("SUMMARY:Anruf bei der Versicherung\r\n");
  await page.goto(/^URL:(.*)\r$/m.exec(event)![1]!);
  await expect(page).toHaveURL(new RegExp(`/app/talk/${id}/sheet$`));
  await page.getByRole("link", { name: "Back to the review" }).click();

  // It moves, and Today follows
  await real.getByRole("button", { name: "Change" }).click();
  await page.getByLabel("Time").fill("14:00");
  await screenshot(page, "change-date");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(real.getByText("Tomorrow, 14:00")).toBeVisible();
  await page.goto("/app");
  await expect(lead.getByRole("heading", { name: "Tomorrow, 14:00" })).toBeVisible();

  await lead.getByRole("button", { name: "Rehearse it again" }).click();
  await expect(page).toHaveURL(/\/talk\//);
  expect(page.url()).not.toContain(id);
  await expect(page.getByText("Anruf bei der Versicherung").first()).toBeVisible();

  // Further away, it waits at the bottom
  await call(page, "PUT", "/appointments", { talkId: id, day: day(6), time: "09:05" });
  await page.goto("/app");
  await expect(lead).toHaveCount(0);
  await expect(page.getByText(/, 9:05, in 6 days/)).toBeVisible();
  await screenshot(page, "today-later");
  await page.getByRole("button", { name: /^Change the date/ }).click();
  await page.getByLabel("Time").fill("11:15");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText(/, 11:15, in 6 days/)).toBeVisible();

  await call(page, "PUT", "/appointments", { talkId: id, day: null });
  await page.reload();
  await expect(page.getByRole("region", { name: "Today's conversation" })).toBeVisible();
  await expect(page.getByText("Coming up")).toHaveCount(0);
});

test("how the real one went", async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto("/check");
  await learner(page);
  const { id } = await call<Talk>(page, "POST", "/talks", {
    kind: "rehearsal",
    situation: "I have to call my insurance because of water damage in the kitchen.",
    mode: "outgoing-call",
    pace: "patient",
    day: day(0),
  });
  await finish(page, id);

  // They know before the clock does that it's over
  await page.goto("/app");
  const lead = page.getByRole("region", { name: "Your appointment" });
  await expect(lead.getByRole("heading", { name: "Today", exact: true })).toBeVisible();
  await screenshot(page, "today-appointment-day");
  await lead.getByRole("button", { name: "It's behind me" }).click();
  const went = page.getByRole("region", { name: "How it went" });
  await expect(went.getByRole("heading", { name: "How did it go?" })).toBeVisible();
  await expect(lead).toHaveCount(0);

  // It wasn't, after all
  await went.getByRole("button", { name: "It hasn't happened yet" }).click();
  await page.getByLabel("Time").fill("23:59");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(lead.getByRole("heading", { name: "Today, 23:59" })).toBeVisible();
  await expect(went).toHaveCount(0);

  // The day after, it asks by itself. Yesterday is as far back as a date can go
  await call(page, "PUT", "/appointments", { talkId: id, day: day(-1), time: "10:30" });
  await page.reload();
  await expect(went.getByRole("heading", { name: "How did it go?" })).toBeVisible();
  await screenshot(page, "how-did-it-go");
  await went.getByRole("button", { name: "It hasn't happened yet" }).click();
  await expect(page.getByRole("dialog", { name: "When is it now?" })).toBeVisible();
  await screenshot(page, "not-yet");
  await page.keyboard.press("Escape");

  await went.getByRole("button", { name: "They switched to English" }).click();
  await expect(went.getByText("Können wir bitte Deutsch sprechen?")).toBeVisible();
  await went
    .getByLabel("What did they say that you didn't get?")
    .fill("Something about Selbstbeteiligung, and 300 euros");
  await screenshot(page, "what-did-they-say");
  let started = 0;
  page.on("request", (r) => {
    if (r.method() === "POST" && r.url().endsWith("/api/talks")) started += 1;
  });
  // Tapped twice, it's still one conversation
  await went.getByRole("button", { name: "Rehearse that" }).evaluate((button: HTMLElement) => {
    button.click();
    button.click();
  });
  await expect(page).toHaveURL(/\/talk\//);
  expect(started).toBe(1);
  expect(page.url()).not.toContain(id);

  // Not said a word yet, so it still waits
  await page.goto("/app");
  await expect(went.getByText("Something about Selbstbeteiligung, and 300 euros")).toBeVisible();
  await screenshot(page, "still-open");

  await page.goto(`/app/talk/${id}`);
  const real = page.getByRole("region", { name: "The real one" });
  await expect(real.getByText("They switched to English")).toBeVisible();
  await screenshot(page, "review-went");
  await real.getByRole("button", { name: "Change" }).click();
  await went.getByRole("button", { name: "In German", exact: true }).click();
  await went.getByRole("button", { name: "I got everything" }).click();
  await expect(real.getByText("In German", { exact: true })).toBeVisible();
  await expect(page.getByText("What you didn't get")).toHaveCount(0);

  await page.goto("/app/progress");
  await expect(page.getByText("real conversation after rehearsing, all in German")).toBeVisible();
  await screenshot(page, "progress-real");
});

test("what happened next goes into their calendar", async ({ page }) => {
  test.setTimeout(60_000);
  await page.goto("/check");
  await learner(page);
  const scene = { kind: "scene", sceneId: "neu-im-haus", pace: "patient" };
  const { id } = await call<Talk>(page, "POST", "/talks", scene);
  await finish(page, id);
  await page.goto(`/app/talk/${id}`);
  const next = page.getByRole("region", { name: "What happened next" });
  await next.getByRole("button", { name: "Later" }).click();
  const dialog = page.getByRole("dialog", { name: "When would you like to go on?" });
  await dialog.getByLabel("Time").fill("19:15");
  await screenshot(page, "go-on-later");
  await dialog.getByRole("button", { name: "Add to my calendar" }).click();
  const download = page.waitForEvent("download");
  await page.getByRole("menuitem", { name: "Apple or Outlook" }).click();
  const event = await readFile(await (await download).path(), "utf8");
  expect(event.replaceAll("\r\n ", "")).toContain(`/app/talk/${id}\r\n`);
  expect(event).toMatch(new RegExp(`DTSTART:${day(1).replaceAll("-", "")}T\\d\\d1500Z`));
});
