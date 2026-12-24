/**
 * The code of every page behind the front door, and how to have it ready
 * before somebody asks for it. Without that, the first click on each menu item
 * waits twice: for the page's code, then for its data.
 */
import { type FetchQueryOptions } from "@tanstack/react-query";

import {
  cardsQuery,
  examsQuery,
  lettersQuery,
  progressQuery,
  queryClient,
  scenesQuery,
  talksQuery,
  todayQuery,
} from "./lib/queries.ts";

export const PAGES = {
  welcome: async () => (await import("./routes/WelcomePage.tsx")).WelcomePage,
  talk: async () => (await import("./routes/TalkPage.tsx")).TalkPage,
  drill: async () => (await import("./routes/DrillPage.tsx")).DrillPage,
  cards: async () => (await import("./routes/CardsPage.tsx")).CardsPage,
  sprint: async () => (await import("./routes/SprintPage.tsx")).SprintPage,
  appLayout: async () => (await import("./routes/AppLayout.tsx")).AppLayout,
  today: async () => (await import("./routes/TodayPage.tsx")).TodayPage,
  speak: async () => (await import("./routes/SpeakPage.tsx")).SpeakPage,
  train: async () => (await import("./routes/TrainPage.tsx")).TrainPage,
  topic: async () => (await import("./routes/TopicPage.tsx")).TopicPage,
  words: async () => (await import("./routes/WordsPage.tsx")).WordsPage,
  exam: async () => (await import("./routes/ExamPage.tsx")).ExamPage,
  attempt: async () => (await import("./routes/ExamPartPage.tsx")).AttemptPage,
  examPart: async () => (await import("./routes/ExamPartPage.tsx")).ExamPartPage,
  letters: async () => (await import("./routes/LettersPage.tsx")).LettersPage,
  letter: async () => (await import("./routes/LetterPage.tsx")).LetterPage,
  progress: async () => (await import("./routes/ProgressPage.tsx")).ProgressPage,
  settings: async () => (await import("./routes/SettingsPage.tsx")).SettingsPage,
  review: async () => (await import("./routes/ReviewPage.tsx")).ReviewPage,
  sheet: async () => (await import("./routes/SheetPage.tsx")).SheetPage,
  appointment: async () => (await import("./routes/AppointmentPage.tsx")).AppointmentPage,
  billing: async () => (await import("./routes/BillingPage.tsx")).BillingPage,
  check: async () => (await import("./routes/CheckPage.tsx")).CheckPage,
  guide: async () => (await import("./routes/GuidePage.tsx")).GuidePage,
  articles: async () => (await import("./routes/ArticlesPage.tsx")).ArticlesPage,
  article: async () => (await import("./routes/ArticlePage.tsx")).ArticlePage,
  privacy: async () => (await import("./routes/LegalPages.tsx")).PrivacyPage,
  imprint: async () => (await import("./routes/LegalPages.tsx")).ImprintPage,
};

const RELOADED = "opensprech:reloaded";

/**
 * Loads a page somebody is on their way to. After a release the old files are
 * gone, and a tab that was open all night asks for them: a reload gets the new
 * ones. Once a minute at most, in case it's the network.
 */
export async function load<T>(page: () => Promise<T>): Promise<T> {
  try {
    return await page();
  } catch (error) {
    const last = Number(sessionStorage.getItem(RELOADED) ?? 0);
    if (Date.now() - last < 60_000) throw error;
    sessionStorage.setItem(RELOADED, String(Date.now()));
    window.location.reload();
    // The page is about to go away, so nobody gets to see an error
    return new Promise<T>(() => {});
  }
}

/** What the pages in the menu show. */
const DATA = [
  todayQuery,
  scenesQuery,
  talksQuery,
  progressQuery,
  cardsQuery,
  examsQuery,
  lettersQuery,
] as FetchQueryOptions[];

/** Gets the menu's pages, their data and what they lead to, one after the other. */
async function warmUp(stopped: () => boolean) {
  const menu = [PAGES.speak, PAGES.train, PAGES.words, PAGES.exam, PAGES.letters, PAGES.today];
  // If something fails here, it's loaded again when it's needed
  await Promise.allSettled([
    ...menu.map((page) => page()),
    ...DATA.map((query) => queryClient.prefetchQuery(query)),
  ]);
  const saveData = (navigator as { connection?: { saveData?: boolean } }).connection?.saveData;
  if (saveData) return;
  for (const page of Object.values(PAGES)) {
    if (stopped()) return;
    await page().catch(() => {});
  }
}

/** Warms up once the browser has nothing better to do. Returns how to call it off. */
export function warmUpWhenIdle(): () => void {
  let stopped = false;
  const start = () => {
    if (!stopped) void warmUp(() => stopped);
  };
  // Safari has no requestIdleCallback
  if ("requestIdleCallback" in window) window.requestIdleCallback(start, { timeout: 1500 });
  else setTimeout(start, 400);
  return () => {
    stopped = true;
  };
}
