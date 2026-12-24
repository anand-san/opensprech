/**
 * The public pages as HTML, for whoever doesn't run the app: search engines,
 * link previews, and everybody during the first seconds on a slow connection.
 * The build calls this (scripts/prerender.mjs); the browser never loads it.
 * So nothing on these pages may touch window or document while rendering.
 */
import { QueryClientProvider } from "@tanstack/react-query";
import type { ComponentType } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter, Route, Routes } from "react-router";

import { queryClient } from "./lib/queries.ts";
import { ArticlePage } from "./routes/ArticlePage.tsx";
import { ArticlesPage } from "./routes/ArticlesPage.tsx";
import { GuidePage } from "./routes/GuidePage.tsx";
import { LandingPage } from "./routes/LandingPage.tsx";
import { PrivacyPage } from "./routes/LegalPages.tsx";

const PAGES: [path: string, page: ComponentType][] = [
  ["/", LandingPage],
  ["/say/:slug", GuidePage],
  ["/blog", ArticlesPage],
  ["/blog/:slug", ArticlePage],
  ["/privacy", PrivacyPage],
];

export function renderPage(path: string): string {
  return renderToStaticMarkup(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          {PAGES.map(([route, Page]) => (
            <Route key={route} path={route} element={<Page />} />
          ))}
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}
