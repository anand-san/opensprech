/**
 * The articles at /blog/… by name only. Their text is in src/client/articles.
 * Guides (guides.ts) say what to say. Articles explain how to practise.
 */
import type { GuideSlug } from "./guide-links.ts";

export const ARTICLES_PATH = "/blog";
export const ARTICLES_TITLE = "Articles on practising spoken German";

export const ARTICLE_LINKS = [
  {
    slug: "practise-speaking-german-alone",
    title: "How to practise speaking German alone, out loud",
    description:
      "Nobody to speak German with? Five ways to practise out loud on your own, a plan for 15 minutes, and what you can't learn alone.",
    published: "2026-12-25",
    motif: "sound",
  },
  {
    slug: "german-speaking-practice-compared",
    title: "German speaking practice: tutor, tandem, ChatGPT or app?",
    description:
      "Tutor, tandem partner, ChatGPT, Duolingo or a speaking app: what each is good at for speaking German, with sources. By the makers of one of them.",
    published: "2026-12-25",
    motif: "chat",
  },
  {
    slug: "german-phone-call-start-to-finish",
    title: "A German phone call, practised from start to finish",
    description:
      "The heating is broken and you have to call. One practice call in German with pictures: before it, on the phone, the corrections, and the day after.",
    published: "2026-12-25",
    motif: "phone",
  },
  {
    slug: "speak-german-with-your-partner",
    title: "How to speak German with your partner at home",
    description:
      "You always speak English together? How to change that without arguments: when to start, how to be corrected, and the German you need at home.",
    published: "2026-12-25",
    motif: "pair",
  },
] as const;

export type ArticleSlug = (typeof ARTICLE_LINKS)[number]["slug"];

export const articlePath = (slug: ArticleSlug) => `${ARTICLES_PATH}/${slug}`;

export const articleTitle = (slug: ArticleSlug) =>
  ARTICLE_LINKS.find((l) => l.slug === slug)!.title;

/** What to read after a guide. */
export const ARTICLE_AFTER: Record<GuideSlug, ArticleSlug> = {
  doctor: "german-phone-call-start-to-finish",
  heating: "german-phone-call-start-to-finish",
  anmeldung: "practise-speaking-german-alone",
  "stay-in-german": "speak-german-with-your-partner",
  "gemeinsam-etwas-planen": "speak-german-with-your-partner",
  "calling-in-sick": "german-phone-call-start-to-finish",
  "job-interview": "practise-speaking-german-alone",
};
