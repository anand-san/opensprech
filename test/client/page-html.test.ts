import { expect, it } from "vite-plus/test";

import { titleOf } from "@/client/lib/title.ts";
import { ARTICLE_LINKS } from "@/shared/content/article-links.ts";
import { FAQ } from "@/shared/content/front.ts";
import { GUIDES } from "@/shared/content/guides.ts";

import index from "../../index.html?raw";
import { pageFiles, RENDERED } from "../../scripts/lib/page-html.ts";

const bodies = new Map(RENDERED.map((path) => [path, `<h1>Text of ${path}</h1>`]));
const pages = pageFiles(index, "https://example.com", bodies);
const page = (name: string) => pages.files.find((f) => f.fileName === name)!.source;
const count = (html: string, pattern: RegExp) => html.match(pattern)?.length;

it("writes every public page as a file search engines can read", () => {
  expect(pages.files.map((f) => f.fileName)).toEqual([
    "check.html",
    "privacy.html",
    ...GUIDES.map((g) => `say/${g.slug}.html`),
    "blog.html",
    ...ARTICLE_LINKS.map((a) => `blog/${a.slug}.html`),
  ]);
  for (const { fileName, source } of pages.files) {
    const path = `/${fileName.replace(".html", "")}`;
    expect(source).toContain(`<link rel="canonical" href="https://example.com${path}" />`);
    expect(count(source, /<title>/g)).toBe(1);
    expect(count(source, /name="description"/g)).toBe(1);
    // Still the app, and only the page's own text
    expect(source).toContain('src="/src/client/main.tsx"');
    expect(source).not.toContain("data-front-page");
    if (path !== "/check") expect(source).toContain(`Text of ${path}<`);
    // The tab doesn't change its name once the app has loaded
    expect(source).toContain(`<title>${titleOf(path)}</title>`);
  }
  expect(page("say/doctor.html")).toContain('"@type":["Article","LearningResource"]');
  const article = page("blog/practise-speaking-german-alone.html");
  expect(article).toContain('"@type":"BlogPosting"');
  expect(article).toContain('"datePublished":"2026-12-25"');
  // Nobody's name: we write as OpenSprech
  expect(article).toContain('"author":{"@type":"Organization","name":"OpenSprech"');
});

it("puts the front page and its answers into index.html", () => {
  expect(pages.index).toContain("<div data-front-page><h1>Text of /</h1></div>");
  expect(pages.index).toContain('<link rel="canonical" href="https://example.com/" />');
  const data = [...pages.index.matchAll(/ld\+json">(.*?)<\/script>/g)].map(
    ([, json]) => JSON.parse(json!) as Record<string, unknown>,
  );
  expect(data.map((d) => d["@type"])).toEqual(["WebSite", "FAQPage"]);
  expect(data[1]!.mainEntity).toHaveLength(FAQ.length);
});
