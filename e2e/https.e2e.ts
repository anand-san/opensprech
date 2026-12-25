import { readFile } from "node:fs/promises";

import { expect, test } from "@playwright/test";

test("http leads to https, with the whole address", async ({ page }) => {
  const script = await readFile("public/theme.js", "utf8");
  await page.route("**://opensprech.test/**", (route) =>
    route.request().url().endsWith("/theme.js")
      ? route.fulfill({ contentType: "text/javascript", body: script })
      : route.fulfill({
          contentType: "text/html",
          body: '<script src="/theme.js"></script>Hallo',
        }),
  );
  await page.goto("http://opensprech.test/blog?from=x#top");
  await expect(page).toHaveURL("https://opensprech.test/blog?from=x#top");
});
