import { APP } from "@/shared/app.ts";
import { GUIDE_LINKS, guidePath } from "@/shared/content/guide-links.ts";

/** The same as in index.html. Read from there, it would be a guide's title for whoever came in through one. */
export const FRONT = "OpenSprech: practise speaking German before it counts";

/** The most specific path first. */
const TITLES: [path: string, title: string][] = [
  ["/sign-in", "Sign in"],
  ["/welcome", "Welcome"],
  ["/check", "Level check"],
  ["/privacy", "Privacy"],
  ["/imprint", "Imprint"],
  ...GUIDE_LINKS.map(({ slug, label }): [string, string] => [guidePath(slug), label]),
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
  ["/app/billing", "Your plan"],
  ["/app/talk", "Review"],
  ["/app", "Today"],
];

/** What the tab and the browser's history say. */
export function titleOf(pathname: string): string {
  const found = TITLES.find(([path]) => pathname === path || pathname.startsWith(`${path}/`));
  return found ? `${found[1]} · ${APP.name}` : FRONT;
}
