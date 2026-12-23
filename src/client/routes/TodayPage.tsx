import { useQuery } from "@tanstack/react-query";
import { ArrowRight, CalendarClock, Check, Shuffle } from "lucide-react";
import { motion } from "motion/react";
import { type ReactNode, useState } from "react";
import { Link } from "react-router";

import {
  Alert,
  AlertDescription,
  Button,
  Card,
  List,
  ListItem,
  ListSection,
  Text,
  cn,
  focusRing,
  springs,
  textVariants,
} from "@/design-system";
import type { SceneCard, Today } from "@/shared/api.ts";
import { EXAM_BY_ID } from "@/shared/content/exams.ts";
import { TOPIC_BY_ID } from "@/shared/content/topics.ts";

import { DayStamp } from "../art/Poster.tsx";
import { ScenePoster } from "../art/ScenePoster.tsx";
import { AllowanceNote, LoadError, PageSkeleton } from "../components/bits.tsx";
import { Return } from "../features/again.tsx";
import { SceneFacts, StartError, useStartTalk, WaysOn } from "../features/scenes.tsx";
import { daysBetween, germanDay, germanWeekday, inDays, shortDay } from "../lib/dates.ts";
import { scenesQuery, todayQuery } from "../lib/queries.ts";

/** One plan for the day: talk, then what the talking showed, then what's about to be forgotten. */
export function TodayPage() {
  const { data: today, error, refetch } = useQuery(todayQuery);
  if (error && !today) return <LoadError error={error} retry={() => void refetch()} />;
  if (!today) return <PageSkeleton />;
  return (
    <>
      <header className="flex flex-wrap items-end justify-between gap-x-8 gap-y-5">
        <div className="flex flex-col gap-1">
          <Text variant="subhead" tone="secondary" lang="de">
            {germanDay(today.day)}
          </Text>
          <Text variant="title-1">
            Moin{today.name && !today.guest ? `, ${today.name.split(" ")[0]}` : ""}.
          </Text>
        </div>
        <Week today={today} />
      </header>
      <Reminders today={today} />
      <Return today={today} />
      <Conversation today={today} />
      <div className="grid gap-4 md:grid-cols-2">
        <DrillStep today={today} />
        <CardsStep today={today} />
      </div>
      <ExamStep today={today} />
      <Deadlines today={today} />
    </>
  );
}

function Week({ today }: { today: Today }) {
  return (
    <Link
      to="/app/progress"
      aria-label="Your week. Open your progress."
      className={cn("flex gap-1.5 rounded-control", focusRing)}
    >
      {today.week.map((day, i) => (
        <motion.span
          key={day.day}
          initial={{ opacity: 0, scale: 0.7 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ ...springs.momentum, delay: i * 0.04 }}
          className="flex flex-col items-center gap-1"
        >
          <DayStamp day={day} className="size-9 rounded-xs" />
          <Text
            as="span"
            variant="caption"
            lang="de"
            className={cn(day.day === today.day && "font-semibold text-ink")}
          >
            {germanWeekday(day.day)}
          </Text>
        </motion.span>
      ))}
    </Link>
  );
}

function Reminders({ today }: { today: Today }) {
  if (!today.openTalk) return null;
  return (
    <Alert tone="accent">
      <AlertDescription className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <span className="flex-1">
          You left in the middle of <span lang="de">“{today.openTalk.title}”</span>.
        </span>
        <Button size="sm" variant="tinted" asChild>
          <Link to={`/talk/${today.openTalk.id}`}>Go back in</Link>
        </Button>
      </AlertDescription>
    </Alert>
  );
}

function Conversation({ today }: { today: Today }) {
  const [other, setOther] = useState<SceneCard>();
  const start = useStartTalk();
  const { used, limit, per } = today.allowance.talk;
  const { data } = useQuery(scenesQuery);
  const scene = other ?? today.scene;
  const done = today.week.at(-1)?.counts.talk ?? 0;

  function another() {
    const level = data?.scenes.filter((s) => s.level === today.profile.level) ?? [];
    const pool = level.filter((s) => s.id !== scene.id && s.played === 0);
    const from = pool.length ? pool : level.filter((s) => s.id !== scene.id);
    setOther(from[Math.floor(Math.random() * from.length)]);
  }

  return (
    <section aria-label="Today's conversation">
      <Card className="gap-0 overflow-hidden p-0 md:grid md:grid-cols-[1.1fr_1fr]">
        <motion.div
          key={scene.id}
          initial={{ opacity: 0.4 }}
          animate={{ opacity: 1 }}
          transition={springs.default}
          className="min-h-52 md:min-h-80"
        >
          <ScenePoster
            motif={scene.motif}
            seed={scene.id}
            className="size-full max-h-64 md:max-h-none"
          />
        </motion.div>
        <div className="flex flex-col gap-4 p-6 md:p-8">
          <Step done={done > 0}>{done > 0 ? "Talked today. Once more?" : "Talk"}</Step>
          <div className="flex flex-col gap-2">
            <Text variant="title-1" as="h2" lang="de">
              {scene.title}
            </Text>
            <Text tone="secondary">{scene.summary}</Text>
          </div>
          <SceneFacts scene={scene} />
          <div className="mt-auto flex flex-wrap items-center gap-2 pt-2">
            {used < limit ? (
              <>
                <Button
                  size="lg"
                  loading={start.isPending}
                  onClick={() =>
                    start.mutate({ kind: "scene", sceneId: scene.id, pace: today.profile.pace })
                  }
                >
                  Start talking
                </Button>
                <Button size="lg" variant="plain" tone="neutral" onClick={another} disabled={!data}>
                  <Shuffle />
                  Another scene
                </Button>
              </>
            ) : (
              <WaysOn />
            )}
          </div>
          <StartError error={start.error} />
          {used >= limit && per === "week" ? (
            <Text variant="caption">
              You've had your {limit} conversations this week. There are new ones on Monday.
            </Text>
          ) : (
            <AllowanceNote
              allowance={today.allowance.talk}
              one="conversation"
              many="conversations"
            />
          )}
        </div>
      </Card>
    </section>
  );
}

