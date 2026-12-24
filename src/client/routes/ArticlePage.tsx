/** One article (src/client/articles), and the way from there into a conversation. */
import type { ComponentType } from "react";
import { Link, useParams } from "react-router";

import { Button, Text } from "@/design-system";
import {
  ARTICLE_LINKS,
  ARTICLES_PATH,
  articlePath,
  type ArticleSlug,
} from "@/shared/content/article-links.ts";
import type { Guide } from "@/shared/content/guides.ts";

import { Alone } from "../articles/Alone.tsx";
import { Compared } from "../articles/Compared.tsx";
import { HeatingCall } from "../articles/HeatingCall.tsx";
import { Partner } from "../articles/Partner.tsx";
import { ScenePoster } from "../art/ScenePoster.tsx";
import { PublicPage } from "../components/PublicPage.tsx";
import { useGuestTalk } from "../features/guest.ts";
import { PracticeStart } from "../features/practice-start.tsx";
import { longDay } from "../lib/dates.ts";
import { NotFoundPage } from "./NotFoundPage.tsx";

const ARTICLES: Record<
  ArticleSlug,
  { Text: ComponentType; practice: Pick<Guide["practice"], "start" | "action" | "text"> }
> = {
  "practise-speaking-german-alone": {
    Text: Alone,
    practice: {
      start: { sceneId: "paket-beim-nachbarn" },
      action: "Talk to the neighbour",
      text: "Your parcel is next door, and getting it takes a little small talk.",
    },
  },
  "german-speaking-practice-compared": {
    Text: Compared,
    practice: {
      start: { sceneId: "hausarzt-neuer-termin" },
      action: "Call the doctor",
      text: "You need a doctor this week, and they're hardly taking anyone new.",
    },
  },
  "german-phone-call-start-to-finish": {
    Text: HeatingCall,
    practice: {
      start: { sceneId: "hausverwaltung-heizung-kalt" },
      action: "Make this call",
      text: "Frau Neumann is waiting for you, too.",
    },
  },
  "speak-german-with-your-partner": {
    Text: Partner,
    practice: {
      start: { sceneId: "paar-ab-heute-deutsch" },
      action: "Suggest it at dinner",
      text: "You've always spoken English at home. Tonight you say that you'd like to change that.",
    },
  },
};

export function ArticlePage() {
  const { slug } = useParams();
  const article = ARTICLE_LINKS.find((a) => a.slug === slug);
  if (!article) return <NotFoundPage />;
  // A start that failed belongs to its own article
  return <Article key={article.slug} article={article} />;
}

function Article({ article }: { article: (typeof ARTICLE_LINKS)[number] }) {
  const start = useGuestTalk();
  const { Text: Body, practice } = ARTICLES[article.slug];
  return (
    <PublicPage>
      <article className="mx-auto flex w-full max-w-2xl flex-col gap-10 px-4 pt-6 md:pt-12">
        <header className="flex flex-col items-start gap-5">
          <ScenePoster
            motif={article.motif}
            seed={article.slug}
            className="h-28 w-37 rounded-card print:hidden"
          />
          <Text variant="title-1" as="h1">
            {article.title}
          </Text>
          <Text variant="caption">
            <time dateTime={article.published}>{longDay(article.published)}</time>, by the makers of
            OpenSprech
          </Text>
        </header>
        <Body />
        <section className="surface-accent flex flex-col items-start gap-4 rounded-card bg-surface p-6 text-ink md:p-8 print:hidden">
          <Text variant="title-2" as="h2">
            Try it out loud
          </Text>
          <Text>
            {practice.text} You talk to an AI that plays the other person, and afterwards you see
            what to fix.
          </Text>
          <PracticeStart practice={practice} start={start} announce />
        </section>
        <nav aria-label="More articles" className="flex flex-col gap-3 print:hidden">
          <Text variant="title-3" as="h2">
            More to read
          </Text>
          <ul className="flex flex-col gap-2">
            {ARTICLE_LINKS.filter((a) => a.slug !== article.slug).map(({ slug, title }) => (
              <li key={slug}>
                <Button variant="link" asChild>
                  <Link to={articlePath(slug)}>{title}</Link>
                </Button>
              </li>
            ))}
            <li>
              <Button variant="link" tone="neutral" asChild>
                <Link to={ARTICLES_PATH}>All articles</Link>
              </Button>
            </li>
          </ul>
        </nav>
      </article>
    </PublicPage>
  );
}
