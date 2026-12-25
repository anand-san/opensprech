import { useMutation, useQuery } from "@tanstack/react-query";
import { ArrowRight, CalendarClock, Check, Shuffle } from "lucide-react";
import { motion } from "motion/react";
import { type ReactNode, useRef, useState } from "react";
import { Link } from "react-router";

import {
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
import type { Goal, SceneCard, Today } from "@/shared/api.ts";
import { EXAM_BY_ID } from "@/shared/content/exams.ts";
import { TOPIC_BY_ID } from "@/shared/content/topics.ts";

import { DateLeaf } from "../art/DateLeaf.tsx";
import { DayStamp } from "../art/Poster.tsx";
import { Morph } from "../art/Morph.tsx";
import { SentencePoster } from "../art/SentencePoster.tsx";
import { ScenePoster } from "../art/ScenePoster.tsx";
import { SayButton } from "../components/SayButton.tsx";
import { SpeakIt } from "../components/SpeakIt.tsx";
import { api, messageOf } from "../lib/api.ts";
import { AllowanceNote, LoadError, PageSkeleton } from "../components/bits.tsx";
import { CardMeaning } from "../components/CardMeaning.tsx";
import { Return } from "../features/again.tsx";
import { Later, Soon, soonest } from "../features/appointments.tsx";
import { Afterwards } from "../features/how-it-went.tsx";
import { RehearseDialog } from "../features/rehearse.tsx";
import { SceneFacts, StartError, useStartTalk, WaysOn } from "../features/scenes.tsx";
import {
  daysBetween,
  germanDay,
  germanWeekday,
  inDays,
  shortDay,
  nextCards,
  weekday,
} from "../lib/dates.ts";
import { practised, scenesQuery, todayQuery } from "../lib/queries.ts";

/**
 * One thing leads, and it's the learner's own: an appointment today or tomorrow, a conversation left open,
 * somebody who's back, the exam part that's next. Only then a new scene.
 */
export function TodayPage() {
  const { data, error, refetch } = useQuery(todayQuery);
  // They know before the clock does that it's over
  const [over, setOver] = useState<string>();
  if (error && !data) return <LoadError error={error} retry={() => void refetch()} />;
  if (!data) return <PageSkeleton />;
  const appointments = data.appointments.map((a) => (a.id === over ? { ...a, over: true } : a));
  const today = { ...data, appointments };
  const lead = leadOf(today);
  const soon = soonest(today);
  const resume = weeklyReset(today);
  return (
    <>
      <header className="flex flex-wrap items-end justify-between gap-x-8 gap-y-5">
        <div className="flex flex-col gap-1">
          <Text variant="subhead" tone="secondary" lang="de">
            {germanDay(today.day)}
          </Text>
          <Text variant="title-1">
            Hallo{today.name && !today.guest ? `, ${today.name.split(" ")[0]}` : ""}.
          </Text>
        </div>
        {/* Before that it's a row of empty boxes */}
        {today.activeDays >= 3 && <Week today={today} />}
      </header>
      <Afterwards today={today} onDone={() => setOver(undefined)} />
      {lead === "appointment" && soon && (
        <Lead
          name="Your appointment"
          label={<span lang="de">{soon.title}</span>}
          picture={<DateLeaf poster day={soon.day} className="size-full max-h-64 md:max-h-none" />}
        >
          <Soon today={today} appointment={soon} onOver={() => setOver(soon.id)} />
        </Lead>
      )}
      {lead === "open" && <OpenTalk talk={today.openTalk!} />}
      {lead === "cards" && <CardsStep today={today} />}
      {lead === "drill" && <DrillStep today={today} />}
      {(lead === "next" || resume) && <Return today={today} resume={resume} />}
      {resume && !today.next && (
        <Text tone="secondary">More conversations on {weekday(resume)}.</Text>
      )}
      {lead === "exam" && <ExamLead today={today} />}
      {lead === "scene" && <Conversation today={today} />}
      <SayItRight today={today} />
      {!today.appointments.length && !resume && <ComingUpStep today={today} />}
      <div className="grid gap-4 md:grid-cols-2 md:[&>*:last-child:nth-child(odd)]:col-span-2">
        {lead === "appointment" && today.openTalk && today.openTalk.id !== soon?.talkId && (
          <OpenStep talk={today.openTalk} />
        )}
        {lead !== "scene" && !resume && <SceneStep today={today} />}
        {lead !== "drill" && <DrillStep today={today} />}
        {lead !== "cards" && <CardsStep today={today} />}
        {!today.letters.length && <LetterStep />}
      </div>
      {lead !== "exam" && <ExamStep today={today} />}
      <Later today={today} />
      <Deadlines today={today} />
    </>
  );
}

function weeklyReset(today: Today) {
  const { used, limit, per, nextWeek } = today.allowance.talk;
  return per === "week" && used >= limit ? nextWeek : undefined;
}

export function leadOf(today: Today) {
  if (soonest(today)) return "appointment";
  if (today.openTalk) return "open";
  if (weeklyReset(today)) return today.cards.due ? "cards" : "drill";
  if (today.next) return "next";
  const { examId, examDate } = today.profile;
  const days = examDate ? daysBetween(today.day, examDate) : 0;
  const { used, limit } = today.allowance.exam;
  const practised = today.week.at(-1)?.counts.exam;
  if (examId && today.examPart && days >= 0 && days <= 60 && used < limit && !practised) {
    return "exam";
  }
  return "scene";
}

/** The big card: a picture, what it is, and the one main button of the page. */
function Lead({
  label,
  name,
  picture,
  children,
}: {
  label: ReactNode;
  name: string;
  picture: ReactNode;
  children: ReactNode;
}) {
  return (
    <section aria-label={name}>
      <Card className="gap-0 overflow-hidden p-0 md:grid md:grid-cols-[1.1fr_1fr]">
        <div className="min-h-52 md:min-h-80">{picture}</div>
        <div className="flex flex-col gap-4 p-6 md:p-8">
          <Text as="p" variant="subhead" tone="secondary" className="font-medium">
            {label}
          </Text>
          {children}
        </div>
      </Card>
    </section>
  );
}

function OpenTalk({ talk }: { talk: NonNullable<Today["openTalk"]> }) {
  return (
    <Lead
      name="Your open conversation"
      label="Still open"
      picture={
        <ScenePoster
          motif={talk.motif}
          seed={talk.id}
          className="size-full max-h-64 md:max-h-none"
        />
      }
    >
      <div className="flex flex-col gap-2">
        <Text variant="title-1" as="h2" lang="de">
          {talk.title}
        </Text>
        <Text tone="secondary">You left in the middle. They'll pick up where you stopped.</Text>
      </div>
      <Button size="lg" className="mt-auto self-start" asChild>
        <Link to={`/talk/${talk.id}`}>Carry on</Link>
      </Button>
    </Lead>
  );
}

/** The same, when their appointment leads. */
function OpenStep({ talk }: { talk: NonNullable<Today["openTalk"]> }) {
  return (
    <StepCard
      to={`/talk/${talk.id}`}
      done={false}
      label="Still open"
      title={<span lang="de">{talk.title}</span>}
      text="You left in the middle. Carry on."
      art={
        <ScenePoster motif={talk.motif} seed={talk.id} className="size-16 shrink-0 rounded-xs" />
      }
    />
  );
}

function ExamLead({ today }: { today: Today }) {
  const { examId, examDate } = today.profile;
  const exam = EXAM_BY_ID.get(examId!)!;
  const part = exam.parts.find((p) => p.id === today.examPart) ?? exam.parts[0]!;
  const days = examDate ? daysBetween(today.day, examDate) : null;
  return (
    <Lead
      name="Your exam"
      label={
        days === null
          ? exam.name
          : days === 0
            ? `${exam.name}, today`
            : `${exam.name} in ${days} ${days === 1 ? "day" : "days"}`
      }
      picture={
        <ScenePoster
          motif={part.skill === "writing" ? "letter" : part.kind === "monologue" ? "book" : "chat"}
          seed={`${exam.id}${part.id}`}
          className="size-full max-h-64 md:max-h-none"
        />
      }
    >
      <div className="flex flex-col gap-2">
        <Text variant="title-1" as="h2" lang="de">
          {part.title}
        </Text>
        <Text tone="secondary">{part.en}</Text>
      </div>
      <Button size="lg" className="mt-auto self-start" asChild>
        <Link to={`/app/exam/${exam.id}/${part.id}`}>Practise this part</Link>
      </Button>
      <AllowanceNote allowance={today.allowance.exam} one="exam task" many="exam tasks" />
    </Lead>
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

function Conversation({ today }: { today: Today }) {
  const [other, setOther] = useState<SceneCard>();
  const start = useStartTalk();
  const { used, limit } = today.allowance.talk;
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
    <Lead
      name="Today's conversation"
      label={done > 0 ? "Talked today. Once more?" : "Talk"}
      picture={
        <motion.div
          key={scene.id}
          initial={{ opacity: 0.4 }}
          animate={{ opacity: 1 }}
          transition={springs.default}
          className="size-full"
        >
          <ScenePoster
            motif={scene.motif}
            seed={scene.id}
            className="size-full max-h-64 md:max-h-none"
          />
        </motion.div>
      }
    >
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
      <AllowanceNote allowance={today.allowance.talk} one="conversation" many="conversations" />
    </Lead>
  );
}

/** The scene of the day, when something else leads. */
function SceneStep({ today }: { today: Today }) {
  const start = useStartTalk();
  const { scene } = today;
  const done = (today.week.at(-1)?.counts.talk ?? 0) > 0;
  return (
    <StepCard
      onClick={() => start.mutate({ kind: "scene", sceneId: scene.id, pace: today.profile.pace })}
      busy={start.isPending}
      done={done}
      label={done ? "Talked today. Once more?" : "Talk"}
      title={<span lang="de">{scene.title}</span>}
      text={start.error ? messageOf(start.error) : scene.summary}
      art={
        <ScenePoster motif={scene.motif} seed={scene.id} className="size-16 shrink-0 rounded-xs" />
      }
    />
  );
}

/** Their own week is better than any scene of ours. */
const COMING_UP: Partial<Record<Goal, string>> = {
  work: "The standup, a one-on-one, a customer on the phone. Say it here first.",
  love: "Dinner with the in-laws, plans for the holiday, saying sorry. Say it here first.",
};

function ComingUpStep({ today }: { today: Today }) {
  const [open, setOpen] = useState(false);
  const { used, limit } = today.allowance.talk;
  if (used >= limit) return null;
  return (
    <>
      <StepCard
        onClick={() => setOpen(true)}
        done={false}
        label="Rehearse"
        title="What do you have to say in German this week?"
        text={
          COMING_UP[today.profile.goal] ??
          "The doctor, the landlord, the parents' evening. Say it here first."
        }
        art={
          <svg viewBox="0 0 64 64" aria-hidden className="size-16 shrink-0">
            <rect width="64" height="64" className="fill-art-coal" />
            <circle cx="21" cy="21" r="10" className="fill-der" />
            <rect x="35" y="11" width="19" height="19" className="fill-die" />
            <path d="M32 35 44 55H20Z" className="fill-das" />
          </svg>
        }
      />
      <RehearseDialog open={open} onClose={() => setOpen(false)} />
    </>
  );
}

function LetterStep() {
  return (
    <StepCard
      to="/app/letters"
      done={false}
      label="Understand"
      title="Got a letter?"
      text="Take a photo. You'll know what it wants, and by when."
      art={
        <svg viewBox="0 0 64 64" aria-hidden className="size-16 shrink-0">
          <rect width="64" height="64" className="fill-die-soft" />
          <rect x="10" y="17" width="44" height="30" className="fill-die" />
          <path d="M10 17 32 36 54 17" fill="none" strokeWidth="3" className="stroke-die-soft" />
        </svg>
      }
    />
  );
}

/** Yesterday's sentence, out loud. From memory it counts as a review. */
function SayItRight({ today }: { today: Today }) {
  const [said, setSaid] = useState<Today["mistake"]>(null);
  const revealed = useRef(false);
  const [earned, setEarned] = useState(false);
  const save = useMutation({
    mutationFn: (id: string) => api.reviewCard(id, "good"),
    onSuccess: () => practised("cards"),
  });
  const card = said ?? today.mistake;
  if (!card) return null;
  return (
    <section aria-label="Say it right today">
      <Card className="gap-4 p-6 md:p-8">
        <Text variant="subhead" tone="secondary" className="font-medium">
          {earned
            ? "You got this wrong the other day. Now it's yours."
            : said
              ? "That's how it goes"
              : "You said this the other day"}
        </Text>
        {earned ? (
          <SentencePoster text={card.front} />
        ) : (
          <Text as="div" variant="title-1" className="font-medium">
            <Morph wrong={card.wrong} right={card.front} corrected={said !== null} />
          </Text>
        )}
        <div className="flex flex-col items-start">
          <CardMeaning key={card.id} id={card.id} meaning={card.back} />
        </div>
        <div className="flex flex-wrap items-start gap-x-3 gap-y-2">
          <SpeakIt
            size="lg"
            target={card.front}
            label="Say it right"
            onResult={(result) => {
              // The first answer shows the sentence. After that it's reading, not remembering
              if (result.correct && !said) {
                setSaid(card);
                if (!revealed.current) {
                  setEarned(true);
                  save.mutate(card.id);
                }
              }
              revealed.current = true;
            }}
          />
          {said ? (
            <SayButton size="lg" text={card.front} />
          ) : (
            <Button
              size="lg"
              variant="plain"
              tone="neutral"
              onClick={() => {
                revealed.current = true;
                setSaid(card);
              }}
            >
              Show me
            </Button>
          )}
        </div>
      </Card>
    </section>
  );
}

function Step({ done, children }: { done: boolean; children: ReactNode }) {
  return (
    <Text
      as="span"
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
  onClick,
  busy = false,
  done,
  label,
  title,
  text,
  art,
}: {
  /** Where it leads, or what it does. */
  to?: string;
  onClick?: () => void;
  busy?: boolean;
  done: boolean;
  label: string;
  title: ReactNode;
  text: ReactNode;
  art: ReactNode;
}) {
  const inside = (
    <>
      {art}
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        <Step done={done}>{label}</Step>
        <span className={textVariants({ variant: "title-3" })}>{title}</span>
        <Text as="span" variant="subhead" tone="secondary">
          {text}
        </Text>
      </span>
      <ArrowRight aria-hidden className="size-5 shrink-0 text-ink-secondary" />
    </>
  );
  const look = cn("flex-row items-center gap-5 text-left", busy && "animate-pulse", focusRing);
  return (
    <Card interactive asChild className="gap-0">
      {to ? (
        <Link to={to} className={look}>
          {inside}
        </Link>
      ) : (
        <button type="button" disabled={busy} aria-busy={busy} onClick={onClick} className={look}>
          {inside}
        </button>
      )}
    </Card>
  );
}

function DrillStep({ today }: { today: Today }) {
  const topic = TOPIC_BY_ID.get(today.drill.topic);
  if (!topic) return null;
  const { mistakes, reason } = today.drill;
  const done = (today.week.at(-1)?.counts.drill ?? 0) > 0;
  return (
    <StepCard
      to={`/app/train/${topic.id}`}
      done={done}
      label={done ? "Trained today. Once more?" : "Train"}
      title={topic.title}
      text={
        reason === "mistakes"
          ? `You made ${mistakes === 1 ? "one mistake" : `${mistakes} mistakes`} here.`
          : reason === "plan"
            ? "You'll need it for your learning plan."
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
  const { due, total, nextDueAt } = today.cards;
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
          : nextDueAt
            ? nextCards(nextDueAt)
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
            {today.allowance.exam.per === "day"
              ? "One speaking task a day is a good pace."
              : today.allowance.exam.used < today.allowance.exam.limit
                ? `${today.allowance.exam.limit} tasks a month are free, scored like the exam.`
                : "Your free tasks for this month are done. Drills and conversations carry on."}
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
            title={<span dir="auto">{letter.title}</span>}
            description={`${letter.deadlineSource === "counted" ? "Estimated · " : ""}${shortDay(letter.deadline)}, ${inDays(today.day, letter.deadline)}`}
            chevron
          >
            <Link to={`/app/letters/${letter.id}`} />
          </ListItem>
        ))}
      </List>
    </ListSection>
  );
}