function Step({ done, children }: { done: boolean; children: ReactNode }) {
  return (
    <Text
      as="p"
      variant="subhead"
      tone="secondary"
      className="flex items-center gap-1.5 font-medium"
    >
      {done && <Check aria-label="Done today" className="size-4 text-success" />}
      {children}
    </Text>
  );
}

/** A big plain number or shape, a line, and the whole card is the button. */
function StepCard({
  to,
  done,
  label,
  title,
  text,
  art,
}: {
  to: string;
  done: boolean;
  label: string;
  title: ReactNode;
  text: ReactNode;
  art: ReactNode;
}) {
  return (
    <Card interactive asChild className="gap-0">
      <Link to={to} className={cn("flex-row items-center gap-5", focusRing)}>
        {art}
        <span className="flex min-w-0 flex-1 flex-col gap-1">
          <Step done={done}>{label}</Step>
          <span className={textVariants({ variant: "title-3" })}>{title}</span>
          <Text as="span" variant="subhead" tone="secondary">
            {text}
          </Text>
        </span>
        <ArrowRight aria-hidden className="size-5 shrink-0 text-ink-secondary" />
      </Link>
    </Card>
  );
}

function DrillStep({ today }: { today: Today }) {
  const topic = TOPIC_BY_ID.get(today.drill.topic);
  if (!topic) return null;
  const { mistakes, reason } = today.drill;
  return (
    <StepCard
      to={`/app/train/${topic.id}`}
      done={(today.week.at(-1)?.counts.drill ?? 0) > 0}
      label="Train"
      title={topic.title}
      text={
        reason === "mistakes"
          ? `You made ${mistakes === 1 ? "one mistake" : `${mistakes} mistakes`} here.`
          : reason === "weak"
            ? "Time for another round."
            : `New for you: ${topic.rule}`
      }
      art={
        <svg viewBox="0 0 64 64" aria-hidden className="size-16 shrink-0">
          <rect width="64" height="64" className="fill-das-soft" />
          <path d="M32 10 58 56H6Z" className="fill-das" />
        </svg>
      }
    />
  );
}

function CardsStep({ today }: { today: Today }) {
  const { due, total } = today.cards;
  const done = (today.week.at(-1)?.counts.cards ?? 0) > 0;
  return (
    <StepCard
      to={due ? "/cards" : "/app/words"}
      done={done}
      label="Remember"
      title={
        due
          ? `${due} ${due === 1 ? "card" : "cards"} due`
          : total
            ? "Nothing due"
            : "Your words live here"
      }
      text={
        due
          ? "Including the sentences you got wrong."
          : total
            ? "They come back right before you'd forget them."
            : "Mistakes and words from your talks land here by themselves."
      }
      art={
        <svg viewBox="0 0 64 64" aria-hidden className="size-16 shrink-0">
          <rect width="64" height="64" className="fill-der-soft" />
          <circle cx="32" cy="32" r="24" className="fill-der" />
          <text
            x="32"
            y="33"
            textAnchor="middle"
            dominantBaseline="central"
            className="fill-accent-foreground font-display text-title-2"
          >
            {due > 99 ? "99+" : due}
          </text>
        </svg>
      }
    />
  );
}

function ExamStep({ today }: { today: Today }) {
  const { examId, examDate } = today.profile;
  const exam = examId && EXAM_BY_ID.get(examId);
  if (!exam) return null;
  const days = examDate ? daysBetween(today.day, examDate) : null;
  if (days !== null && days < 0) {
    if (today.examRecorded) return null;
    return (
      <Card variant="inset" className="flex-row flex-wrap items-center gap-4">
        <Text className="flex-1">
          Your {exam.name} was {inDays(today.day, examDate!)}. How did it go?
        </Text>
        <Button variant="tinted" size="sm" asChild>
          <Link to="/app/exam">Enter your result</Link>
        </Button>
      </Card>
    );
  }
  return (
    <Card interactive asChild>
      <Link to="/app/exam" className={cn("flex-row items-center gap-5", focusRing)}>
        {days === null ? (
          <CalendarClock aria-hidden className="size-8 text-ink-secondary" />
        ) : (
          <Text as="span" variant="display" numeric className="text-die-ink">
            {days}
          </Text>
        )}
        <span className="flex flex-1 flex-col gap-0.5">
          <Text as="span" variant="title-3">
            {days === null ? exam.name : `${days === 1 ? "day" : "days"} until your ${exam.name}`}
          </Text>
          <Text as="span" variant="subhead" tone="secondary">
            One speaking task a day is a good pace.
          </Text>
        </span>
        <ArrowRight aria-hidden className="size-5 text-ink-secondary" />
      </Link>
    </Card>
  );
}

function Deadlines({ today }: { today: Today }) {
  if (!today.letters.length) return null;
  return (
    <ListSection title="From your letters">
      <List>
        {today.letters.map((letter) => (
          <ListItem
            key={letter.id}
            asChild
            title={letter.title}
            description={`${shortDay(letter.deadline)}, ${inDays(today.day, letter.deadline)}`}
            chevron
          >
            <Link to={`/app/letters/${letter.id}`} />
          </ListItem>
        ))}
      </List>
    </ListSection>
  );
}
