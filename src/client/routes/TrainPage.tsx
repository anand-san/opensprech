import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Timer } from "lucide-react";
import { Link } from "react-router";

import { Badge, Card, PageHeader, Text, cn, focusRing, textVariants } from "@/design-system";
import type { TopicProgress } from "@/shared/api.ts";
import { type Topic, TOPICS } from "@/shared/content/topics.ts";

import { GenderShape } from "../art/gender.tsx";
import { SectionTitle } from "../components/bits.tsx";
import { progressQuery, todayQuery } from "../lib/queries.ts";
import { LEVEL_TEXT } from "./WelcomePage.tsx";

export function TrainPage() {
  const { data: today } = useQuery(todayQuery);
  const { data: progress } = useQuery(progressQuery);
  const known = new Map(progress?.topics.map((t) => [t.topic, t]));
  const next = TOPICS.find((t) => t.id === today?.drill.topic);
  const levels = ["A1", "A2", "B1", "B2"] as const;
  return (
    <>
      <PageHeader title="Train" description="Ten sentences at a time. Your mistakes come first." />
      <div className="grid gap-4 md:grid-cols-2">
        {next && today && (
          <Card variant="accent" interactive asChild className="min-h-44 gap-2 p-6">
            <Link to={`/app/train/${next.id}`}>
              <Text as="span" variant="subhead">
                {today.drill.reason === "mistakes"
                  ? "From your mistakes"
                  : today.drill.reason === "plan"
                    ? "From your learning plan"
                    : today.drill.reason === "weak"
                      ? "Worth another round"
                      : "Next for you"}
              </Text>
              <span className={textVariants({ variant: "title-1" })}>{next.title}</span>
              <Text as="span">{next.rule}</Text>
              <span className="mt-auto flex items-center gap-1.5 pt-3 font-medium">
                Ten sentences
                <ArrowRight aria-hidden className="size-4" />
              </span>
            </Link>
          </Card>
        )}
        <Card interactive asChild className="min-h-44 gap-2 p-6">
          <Link to="/sprint">
            <Text
              as="span"
              variant="subhead"
              tone="secondary"
              className="flex items-center gap-1.5 [&_svg]:size-4"
            >
              <Timer aria-hidden />
              60 seconds
            </Text>
            <span className={textVariants({ variant: "title-1" })}>der, die, das</span>
            <Text as="span" tone="secondary">
              A noun, three shapes, one minute.
            </Text>
            <span aria-hidden className="mt-auto flex gap-2 pt-3">
              <GenderShape gender="m" className="size-9" />
              <GenderShape gender="f" className="size-9" />
              <GenderShape gender="n" className="size-9" />
            </span>
          </Link>
        </Card>
      </div>
      {levels.map((level) => (
        <section key={level} className="flex flex-col gap-3">
          <SectionTitle>
            {level} <span className="text-ink-secondary">{LEVEL_TEXT[level].name}</span>
          </SectionTitle>
          <ul className="grid gap-x-8 md:grid-cols-2">
            {TOPICS.filter((t) => t.level === level).map((topic) => (
              <TopicRow key={topic.id} topic={topic} progress={known.get(topic.id)} />
            ))}
          </ul>
        </section>
      ))}
    </>
  );
}

function TopicRow({ topic, progress }: { topic: Topic; progress: TopicProgress | undefined }) {
  return (
    <li className="border-b border-separator">
      <Link
        to={`/app/train/${topic.id}`}
        className={cn(
          "group -mx-2 flex items-center gap-4 rounded-control px-2 py-3 hover:bg-fill",
          focusRing,
        )}
      >
        <Strength value={progress?.strength ?? 0} started={Boolean(progress?.practicedAt)} />
        <span className="flex min-w-0 flex-1 flex-col">
          <Text as="span" variant="headline">
            {topic.title}
          </Text>
          <Text as="span" variant="subhead" tone="secondary" lang="de">
            {topic.de}
          </Text>
        </span>
        {progress && progress.mistakes > 0 && (
          <Badge tone="danger">
            {progress.mistakes === 1 ? "1 mistake" : `${progress.mistakes} mistakes`}
          </Badge>
        )}
        <ArrowRight
          aria-hidden
          className="size-4 shrink-0 text-ink-tertiary transition-transform group-hover:translate-x-0.5"
        />
      </Link>
    </li>
  );
}

/** Five blocks, like a phone signal. */
export function Strength({ value, started }: { value: number; started: boolean }) {
  const blocks = Math.round(value * 5);
  return (
    <span
      role="img"
      aria-label={started ? `Strength ${blocks} of 5` : "Not started"}
      className="flex h-6 items-end gap-0.5"
    >
      {[1, 2, 3, 4, 5].map((n) => (
        <span
          key={n}
          className={cn("w-1.5", n <= blocks ? "bg-accent" : "bg-fill-strong")}
          style={{ height: `${20 + n * 16}%` }}
        />
      ))}
    </span>
  );
}
