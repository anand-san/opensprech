#!/usr/bin/env node
/**
 * Takes the pictures for the article about one phone call
 * (src/client/articles/HeatingCall.tsx) from the app itself, light and dark,
 * with its scripted line and review, so it costs nothing. Take them again when
 * those screens change, and look at them before you commit:
 *
 *   PW_TEST=1 npx vp dev
 *   npm run article-pictures
 */
import { writeFile } from "node:fs/promises";

import { chromium, devices } from "@playwright/test";

import { devPort } from "./lib/dev-port.ts";
import { root } from "./lib/project.mjs";

const url = `http://localhost:${devPort()}`;

const browser = await chromium.launch({
  args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"],
});

/** WebP is a third of the size of PNG. Chromium can write it, so nothing needs installing. */
async function webp(png) {
  const page = await browser.newPage();
  const data = await page.evaluate(async (base64) => {
    const picture = new Image();
    picture.src = `data:image/png;base64,${base64}`;
    await picture.decode();
    const canvas = document.createElement("canvas");
    canvas.width = picture.width;
    canvas.height = picture.height;
    canvas.getContext("2d").drawImage(picture, 0, 0);
    return canvas.toDataURL("image/webp", 0.86).split(",")[1];
  }, png.toString("base64"));
  await page.close();
  return Buffer.from(data, "base64");
}

async function take(colorScheme) {
  const context = await browser.newContext({
    ...devices["Pixel 7"],
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    baseURL: url,
    colorScheme,
    locale: "en-GB",
  });
  const page = await context.newPage();
  const shoot = async (name, wait = 900) => {
    await page.waitForTimeout(wait);
    const png = await page.screenshot({ animations: "disabled" });
    await writeFile(`${root}/public/blog/${name}-${colorScheme}.webp`, await webp(png));
  };

  await page.goto("/");
  await page.getByRole("button", { name: /Heizung ist kalt/ }).click();
  const call = page.getByRole("button", { name: "Call", exact: true });
  await call.waitFor();
  await shoot("briefing");

  await call.click();
  await page.getByRole("button", { name: "Finish and review" }).waitFor({ timeout: 20_000 });
  await page
    .getByText(/Passt es morgen zwischen acht und zwölf/)
    .and(page.locator(":not(.sr-only)"))
    .waitFor({ timeout: 20_000 });
  // Before the learner answers
  await shoot("call", 350);
  await page.waitForURL(/\/app\/talk\//, { timeout: 40_000 });

  // The day after, with an account
  const email = `pictures-${Date.now()}@example.com`;
  await page.goto("/sign-in");
  await page.getByLabel("Email").fill(email);
  await page.getByRole("button", { name: "Email me a code" }).click();
  const code = page.getByLabel("Code");
  await code.waitFor();
  const sent = await page.request.get(`/api/dev/sign-in-code?email=${encodeURIComponent(email)}`);
  await code.fill((await sent.json()).code);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.waitForURL(/\/app$/);
  await page.goto("/cards");
  await page.getByText("You said this. How is it right?").waitFor();
  await shoot("card");
  await page.goto("/app");
  await page.getByRole("button", { name: "Take the call" }).click();
  await page.getByText("Der Termin hat sich geändert").waitFor();
  await shoot("next-call");
  await context.close();
}

try {
  await take("light");
  await take("dark");
} finally {
  await browser.close();
}
console.log("Took the pictures in public/blog/");
