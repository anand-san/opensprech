import { expect, it } from "vite-plus/test";

import { renderPage } from "@/client/prerender.tsx";
import { GUIDE_LINKS, guidePath } from "@/shared/content/guide-links.ts";
import { FRONT_PAGE, SITUATIONS } from "@/shared/content/front.ts";

it("renders the front page without a browser", () => {
  const html = renderPage("/");
  // Not the whole page in the report when something is missing
  const text = html
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .replaceAll("&#x27;", "'");
  expect(text.includes(FRONT_PAGE.question)).toBe(true);
  expect(text.includes(SITUATIONS[1]!)).toBe(true);
  expect(GUIDE_LINKS.filter(({ slug }) => !html.includes(`href="${guidePath(slug)}"`))).toEqual([]);
});

it("renders the guides and the privacy page", () => {
  const guide = renderPage("/say/doctor");
  expect(guide.includes("Sind Sie gesetzlich oder privat versichert?")).toBe(true);
  expect(guide.includes("Five minutes, free, no account.")).toBe(true);
  expect(renderPage("/privacy").includes("Privacy</h1>")).toBe(true);
});
