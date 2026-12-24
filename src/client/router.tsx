import type { ComponentType } from "react";
import { createBrowserRouter } from "react-router";

import { load, PAGES } from "./pages.ts";
import { LandingPage } from "./routes/LandingPage.tsx";
import { NotFoundPage } from "./routes/NotFoundPage.tsx";
import { Root } from "./routes/Root.tsx";
import { SignInPage } from "./routes/SignInPage.tsx";

const lazy = (page: () => Promise<ComponentType>) => ({ lazy: { Component: () => load(page) } });

/**
 * Public pages at the top, the signed-in app under /app. AppLayout sends
 * signed-out visitors to /sign-in.
 *
 * Everything but the front door loads on its own (`lazy`), so the landing page
 * stays small. Add new pages to PAGES in pages.ts.
 */
export const router = createBrowserRouter([
  {
    Component: Root,
    // While the first page's code loads, on a direct link into the app
    HydrateFallback: () => <div className="min-h-dvh bg-canvas" />,
    children: [
      { path: "/", Component: LandingPage },
      { path: "/sign-in", Component: SignInPage },
      {
        path: "/welcome",
        ...lazy(PAGES.welcome),
      },
      { path: "/talk/:id", ...lazy(PAGES.talk) },
      {
        path: "/train/:topic",
        ...lazy(PAGES.drill),
      },
      { path: "/cards", ...lazy(PAGES.cards) },
      {
        path: "/sprint",
        ...lazy(PAGES.sprint),
      },
      {
        path: "/app",
        ...lazy(PAGES.appLayout),
        children: [
          { index: true, ...lazy(PAGES.today) },
          {
            path: "speak",
            ...lazy(PAGES.speak),
          },
          {
            path: "train",
            ...lazy(PAGES.train),
          },
          {
            path: "train/:topic",
            ...lazy(PAGES.topic),
          },
          {
            path: "words",
            ...lazy(PAGES.words),
          },
          { path: "exam", ...lazy(PAGES.exam) },
          {
            path: "exam/try/:id",
            ...lazy(PAGES.attempt),
          },
          {
            path: "exam/:examId/:partId",
            ...lazy(PAGES.examPart),
          },
          {
            path: "letters",
            ...lazy(PAGES.letters),
          },
          {
            path: "letters/:id",
            ...lazy(PAGES.letter),
          },
          {
            path: "progress",
            ...lazy(PAGES.progress),
          },
          {
            path: "settings",
            ...lazy(PAGES.settings),
          },
          {
            path: "talk/:id",
            ...lazy(PAGES.review),
          },
          {
            path: "talk/:id/sheet",
            ...lazy(PAGES.sheet),
          },
          {
            path: "appointment/:id",
            ...lazy(PAGES.appointment),
          },
          {
            path: "billing",
            ...lazy(PAGES.billing),
          },
        ],
      },
      { path: "/check", ...lazy(PAGES.check) },
      { path: "/say/:slug", ...lazy(PAGES.guide) },
      { path: "/blog", ...lazy(PAGES.articles) },
      { path: "/blog/:slug", ...lazy(PAGES.article) },
      {
        path: "/privacy",
        ...lazy(PAGES.privacy),
      },
      {
        path: "/imprint",
        ...lazy(PAGES.imprint),
      },
      { path: "*", Component: NotFoundPage },
    ],
  },
]);
