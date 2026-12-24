import {
  ARTICLE_LINKS,
  articlePath,
  ARTICLES_PATH,
} from "../../src/shared/content/article-links.ts";
import { GUIDE_LINKS, guidePath } from "../../src/shared/content/guide-links.ts";

/** What search engines get to see. Everything else needs an account or belongs to one person. */
const PAGES = [
  "/",
  "/check",
  ...GUIDE_LINKS.map(({ slug }) => guidePath(slug)),
  ARTICLES_PATH,
  ...ARTICLE_LINKS.map(({ slug }) => articlePath(slug)),
  "/privacy",
];
const PRIVATE = ["/api/", "/app", "/talk/", "/cards", "/train/", "/sprint", "/welcome"];

export const robots = (origin) =>
  [
    "User-agent: *",
    ...PRIVATE.map((path) => `Disallow: ${path}`),
    "",
    `Sitemap: ${origin}/sitemap.xml`,
    "",
  ].join("\n");

export const sitemap = (origin) =>
  `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${PAGES.map((path) => `  <url><loc>${origin}${path}</loc></url>`).join("\n")}
</urlset>
`;
