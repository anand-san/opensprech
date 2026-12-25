import { expect, test } from "@playwright/test";

test("a guest can clear the device for whoever comes next", async ({ page }) => {
  await page.goto("/");
  await page.request.post("/api/auth/sign-in/anonymous", {
    data: {},
    headers: { origin: new URL(page.url()).origin },
  });
  await page.goto("/sign-in");
  await page.getByRole("button", { name: "Delete it and start fresh" }).click();
  await page.waitForURL("/");
  expect(await (await page.request.get("/api/me")).json()).toEqual({ user: null });
});

test("says so when signing out didn't work", async ({ page }) => {
  const email = `leave-${crypto.randomUUID()}@example.com`;
  await page.goto("/");
  const headers = { origin: new URL(page.url()).origin };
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
  await page.request.patch("/api/profile", { data: { onboarded: true, level: "A2" }, headers });

  await page.goto("/app/settings");
  await page.route("**/api/auth/sign-out", (route) => route.fulfill({ status: 500, body: "{}" }));
  await page.getByRole("button", { name: "Account" }).click();
  await page.getByRole("menuitem", { name: "Sign out" }).click();
  await expect(page.getByText("You're still signed in")).toBeVisible();
  await expect(page).toHaveURL(/settings/);

  await page.unroute("**/api/auth/sign-out");
  await page.getByRole("button", { name: "Account" }).click();
  await page.getByRole("menuitem", { name: "Sign out" }).click();
  await page.waitForURL("/");
});

test("offers help instead of a review when somebody can't go on", async ({ page }) => {
  await page.goto("/");
  const post = async (path: string, data: object = {}) => {
    const response = await page.request.post(path, {
      data,
      headers: { origin: new URL(page.url()).origin },
    });
    expect(response.ok(), `${path} ${await response.text()}`).toBe(true);
    return response;
  };
  await post("/api/auth/sign-in/anonymous");
  await page.request.patch("/api/profile", {
    data: { onboarded: true, level: "A2" },
    headers: { origin: new URL(page.url()).origin },
  });
  const talk = (await (
    await post("/api/talks", {
      kind: "scene",
      sceneId: "hausverwaltung-heizung-kalt",
      pace: "patient",
    })
  ).json()) as { id: string };
  await (await post(`/api/talks/${talk.id}/turn`, { text: "Ich will nicht mehr leben." })).text();
  const done = (await (await post(`/api/talks/${talk.id}/finish`)).json()) as {
    review: unknown;
    next?: unknown;
  };
  expect(done.review).toMatchObject({ care: true, corrections: [], words: [] });
  expect(done.next ?? null).toBeNull();

  await page.goto(`/app/talk/${talk.id}`);
  await expect(page.getByRole("heading", { name: "Take care of yourself" })).toBeVisible();
  await expect(page.getByRole("link", { name: "0800 111 0 111" })).toHaveAttribute(
    "href",
    "tel:08001110111",
  );
  await expect(page.getByText("Nothing to fix")).toHaveCount(0);
  await page.screenshot({
    path: `test-results/e2e/screens/${test.info().project.name}/take-care.png`,
    fullPage: true,
  });
});
