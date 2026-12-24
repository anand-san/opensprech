import { useQuery } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, Download } from "lucide-react";
import { useRef, useState } from "react";
import { Link } from "react-router";
import { toast } from "sonner";

import { Button, Card, PageHeader, Text, cn } from "@/design-system";
import type { ActivityDay, Progress } from "@/shared/api.ts";
import { TOPIC_BY_ID, type TopicId } from "@/shared/content/topics.ts";

import { describeDay, downloadPoster, MonthPoster } from "../art/Poster.tsx";
import { LoadError, PageSkeleton, SectionTitle } from "../components/bits.tsx";
import { TrendChart, type TrendPoint } from "../components/TrendChart.tsx";
import { germanMonth, shortDay } from "../lib/dates.ts";
import { progressQuery, todayQuery } from "../lib/queries.ts";
import { Strength } from "./TrainPage.tsx";

export function ProgressPage() {
  const { data: progress, error, refetch } = useQuery(progressQuery);
  const { data: today } = useQuery(todayQuery);
  if (error) return <LoadError error={error} retry={() => void refetch()} />;
  if (!progress || !today) return <PageSkeleton />;
  return (
    <>
      <PageHeader title="Progress" description="Counted, not scored. No streaks to protect." />
      <div className="grid gap-8 md:grid-cols-[3fr_2fr] md:gap-12">
        <Month progress={progress} day={today.day} />
        <Totals progress={progress} />
      </div>
      <Trends progress={progress} />
      <Topics progress={progress} />
    </>
  );
}

/** Every day of a month, with what was done on it. */
export function monthOf(days: ActivityDay[], month: string): ActivityDay[] {
  const known = new Map(days.map((d) => [d.day, d]));
  const [year = 0, number = 1] = month.split("-").map(Number);
  const length = new Date(Date.UTC(year, number, 0)).getUTCDate();
  return Array.from({ length }, (_, i) => {
    const day = `${month}-${String(i + 1).padStart(2, "0")}`;
    return known.get(day) ?? { day, counts: {} };
  });
}

function shiftMonth(month: string, by: number): string {
  const [year = 0, number = 1] = month.split("-").map(Number);
  return new Date(Date.UTC(year, number - 1 + by, 1)).toISOString().slice(0, 7);
}

function Month({ progress, day }: { progress: Progress; day: string }) {
  const frame = useRef<HTMLDivElement>(null);
  const [month, setMonth] = useState(day.slice(0, 7));
  const days = monthOf(progress.days, month);
  const first = progress.days[0]?.day.slice(0, 7) ?? month;
  const offset = (new Date(`${month}-01T12:00:00Z`).getUTCDay() + 6) % 7;
  const active = days.filter((d) => Object.values(d.counts).some(Boolean));
  const title = germanMonth(`${month}-01`);

  async function download() {
    const svg = frame.current?.querySelector("svg");
    if (!svg) return;
    try {
      await downloadPoster(
        svg,
        title,
        `${active.length} ${active.length === 1 ? "Tag" : "Tage"} Deutsch`,
      );
    } catch {
      toast.error("This browser couldn't make the picture.");
    }
  }

  return (
    <section aria-label="Your month" className="flex flex-col gap-4">
      <div className="flex items-center gap-1">
        <Text variant="title-2" lang="de" className="flex-1">
          {title}
        </Text>
        <Button
          variant="plain"
          tone="neutral"
          size="sm"
          icon
          aria-label="Earlier month"
          disabled={month <= first}
          onClick={() => setMonth(shiftMonth(month, -1))}
        >
          <ChevronLeft />
        </Button>
        <Button
          variant="plain"
          tone="neutral"
          size="sm"
          icon
          aria-label="Later month"
          disabled={month >= day.slice(0, 7)}
          onClick={() => setMonth(shiftMonth(month, 1))}
        >
          <ChevronRight />
        </Button>
      </div>
      <div ref={frame} className="bg-art-paper p-4 md:p-6">
        <MonthPoster days={days} offset={offset} today={day} className="w-full" />
      </div>
      <div className="flex items-start justify-between gap-4">
        <Text variant="caption" className="max-w-sm">
          Every day you practise adds a tile. Curves are conversations, triangles are drills,
          stripes are cards, rings are exam tasks.
        </Text>
        <Button
          variant="tinted"
          size="sm"
          disabled={!active.length}
          onClick={() => void download()}
        >
          <Download />
          Save
        </Button>
      </div>
      <ul className="sr-only">
        {active.map((d) => (
          <li key={d.day}>
            {shortDay(d.day)}: {describeDay(d)}
          </li>
        ))}
      </ul>
    </section>
  );
}

