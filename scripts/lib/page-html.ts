/**
 * The public pages as HTML files of their own, made from the built index.html:
 * search engines and link previews don't wait for the app. React replaces what
 * is in #root with the same page, once it's ready.
 *
 * index.html is also what Cloudflare serves for every address without a file,
 * the whole app included. There, theme.js and art.css hide the front page.
 */
import { withName } from "../../src/shared/app.ts";
import {
  ARTICLE_LINKS,
  articlePath,
  ARTICLES_PATH,
  ARTICLES_TITLE,
} from "../../src/shared/content/article-links.ts";
import { FAQ, FRONT_PAGE } from "../../src/shared/content/front.ts";
import { guidePath, guideTitle } from "../../src/shared/content/guide-links.ts";
import { GUIDES } from "../../src/shared/content/guides.ts";

const escape = (text: string) =>
  text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");

/** Swaps one part of index.html. A build where it isn't there any more should fail, not go out wrong. */
function swap(html: string, pattern: RegExp, replacement: string): string {
  if (!pattern.test(html)) throw new Error(`index.html has no ${pattern}`);
  return html.replace(pattern, () => replacement);
}

/** What the page is, for search engines. Data, not a script, so the CSP lets it through. */
const facts = (data: object) =>
  `<script type="application/ld+json">${JSON.stringify({ "@context": "https://schema.org", ...data }).replaceAll("<", "\\u003c")}</script>`;

const inHead = (html: string, lines: string[]) =>
  swap(html, /<\/title>/, ["</title>", ...lines].join("\n    "));

const inRoot = (html: string, body: string) =>
  swap(html, /<div id="root"><\/div>/, `<div id="root">${body}</div>`);

const address = (url: string) => [
  `<link rel="canonical" href="${url}" />`,
  `<meta property="og:url" content="${url}" />`,
];

interface PublicPage {
  path: string;
  title: string;
  description: string;
  /** What it is, for search engines, and since when it's been there. */
  article?: { type: string | string[]; published?: string };
}

const PAGES: PublicPage[] = [
  {
    path: "/check",
    title: "German level check, A1 to B2, in two minutes",
    description:
      "Twelve questions at most, and you know where your German stands, from A1 to B2, and what to practise first. Free, no account.",
  },
  {
    path: "/privacy",
    title: "Privacy",
    description:
      "What OpenSprech stores and what it doesn't: no recording of your voice is kept, and you can export or delete everything.",
  },
  ...GUIDES.map(({ slug, description }) => ({
    path: guidePath(slug),
    title: guideTitle(slug),
    description,
    article: { type: ["Article", "LearningResource"] },
  })),
  {
    path: ARTICLES_PATH,
    title: ARTICLES_TITLE,
    description:
      "How to practise speaking German: alone, with somebody else or with an AI, and what one practice call looks like from start to finish.",
  },
  ...ARTICLE_LINKS.map(({ slug, title, description, published }) => ({
    path: articlePath(slug),
    title,
    description,
    article: { type: "BlogPosting", published },
  })),
];

/** The pages whose text goes into the HTML. The level check has nothing to read before it runs. */
export const RENDERED = ["/", ...PAGES.map((p) => p.path).filter((path) => path !== "/check")];

/** `bodies`: the text of the pages in RENDERED, by path. */
export function pageFiles(index: string, origin: string, bodies: ReadonlyMap<string, string>) {
  const bodyOf = (path: string) => {
    const body = bodies.get(path);
    if (!body) throw new Error(`Nothing was rendered for ${path}`);
    return body;
  };
  const publisher = { "@type": "Organization", name: "OpenSprech", url: origin };
  const files = PAGES.map(({ path, title, description, article }) => {
    const url = `${origin}${path}`;
    let html = swap(index, /<title>[^<]*<\/title>/, `<title>${escape(withName(title))}</title>`);
    for (const [name, content] of [
      ['name="description"', description],
      ['property="og:title"', title],
      ['property="og:description"', description],
    ] as const) {
      html = swap(
        html,
        new RegExp(`<meta\\s+${name}\\s+content="[^"]*"\\s*/?>`),
        `<meta ${name} content="${escape(content)}" />`,
      );
    }
    html = inHead(html, [
      ...address(url),
      ...(article
        ? [
            facts({
              "@type": article.type,
              headline: title,
              description,
              url,
              image: `${origin}/og.png`,
              inLanguage: "en",
              about: { "@type": "Language", name: "German" },
              isAccessibleForFree: true,
              publisher,
              ...(article.published && { datePublished: article.published, author: publisher }),
            }),
          ]
        : []),
    ]);
    return {
      fileName: `${path.slice(1)}.html`,
      source: RENDERED.includes(path) ? inRoot(html, bodyOf(path)) : html,
    };
  });
  const front = inHead(index, [
    ...address(`${origin}/`),
    facts({
      "@type": "WebSite",
      name: "OpenSprech",
      url: `${origin}/`,
      description: `${FRONT_PAGE.what} ${FRONT_PAGE.how}`,
    }),
    // On the page the answers are folded up, and not in its HTML
    facts({
      "@type": "FAQPage",
      mainEntity: FAQ.map(({ q, a }) => ({
        "@type": "Question",
        name: q,
        acceptedAnswer: { "@type": "Answer", text: a },
      })),
    }),
  ]);
  return {
    index: inRoot(front, `<div data-front-page>${bodyOf("/")}</div>`),
    files,
  };
}
