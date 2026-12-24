/** What to say in one situation, for anybody who finds it: no account, nothing to load. */
import { ArrowRight } from "lucide-react";
import { Link, useParams } from "react-router";

import { Alert, AlertDescription, Button, cn, Text } from "@/design-system";
import { type Guide, type GuidePart, GUIDES } from "@/shared/content/guides.ts";

import { ScenePoster } from "../art/ScenePoster.tsx";
import { PublicPage } from "../components/PublicPage.tsx";
import { SayButton } from "../components/SayButton.tsx";
import { TakeAlong } from "../components/TakeAlong.tsx";
import { useGuestTalk } from "../features/guest.ts";
import { messageOf } from "../lib/api.ts";
import { authClient } from "../lib/auth.ts";
import { NotFoundPage } from "./NotFoundPage.tsx";

export function GuidePage() {
  const { slug } = useParams();
  const guide = GUIDES.find((g) => g.slug === slug);
  if (!guide) return <NotFoundPage />;
  return (
    <PublicPage>
      <article
        key={guide.slug}
        className="mx-auto flex w-full max-w-2xl flex-col gap-10 px-4 pt-6 md:pt-12"
      >
        <header className="flex flex-col items-start gap-5">
          <ScenePoster
            motif={guide.scene.motif}
            seed={guide.scene.id}
            className="h-28 w-37 rounded-card print:hidden"
          />
          <Text variant="title-1" as="h1">
            {guide.title}
          </Text>
          <Text tone="secondary">{guide.intro}</Text>
          <TakeAlong text={asText(guide)} />
        </header>
        {guide.parts.map((part) => (
          <Part key={part.title} part={part} />
        ))}
        {guide.message && (
          <section className="flex flex-col gap-3 break-inside-avoid">
            <Text variant="title-2" as="h2">
              {guide.message.title}
            </Text>
            <Text tone="secondary">{guide.message.text}</Text>
            <Text lang="de" className="rounded-card bg-surface p-5 whitespace-pre-line">
              {guide.message.de}
            </Text>
            <Text variant="subhead" tone="secondary">
              {guide.message.en}
            </Text>
          </section>
        )}
        <section className="flex flex-col gap-3 break-inside-avoid">
          <Text variant="title-2" as="h2">
            Good to know
          </Text>
          {guide.goodToKnow.map((text) => (
            <Text key={text}>{text}</Text>
          ))}
        </section>
        <Practise guide={guide} />
      </article>
    </PublicPage>
  );
}

function Part({ part }: { part: GuidePart }) {
  const both = part.lines.some((l) => "hear" in l) && part.lines.some((l) => "say" in l);
  return (
    <section className="flex flex-col gap-3">
      <Text variant="title-2" as="h2">
        {part.title}
      </Text>
      {part.text && <Text tone="secondary">{part.text}</Text>}
      <ul className="flex flex-col divide-y divide-separator border-y border-separator">
        {part.lines.map((entry) => {
          const theirs = "hear" in entry;
          const line = theirs ? entry.hear : entry.say;
          return (
            <li key={line.de} className="flex items-start gap-3 py-3.5 break-inside-avoid">
              <div className="flex flex-1 flex-col gap-0.5">
                {both && <Text variant="caption">{theirs ? "They say" : "You say"}</Text>}
                <Text as="p" variant="title-3" lang={line.english ? "en" : "de"}>
                  {line.de}
                </Text>
                <Text variant="subhead" tone="secondary">
                  {line.en}
                </Text>
                {line.note && <Text variant="subhead">{line.note}</Text>}
              </div>
              <span className={cn("print:hidden", line.english && "hidden")}>
                <SayButton text={line.de} />
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function Practise({ guide }: { guide: Guide }) {
  const start = useGuestTalk();
  const { data: session } = authClient.useSession();
  return (
    <section className="surface-accent flex flex-col items-start gap-4 rounded-card bg-surface p-6 text-ink md:p-8 print:hidden">
      <Text variant="title-2" as="h2">
        Now say it to somebody
      </Text>
      <Text>
        {guide.scene.text} You talk to an AI that plays the other person, and afterwards you see
        what to fix.
      </Text>
      {start.limit ? (
        <>
          <Text role="status">{start.limit}</Text>
          <Button size="lg" asChild>
            <Link to="/sign-in">Sign in for free</Link>
          </Button>
        </>
      ) : (
        <>
          {start.error && (
            <Alert tone="danger">
              <AlertDescription>{messageOf(start.error)}</AlertDescription>
            </Alert>
          )}
          <Button
            size="lg"
            loading={start.isPending}
            onClick={() => start.mutate({ sceneId: guide.scene.id })}
          >
            {guide.scene.action}
            <ArrowRight />
          </Button>
          {!session && <Text variant="subhead">Five minutes, no account needed.</Text>}
        </>
      )}
    </section>
  );
}

const asText = (guide: Guide) =>
  [
    guide.title,
    ...guide.parts.map((part) =>
      [
        part.title,
        ...part.lines.map((entry) => {
          const line = "hear" in entry ? entry.hear : entry.say;
          return `• ${line.de}\n  ${line.en}`;
        }),
      ].join("\n"),
    ),
    ...(guide.message ? [`${guide.message.title}\n${guide.message.de}`] : []),
  ].join("\n\n");