function Totals({ progress }: { progress: Progress }) {
  const { cards, real, talks, spokenWords } = progress;
  const facts = [
    { value: spokenWords.toLocaleString("en"), label: "German words said out loud or typed" },
    { value: String(talks.length), label: talks.length === 1 ? "conversation" : "conversations" },
    ...(real.total
      ? [
          {
            value: String(real.total),
            label: `real ${real.total === 1 ? "conversation" : "conversations"} after rehearsing${real.german ? `, ${real.german === real.total ? "all" : real.german} in German` : ""}`,
          },
        ]
      : []),
    ...(cards.mistakes
      ? [
          {
            value: `${cards.right} of ${cards.mistakes}`,
            label: `mistakes you got right the last time they came back${cards.fixed ? `, ${cards.fixed} of them for good` : ""}`,
          },
        ]
      : []),
    ...(cards.known
      ? [{ value: String(cards.known), label: `cards known, ${cards.learning} on their way` }]
      : cards.learning
        ? [{ value: String(cards.learning), label: "cards on their way into your memory" }]
        : []),
  ];
  return (
    <dl className="flex flex-col divide-y divide-separator border-y border-separator md:self-start">
      {facts.map((fact) => (
        <div key={fact.label} className="flex flex-col-reverse gap-0.5 py-5">
          <Text as="dt" variant="subhead" tone="secondary">
            {fact.label}
          </Text>
          <Text as="dd" variant="display" numeric>
            {fact.value}
          </Text>
        </div>
      ))}
    </dl>
  );
}

function Trends({ progress }: { progress: Progress }) {
  const pointsOf = (key: "thinking" | "longest" | "pace"): TrendPoint[] =>
    progress.talks.flatMap(({ id, title, startedAt, metrics }) => {
      const value = metrics[key];
      return value === null ? [] : [{ id, label: `${shortDay(startedAt)}, ${title}`, value }];
    });
  const charts = [
    {
      key: "thinking" as const,
      title: "Seconds before you answer",
      better: "down" as const,
      format: (v: number) => `${v.toFixed(1)} s`,
    },
    {
      key: "longest" as const,
      title: "Your longest turn",
      better: "up" as const,
      format: (v: number) => `${Math.round(v)} words`,
    },
    {
      key: "pace" as const,
      title: "How fast you speak",
      better: "up" as const,
      format: (v: number) => `${Math.round(v)} a minute`,
    },
  ].map((chart) => ({ ...chart, points: pointsOf(chart.key) }));
  const ready = charts.filter((c) => c.points.length >= 3);
  return (
    <section className="flex flex-col gap-4">
      <SectionTitle>When you talk</SectionTitle>
      {ready.length ? (
        <div className={cn("grid gap-4 md:grid-cols-2", ready.length === 3 && "md:grid-cols-3")}>
          {ready.map(({ key, ...chart }) => (
            <TrendChart key={key} {...chart} />
          ))}
        </div>
      ) : (
        <Card variant="inset" className="p-5">
          <Text tone="secondary">
            After three conversations you'll see here whether you hesitate less and say more.
          </Text>
        </Card>
      )}
    </section>
  );
}

function Topics({ progress }: { progress: Progress }) {
  const topics = progress.topics
    .filter((t) => TOPIC_BY_ID.has(t.topic as TopicId))
    .sort((a, b) => b.mistakes - a.mistakes || a.strength - b.strength);
  if (!topics.length) return null;
  return (
    <section className="flex flex-col gap-4">
      <SectionTitle>Grammar in real life</SectionTitle>
      <ul className="grid gap-x-10 md:grid-cols-2">
        {topics.slice(0, 12).map((t) => (
          <li key={t.topic} className="flex items-center gap-4 border-b border-separator py-3">
            <Strength value={t.strength} started={Boolean(t.practicedAt)} />
            <Button
              variant="link"
              tone="neutral"
              className="flex-1 justify-start no-underline"
              asChild
            >
              <Link to={`/app/train/${t.topic}`}>{TOPIC_BY_ID.get(t.topic as TopicId)!.title}</Link>
            </Button>
            <Text variant="caption" numeric>
              {t.mistakes
                ? `${t.mistakes} when talking`
                : `${t.correct} of ${t.correct + t.wrong} in drills`}
            </Text>
          </li>
        ))}
      </ul>
    </section>
  );
}
