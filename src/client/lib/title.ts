import { APP } from "@/shared/app.ts";

/** The most specific path first. */
const TITLES: [path: string, title: string][] = [
  ["/sign-in", "Sign in"],
  ["/welcome", "Welcome"],
  ["/check", "Level check"],
  ["/privacy", "Privacy"],
  ["/imprint", "Imprint"],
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

/** What the tab and the browser's history say. The front page keeps the title from index.html. */
export function titleOf(pathname: string, front: string): string {
  const found = TITLES.find(([path]) => pathname === path || pathname.startsWith(`${path}/`));
  return found ? `${found[1]} · ${APP.name}` : front;
}
