/** The learning plan on Today: its next step leads, and the three stand below. */
import { useIsMutating, useMutation } from "@tanstack/react-query";
import { Shuffle } from "lucide-react";
import { motion } from "motion/react";
import { type ReactNode, useEffect, useRef } from "react";
import { Link } from "react-router";
import { toast } from "sonner";

import {
  Alert,
  AlertDescription,
  Button,
  List,
  ListItem,
  ListSection,
  Text,
  cn,
  focusRing,
  springs,
} from "@/design-system";
import type { LearningPlan, Next, PlanStep, Today } from "@/shared/api.ts";
import { EXAM_BY_ID } from "@/shared/content/exams.ts";
import { DECK_TITLES, deckFor } from "@/shared/content/needs.ts";
import { topicTitle } from "@/shared/content/topics.ts";

import { Portrait } from "../art/Portrait.tsx";
import { AllowanceNote } from "../components/bits.tsx";
import { api, messageOf } from "../lib/api.ts";
import { daysBetween } from "../lib/dates.ts";
import { addDeck } from "../lib/decks.ts";
import { practised } from "../lib/queries.ts";
import {
  currentStep,
  InBetween,
  showPlan,
  StartStep,
  StepFacts,
  StepMark,
  StepPicture,
  stepTitle,
  useChangePlan,
  waitsForExams,
} from "./learning-plan.tsx";
import { PutInCalendar } from "./plan-calendar.tsx";
import { SceneFacts, START_TALK, useStartTalk } from "./scenes.tsx";
import { Lead, StepCard } from "./today-cards.tsx";

function Failed({ error }: { error: Error | null }) {
  if (!error) return null;
  return (
    <Alert tone="danger">
      <AlertDescription>{messageOf(error)}</AlertDescription>
    </Alert>
  );
}

/** "Next in your learning plan: 2 of 3" */
function labelOf(today: Today, step: PlanStep): string {
  const plan = today.learningPlan!;
  const { examId, examDate } = today.profile;
  const exam = plan.need === "exam" && examId && EXAM_BY_ID.get(examId);
  const away =
    today.activeDays > 0 && today.week.every((d) => !Object.values(d.counts).some(Boolean));
  if (away) return "Good to see you again. This is where you were.";
  const count = `${plan.steps.indexOf(step) + 1} of ${plan.steps.length}`;
  if (!exam) return `Next in your learning plan: ${count}`;
  if (!examDate) return `${exam.name}: ${count}`;
  const days = daysBetween(today.day, examDate);
  const when = days === 0 ? ", today" : ` in ${days} ${days === 1 ? "day" : "days"}`;
  return `${exam.name}${when}: ${count}`;
}

const SWAP: Record<PlanStep["kind"], string> = {
  scene: "Another scene",
  words: "Another scene",
  next: "Another scene",
  own: "Nothing coming up",
  exam: "Something else",
};

/** They've just asked for the next three. */
let planned = false;

