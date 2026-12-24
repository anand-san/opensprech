/**
 * Each guide as an HTML file of its own, made from the built index.html: search
 * engines and link previews don't wait for the app. React replaces the text in
 * #root with the real page.
 */
import { withName } from "../../src/shared/app.ts";
import { guidePath, guideTitle } from "../../src/shared/content/guide-links.ts";
import { type Guide, GUIDES } from "../../src/shared/content/guides.ts";

const escape = (text: string) =>
  text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");

const body = (guide: Guide) =>
  [
    '<main class="mx-auto flex max-w-2xl flex-col gap-4 px-4 py-12">',
    `<h1 class="text-title-1">${escape(guideTitle(guide.slug))}</h1>`,
    `<p>${escape(guide.intro)}</p>`,
    ...guide.parts.flatMap((part) => [
      `<h2 class="text-title-2">${escape(part.title)}</h2>`,
      ...(part.text ? [`<p>${escape(part.text)}</p>`] : []),
      "<ul>",
      ...part.lines.map((entry) => {
        const line = "hear" in entry ? entry.hear : entry.say;
        const note = line.note ? ` ${escape(line.note)}` : "";
        return `<li><strong lang="${line.english ? "en" : "de"}">${escape(line.de)}</strong> ${escape(line.en)}${note}</li>`;
      }),
      "</ul>",
    ]),
    ...(guide.message
      ? [
          `<h2 class="text-title-2">${escape(guide.message.title)}</h2>`,
          `<p>${escape(guide.message.text)}</p>`,
          `<p lang="de">${escape(guide.message.de).replaceAll("\n", "<br />")}</p>`,
          `<p>${escape(guide.message.en)}</p>`,
        ]
      : []),
    ...(guide.slips
      ? [
          '<h2 class="text-title-2">Easy to get wrong</h2>',
          ...guide.slips.map(
            ({ wrong, right, why }) =>
              `<p><s lang="de">${escape(wrong)}</s> <strong lang="de">${escape(right)}</strong> ${escape(why)}</p>`,
          ),
        ]
      : []),
    '<h2 class="text-title-2">Good to know</h2>',
    ...guide.goodToKnow.map((text) => `<p>${escape(text)}</p>`),
    "</main>",
  ].join("\n");

/** Swaps one part of index.html. A build where it isn't there any more should fail, not go out wrong. */
function swap(html: string, pattern: RegExp, replacement: string): string {
  if (!pattern.test(html)) throw new Error(`index.html has no ${pattern}`);
  return html.replace(pattern, () => replacement);
}

export function guideFiles(index: string, origin: string): { fileName: string; source: string }[] {
  return GUIDES.map((guide) => {
    const path = guidePath(guide.slug);
    const title = guideTitle(guide.slug);
    const description = escape(guide.description);
    let html = swap(index, /<title>[^<]*<\/title>/, `<title>${escape(withName(title))}</title>`);
    html = swap(
      html,
      /<meta\s+name="description"\s+content="[^"]*"\s*\/?>/,
      `<meta name="description" content="${description}" />\n    <link rel="canonical" href="${origin}${path}" />`,
    );
    html = swap(
      html,
      /<meta\s+property="og:title"\s+content="[^"]*"\s*\/?>/,
      `<meta property="og:title" content="${escape(title)}" />`,
    );
    html = swap(
      html,
      /<meta\s+property="og:description"\s+content="[^"]*"\s*\/?>/,
      `<meta property="og:description" content="${description}" />`,
    );
    html = swap(html, /<div id="root"><\/div>/, `<div id="root">${body(guide)}</div>`);
    return { fileName: `${path.slice(1)}.html`, source: html };
  });
}
