import { withName } from "@/shared/app.ts";
import {
  ARTICLE_LINKS,
  articlePath,
  ARTICLES_PATH,
  ARTICLES_TITLE,
} from "@/shared/content/article-links.ts";
import { GUIDE_LINKS, guidePath } from "@/shared/content/guide-links.ts";

/** The same as in index.html. Read from there, it would be a guide's title for whoever came in through one. */
export const FRONT = "German speaking practice with AI, free to start · OpenSprech";

/** The most specific path first. */
const TITLES: [path: string, title: string][] = [
  ["/sign-in", "Sign in"],
  ["/welcome", "Your learning plan"],
  ["/check", "German level check, A1 to B2, in two minutes"],
  ["/privacy", "Privacy"],
  ["/imprint", "Imprint"],
  ...GUIDE_LINKS.map(({ slug, title }): [string, string] => [guidePath(slug), title]),
  ...ARTICLE_LINKS.map(({ slug, title }): [string, string] => [articlePath(slug), title]),
  [ARTICLES_PATH, ARTICLES_TITLE],
  ["/talk", "Conversation"],
  ["/train", "Ten sentences"],
  ["/cards", "Cards"],
  ["/sprint", "der, die, das"],
  ["/app/speak", "Speak"],
  ["/app/train", "Train"],
  ["/app/words", "Words"],
  ["/app/exam", "Exam"],
  ["/app/letters", "Letters"],
  ["/app/progress", "Progress"],
  ["/app/settings", "Settings"],
  ["/app/billing", "Free or Plus"],
  ["/app/talk", "Review"],
  ["/app", "Today"],
];

/** What the tab and the browser's history say. */
export function titleOf(pathname: string): string {
  const found = TITLES.find(([path]) => pathname === path || pathname.startsWith(`${path}/`));
  return found ? withName(found[1]) : FRONT;
}