export function PlanLead({ today, step }: { today: Today; step: PlanStep }) {
  const change = useChangePlan();
  const starting = useIsMutating({ mutationKey: START_TALK }) > 0;
  const drilled = (today.week.at(-1)?.counts.drill ?? 0) > 0;
  const { level, mode, summary, kind } = step;
  const swap = () => change.mutate({ swap: step.slot });
  const waits = waitsForExams(today, step);
  // The button they pressed for this is gone
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (planned) title.current?.focus();
    planned = false;
  }, []);
  return (
    <Lead
      name="Your learning plan: what's next"
      label={labelOf(today, step)}
      picture={
        <motion.div
          key={step.sceneId ?? step.partId ?? step.kind}
          initial={{ opacity: 0.4 }}
          animate={{ opacity: 1 }}
          transition={springs.default}
          className="size-full"
        >
          <StepPicture step={step} className="size-full max-h-36 md:max-h-none" />
        </motion.div>
      }
    >
      <div className="flex flex-col gap-2">
        <Text ref={title} tabIndex={-1} variant="title-1" as="h2" className="outline-none">
          {stepTitle(step)}
        </Text>
        {/* On a phone, the button has to be on the first screen */}
        <Text className={cn(kind === "scene" && "hidden md:block")}>{step.why}</Text>
        {kind === "scene" && <Text tone="secondary">{summary}</Text>}
      </div>
      {level && mode && kind !== "exam" && <SceneFacts scene={{ level, mode }} />}
      <div className="mt-auto flex flex-wrap items-center gap-2 pt-2">
        {waits ? (
          <Button size="lg" loading={change.isPending} onClick={swap}>
            Take a conversation instead
          </Button>
        ) : (
          <>
            <StartStep today={today} step={step} size="lg" />
            <Button
              size="lg"
              variant="plain"
              tone="neutral"
              disabled={starting}
              loading={change.isPending}
              onClick={swap}
            >
              <Shuffle />
              {SWAP[kind]}
            </Button>
          </>
        )}
      </div>
      <Failed error={change.error} />
      {kind === "exam" ? (
        <AllowanceNote allowance={today.allowance.exam} one="exam task" many="exam tasks" />
      ) : (
        <AllowanceNote allowance={today.allowance.talk} one="conversation" many="conversations" />
      )}
      {!drilled && (
        <Text variant="subhead" tone="secondary">
          Warm up first:{" "}
          <Link
            to={`/app/train/${today.drill.topic}`}
            className={cn("rounded-xs text-ink underline underline-offset-4", focusRing)}
          >
            {topicTitle(today.drill.topic)}
          </Link>
        </Text>
      )}
    </Lead>
  );
}

/** Three shapes for three conversations. */
function Three() {
  return (
    <svg
      viewBox="0 0 320 240"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden
      className="size-full max-h-36 md:max-h-none"
    >
      <rect x="-400" y="-400" width="1120" height="1040" className="fill-art-coal" />
      <circle cx="112" cy="88" r="46" className="fill-der" />
      <rect x="166" y="42" width="92" height="92" className="fill-die" />
      <path d="M160 118 214 212H106Z" className="fill-das" />
    </svg>
  );
}

export function examOver({ learningPlan, profile, day }: Today): boolean {
  return learningPlan?.need === "exam" && profile.examDate !== null && profile.examDate < day;
}

/** All three are done, or the exam is over. */
export function RoundDone({ today }: { today: Today }) {
  const next = useMutation({
    mutationFn: () => api.nextPlan(),
    onSuccess: (plan) => {
      planned = true;
      showPlan(plan);
    },
  });
  const { topic, reason } = today.drill;
  const over = examOver(today);
  const text = over
    ? "What do you need German for now?"
    : reason === "mistakes"
      ? `"${topicTitle(topic)}" still goes wrong now and then. The next three take that along.`
      : "Shall we pick the next three?";
  return (
    <Lead name="Your learning plan" label="Your learning plan" picture={<Three />}>
      <div className="flex flex-col gap-2">
        <Text variant="title-1" as="h2">
          {over ? "Your exam is behind you" : "Three conversations, done"}
        </Text>
        <Text tone="secondary">{text}</Text>
      </div>
      <div className="mt-auto flex flex-wrap items-center gap-2 pt-2">
        {over ? (
          <Button size="lg" asChild>
            <Link to="/welcome">Make a new plan</Link>
          </Button>
        ) : (
          <>
            <Button size="lg" loading={next.isPending} onClick={() => next.mutate()}>
              Plan the next three
            </Button>
            <Button size="lg" variant="plain" tone="neutral" asChild>
              <Link to="/welcome">Something else is coming up</Link>
            </Button>
          </>
        )}
      </div>
      <Failed error={next.error} />
    </Lead>
  );
}

