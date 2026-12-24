/** Everything there is to read, the guides included. */
import { Link } from "react-router";

import { Button, cn, focusRing, pressable, Text } from "@/design-system";
import { ARTICLE_LINKS, ARTICLES_TITLE, articlePath } from "@/shared/content/article-links.ts";
import { GUIDE_LINKS, guidePath } from "@/shared/content/guide-links.ts";

import { ScenePoster } from "../art/ScenePoster.tsx";
import { PublicPage } from "../components/PublicPage.tsx";

export function ArticlesPage() {
  return (
    <PublicPage>
      <div className="mx-auto flex w-full max-w-4xl flex-col gap-10 px-4 pt-6 md:gap-14 md:px-8 md:pt-12">
        <header className="flex max-w-2xl flex-col gap-3">
          <Text variant="title-1" as="h1">
            {ARTICLES_TITLE}
          </Text>
          <Text tone="secondary">
            How to practise, what helps, and what our own app can and can't do.
          </Text>
        </header>
        <ul className="flex flex-col gap-4">
          {ARTICLE_LINKS.map(({ slug, title, description, motif }) => (
            <li key={slug}>
              <Link
                to={articlePath(slug)}
                className={cn(
                  "flex flex-col gap-4 rounded-card bg-surface p-4 sm:flex-row sm:items-center sm:gap-6 md:p-6",
                  focusRing,
                  pressable,
                )}
              >
                <ScenePoster
                  motif={motif}
                  seed={slug}
                  className="h-40 w-full shrink-0 rounded-control sm:h-30 sm:w-40"
                />
                <span className="flex flex-col gap-1.5">
                  <Text variant="title-2" as="h2">
                    {title}
                  </Text>
                  <Text as="span" tone="secondary">
                    {description}
                  </Text>
                </span>
              </Link>
            </li>
          ))}
        </ul>
        <section className="flex flex-col gap-4">
          <Text variant="title-2" as="h2">
            What to say
          </Text>
          <Text tone="secondary">The sentences you need, one situation per page.</Text>
          <ul className="grid gap-x-10 gap-y-2.5 md:grid-cols-2">
            {GUIDE_LINKS.map(({ slug, title }) => (
              <li key={slug}>
                <Button variant="link" asChild>
                  <Link to={guidePath(slug)}>{title}</Link>
                </Button>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </PublicPage>
  );
}
