import { expect, it } from "vite-plus/test";

import { GUIDES } from "@/shared/content/guides.ts";

import index from "../../index.html?raw";
import { guideFiles } from "../../scripts/lib/guide-html.ts";

it("writes every guide as a page search engines can read", () => {
  const files = guideFiles(index, "https://example.com");
  expect(files.map((f) => f.fileName)).toEqual(GUIDES.map((g) => `say/${g.slug}.html`));
  const { source } = files[0]!;
  expect(source).toContain(
    "<title>Doctor's appointment in German: what to say on the phone</title>",
  );
  expect(source).toContain('<link rel="canonical" href="https://example.com/say/doctor" />');
  expect(source).toContain("Sind Sie gesetzlich oder privat versichert?");
  // Still the app
  expect(source).toContain('src="/src/client/main.tsx"');
  expect(source.match(/<title>/g)).toHaveLength(1);
});