/** The three, with a way back to what they said in the ones that are done. */
export function PlanSteps({
  today,
  plan,
  leads,
}: {
  today: Today;
  plan: LearningPlan;
  /** The next one is in the big card above, so it doesn't need a button here. */
  leads: boolean;
}) {
  const current = leads ? undefined : currentStep(today);
  const next = plan.steps.find((step) => !step.done);
  // What went wrong while they were talking comes before what the plan started with
  const { topic, reason, mistakes } = today.drill;
  const focus = reason === "mistakes" ? { topic, why: reason, mistakes } : plan.focus;
  return (
    <ListSection
      title={
        <span className="flex items-center justify-between gap-4">
          Your learning plan
          <Link
            to="/welcome"
            aria-label="Change your learning plan"
            className={cn("rounded-xs font-medium text-accent", focusRing)}
          >
            Change
          </Link>
        </span>
      }
    >
      <List>
        {plan.steps.map((step, i) => (
          <PlanRow
            key={step.slot}
            step={step}
            number={i + 1}
            below={step === next && <PutInCalendar today={today} step={step} />}
          >
            {step === current && <StartStep today={today} step={step} size="sm" variant="tinted" />}
          </PlanRow>
        ))}
        <ListItem className="py-1">
          <InBetween focus={focus} link />
        </ListItem>
      </List>
    </ListSection>
  );
}

function PlanRow({
  step,
  number,
  below,
  children,
}: {
  step: PlanStep;
  number: number;
  below: ReactNode;
  children: ReactNode;
}) {
  const mark = <StepMark number={number} done={step.done} />;
  if (step.done && step.talkId) {
    return (
      <ListItem asChild leading={mark} title={stepTitle(step)} description="Done" chevron>
        <Link to={`/app/talk/${step.talkId}`} />
      </ListItem>
    );
  }
  return (
    <ListItem
      leading={mark}
      title={stepTitle(step)}
      description={step.done ? "Done" : (StepFacts({ step }) ?? step.why)}
      trailing={children}
    >
      {below}
    </ListItem>
  );
}

/** "What happened next", when the plan has something else in mind: it leads the next three. */
export function SequelStep({ next, guest }: { next: Next; guest: boolean }) {
  const start = useStartTalk();
  return (
    <StepCard
      {...(guest
        ? { to: "/sign-in" }
        : { onClick: () => start.mutate({ kind: "next", talkId: next.talkId }) })}
      busy={start.isPending}
      done={false}
      label="What happened next"
      title={<span lang="de">{next.title}</span>}
      text={start.error ? messageOf(start.error) : next.teaser}
      art={<Portrait person={next.person} className="size-16 shrink-0 rounded-xs" />}
    />
  );
}

/** For everybody who's here without a plan. */
export function OfferPlan({ today }: { today: Today }) {
  const talked = today.week.some((day) => (day.counts.talk ?? 0) > 0);
  return (
    <StepCard
      to="/welcome"
      done={false}
      label="Learning plan"
      title="Three conversations, picked for you"
      text={
        talked
          ? "Go on from your last conversation. It takes a minute."
          : "Say what's coming up. It takes a minute."
      }
      art={
        <svg viewBox="0 0 64 64" aria-hidden className="size-16 shrink-0">
          <rect width="64" height="64" className="fill-das-soft" />
          <circle cx="21" cy="21" r="10" className="fill-der" />
          <rect x="35" y="11" width="19" height="19" className="fill-die" />
          <path d="M32 35 44 55H20Z" className="fill-das" />
        </svg>
      }
    />
  );
}

/** Before they have any cards: a dozen words for what's coming up. */
export function WordsStep({ today }: { today: Today }) {
  const { goal, level } = today.profile;
  const deck = deckFor(goal, today.learningPlan!.need, level);
  const add = useMutation({
    mutationFn: () => addDeck(deck),
    onSuccess: ({ added }) => {
      toast.success(`${added} cards added`);
      practised("cards");
    },
  });
  return (
    <StepCard
      onClick={() => add.mutate()}
      busy={add.isPending}
      done={false}
      label="Remember"
      title="Words you'll need"
      text={
        add.error
          ? messageOf(add.error)
          : `${DECK_TITLES[deck]}: a dozen or so to begin with. Tap to add them.`
      }
      art={
        <svg viewBox="0 0 64 64" aria-hidden className="size-16 shrink-0">
          <rect width="64" height="64" className="fill-der-soft" />
          <circle cx="32" cy="32" r="24" className="fill-der" />
          <path d="M32 21V43M21 32H43" strokeWidth="5" className="stroke-accent-foreground" />
        </svg>
      }
    />
  );
}
