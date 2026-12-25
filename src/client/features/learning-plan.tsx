/** The learning plan, wherever it shows: at the end of /welcome, on Today and in the review. */
import { useIsMutating, useMutation } from "@tanstack/react-query";
import { Check } from "lucide-react";
import { type ComponentProps, type ReactNode, useRef, useState } from "react";
import { Link } from "react-router";

import { Button, Text, cn, focusRing } from "@/design-system";
import type { LearningPlan, PlanChange, PlanStep, Today } from "@/shared/api.ts";
import { NEEDS } from "@/shared/content/needs.ts";
import { topicTitle } from "@/shared/content/topics.ts";

import { ScenePoster } from "../art/ScenePoster.tsx";
import { api } from "../lib/api.ts";
import { queryClient, todayQuery } from "../lib/queries.ts";
import { ACTION } from "./again.tsx";
import { RehearseDialog } from "./rehearse.tsx";
import { StartError, useStartTalk } from "./scenes.tsx";

/* ── changing it ───────────────────────────────────────────────────────── */

/** Shows the new plan at once, wherever Today's data is used. */
export function showPlan(learningPlan: LearningPlan) {
  queryClient.setQueryData(todayQuery.queryKey, (today) => today && { ...today, learningPlan });
  void queryClient.invalidateQueries(todayQuery);
}

/** On every change to the plan. What's on the screen is about to go, so nothing may start from it. */
export const CHANGE_PLAN = ["change-plan"];

export const useChangePlan = () =>
  useMutation({
    mutationKey: CHANGE_PLAN,
    mutationFn: (change: PlanChange) => api.changePlan(change),
    onSuccess: showPlan,
    // Another tab was quicker: show what it made
    onError: () => void queryClient.invalidateQueries(todayQuery),
  });

/* ── what's next ───────────────────────────────────────────────────────── */

const allowanceOf = (today: Today, step: PlanStep) =>
  today.allowance[step.kind === "exam" ? "exam" : "talk"];
/** A rehearsal that's been set up has been counted already. */
const isLeft = (today: Today, step: PlanStep) => {
  const { used, limit } = allowanceOf(today, step);
  return used < limit || (step.kind === "own" && step.talkId !== null);
};

/** An exam part, and this month's exam tasks are used up. A conversation can take its place. */
export const waitsForExams = (today: Today, step: PlanStep) =>
  step.kind === "exam" && !today.guest && !isLeft(today, step);

/**
 * The first open step that can start today. For guests it's always the first open one: an account
 * is a tap away. If only exam parts are open and the exam tasks are used up, the first of them leads,
 * because it can be swapped.
 */
export function currentStep(today: Today): PlanStep | undefined {
  const plan = today.learningPlan;
  if (!plan || plan.over) return undefined;
  const open = plan.steps.filter((step) => !step.done);
  if (today.guest) return open[0];
  const { used, limit } = today.allowance.talk;
  return open.find((step) => isLeft(today, step)) ?? (used < limit ? open[0] : undefined);
}

/** The button that starts a step. */
export function StartStep({
  today,
  step,
  ...button
}: { today: Today; step: PlanStep } & Pick<
  ComponentProps<typeof Button>,
  "size" | "variant" | "className"
>) {
  const start = useStartTalk();
  const changing = useIsMutating({ mutationKey: CHANGE_PLAN }) > 0;
  const [describing, setDescribing] = useState(false);
  const describe = useRef<HTMLButtonElement>(null);
  const { pace } = today.profile;
  if (today.guest && !isLeft(today, step)) {
    return (
      <Button {...button} asChild>
        <Link to="/sign-in">Go on with a free account</Link>
      </Button>
    );
  }
  if (step.kind === "exam") {
    return (
      <Button {...button} disabled={changing} asChild={!changing}>
        {changing ? (
          "Practise this part"
        ) : (
          <Link to={`/app/exam/${step.examId}/${step.partId}`}>Practise this part</Link>
        )}
      </Button>
    );
  }
  if (step.kind === "own") {
    if (step.talkId) {
      return (
        <Button {...button} asChild>
          <Link to={`/talk/${step.talkId}`}>Carry on</Link>
        </Button>
      );
    }
    const { need, realDay } = today.learningPlan!;
    const own = NEEDS[need].own;
    return (
      <>
        <Button {...button} ref={describe} disabled={changing} onClick={() => setDescribing(true)}>
          Describe it
        </Button>
        <RehearseDialog
          open={describing}
          onClose={() => {
            setDescribing(false);
            // Back to where they were, once the dialog has let go of the focus
            setTimeout(() => describe.current?.focus(), 0);
          }}
          initial={own?.text}
          mode={own?.mode}
          day={realDay && realDay >= today.day ? realDay : null}
        />
      </>
    );
  }
  const action = step.next && ACTION[step.next.mode];
  return (
    <>
      <Button
        {...button}
        disabled={changing}
        loading={start.isPending}
        onClick={() =>
          start.mutate(
            step.next
              ? { kind: "next", talkId: step.next.talkId }
              : step.kind === "words"
                ? { kind: "words", pace }
                : { kind: "scene", sceneId: step.sceneId!, pace },
          )
        }
      >
        {action?.icon}
        {action?.text ?? "Start talking"}
      </Button>
      {start.error && (
        <div className="w-full">
          <StartError error={start.error} />
        </div>
      )}
    </>
  );
}

/* ── how it looks ──────────────────────────────────────────────────────── */

const NAMELESS = { own: "Your own conversation", words: "A conversation around your words" };

/** What a step is called. The titles of scenes and exam parts are German. */
export const stepTitle = ({ title, kind }: PlanStep): ReactNode =>
  title === null ? NAMELESS[kind as keyof typeof NAMELESS] : <span lang="de">{title}</span>;

/** "1", "2" and "3" in the three shapes, and a tick once it's done. */
export function StepMark({ number, done }: { number: number; done: boolean }) {
  if (done) {
    return (
      <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-success text-canvas">
        <Check aria-hidden className="size-4" strokeWidth={3} />
      </span>
    );
  }
  return (
    // Lined with the card's color: on a picture, yellow on yellow would get lost
    <svg
      viewBox="0 0 28 28"
      aria-hidden
      strokeWidth="4"
      strokeLinejoin="round"
      className="size-7 shrink-0 overflow-visible stroke-surface [paint-order:stroke]"
    >
      {number === 1 && <circle cx="14" cy="14" r="14" className="fill-der" />}
      {number === 2 && <rect x="1" y="1" width="26" height="26" className="fill-die" />}
      {number === 3 && <path d="M14 0 28 27H0Z" className="fill-das" />}
      <text
        x="14"
        y={number === 3 ? 19 : 14.5}
        textAnchor="middle"
        dominantBaseline="central"
        fontSize="15"
        fontWeight="600"
        stroke="none"
        className={cn("font-display", number === 3 ? "fill-art-coal" : "fill-accent-foreground")}
      >
        {number}
      </text>
    </svg>
  );
}

export function StepPicture({ step, className }: { step: PlanStep; className?: string }) {
  const seed = step.sceneId ?? step.partId ?? step.kind;
  return <ScenePoster motif={step.motif} seed={seed} className={className} />;
}

/** "A2 · Face to face", or which exam it is. */
export function StepFacts({ step }: { step: PlanStep }) {
  if (step.kind === "exam") return step.summary;
  if (!step.level || !step.mode) return null;
  return `${step.level} · ${step.mode === "in-person" ? "Face to face" : "On the phone"}`;
}

/** What to drill in between, and why. */
export function focusWhy({ why, mistakes }: LearningPlan["focus"]): string {
  if (why === "check") return "You missed it in the level check.";
  if (why === "need" || !mistakes) return "You'll need it for this.";
  const times = mistakes === 1 ? "once" : mistakes === 2 ? "twice" : `${mistakes} times`;
  return `It went wrong ${times} when you were talking.`;
}

export function InBetween({
  focus,
  link = false,
}: Pick<LearningPlan, "focus"> & { link?: boolean }) {
  const title = topicTitle(focus.topic);
  return (
    <>
      <Text as="span" className="font-medium">
        In between:{" "}
        {link ? (
          <Link
            to={`/app/train/${focus.topic}`}
            className={cn("rounded-xs underline underline-offset-4", focusRing)}
          >
            {title}
          </Link>
        ) : (
          title
        )}
      </Text>
      <Text as="span" variant="subhead" tone="secondary">
        {focusWhy(focus)}
      </Text>
    </>
  );
}
