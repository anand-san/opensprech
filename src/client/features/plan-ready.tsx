/** The learning plan somebody has just made: what's in it, why, and the first conversation one tap away. */
import { useMutation } from "@tanstack/react-query";
import { ArrowLeft, CalendarPlus } from "lucide-react";
import { motion } from "motion/react";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { Link } from "react-router";

import {
  Alert,
  AlertDescription,
  Button,
  DatePicker,
  Field,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Text,
  springs,
} from "@/design-system";
import type { LearningPlan, Level, PlanStep, Today } from "@/shared/api.ts";
import { EXAM_BY_ID } from "@/shared/content/exams.ts";
import { LEVELS } from "@/shared/content/level-check.ts";
import { NEEDS } from "@/shared/content/needs.ts";
import { LANGUAGES, type LanguageCode } from "@/shared/languages.ts";

import { AllowanceNote } from "../components/bits.tsx";
import { api, messageOf } from "../lib/api.ts";
import { dayName, inDays } from "../lib/dates.ts";
import { profileQuery, queryClient, todayQuery } from "../lib/queries.ts";
import {
  currentStep,
  InBetween,
  CHANGE_PLAN,
  showPlan,
  StartStep,
  StepFacts,
  StepMark,
  StepPicture,
  stepTitle,
  useChangePlan,
} from "./learning-plan.tsx";
import { PartnerChoice } from "./partner.tsx";

const lower = (a: Level, b: Level) => LEVELS.indexOf(a) < LEVELS.indexOf(b);

/** "your Goethe-Zertifikat B1, in 49 days" */
function whatFor({ profile, day }: Today, { need }: LearningPlan): string {
  const exam = profile.goal === "exam" && profile.examId && EXAM_BY_ID.get(profile.examId);
  if (!exam) return NEEDS[need].topic;
  const { examDate } = profile;
  return `your ${exam.name}${examDate && examDate >= day ? `, ${inDays(day, examDate)}` : ""}`;
}

export function PlanReady({
  today,
  plan,
  claim,
  checked,
  back,
  onLevel,
}: {
  today: Today;
  plan: LearningPlan;
  /** What they said their level is, and what the questions said. null: nobody did. */
  claim: Level | null;
  checked: Level | null;
  back?: { onClick: () => void };
  onLevel: (level: Level) => void;
}) {
  const heading = useRef<HTMLElement>(null);
  useEffect(() => heading.current?.focus({ preventScroll: true }), []);
  const { profile } = today;
  const step = currentStep(today);

  const level = useMutation({
    mutationKey: CHANGE_PLAN,
    mutationFn: (to: Level) =>
      api.makePlan({
        goal: profile.goal,
        need: plan.need,
        ease: plan.ease,
        level: to,
        ...(profile.goal === "exam" && profile.examId && { examId: profile.examId }),
      }),
    onSuccess: (made, to) => {
      onLevel(to);
      showPlan(made);
      void queryClient.invalidateQueries(profileQuery);
    },
  });
  const language = useMutation({
    mutationFn: (to: LanguageCode) => api.saveProfile({ language: to }),
    onSuccess: (saved) => {
      queryClient.setQueryData(profileQuery.queryKey, saved);
      void queryClient.invalidateQueries(todayQuery);
    },
  });
  const failed = level.error ?? language.error;

  const other =
    claim &&
    checked &&
    claim !== checked &&
    plan.level === (lower(claim, checked) ? claim : checked)
      ? lower(claim, checked)
        ? {
            text: `The questions went well. You could also start at ${checked}.`,
            level: checked,
            button: `Start at ${checked}`,
          }
        : {
            text: `You said ${claim}. The questions point to ${checked}, so we start there.`,
            level: claim,
            button: `Start at ${claim} anyway`,
          }
      : null;

  return (
    <div className="flex flex-1 flex-col gap-6">
      <div className="flex flex-col gap-2">
        <Text
          ref={heading}
          tabIndex={-1}
          variant="title-1"
          as="h1"
          className="text-balance outline-none"
        >
          Three conversations, picked for you
        </Text>
        <Text tone="secondary">
          For {whatFor(today, plan)}. We'd start you at {plan.level}.
        </Text>
      </div>

      {other ? (
        <Note>
          <span className="flex-1 basis-56">{other.text}</span>
          <Button
            size="sm"
            variant="tinted"
            tone="neutral"
            loading={level.isPending}
            onClick={() => level.mutate(other.level)}
          >
            {other.button}
          </Button>
        </Note>
      ) : (
        plan.ease !== "fine" &&
        plan.level !== "A1" &&
        plan.steps[0]?.level &&
        lower(plan.steps[0].level, plan.level) && (
          <Note>
            You understand more than you say. That's normal, so the first one is a level easier.
          </Note>
        )
      )}

      <div className="flex flex-col overflow-hidden rounded-card bg-surface">
        <ol className="flex flex-col divide-y divide-separator">
          {plan.steps.map((s, i) => (
            <motion.li
              key={s.slot}
              layout="position"
              transition={springs.default}
              className="flex gap-4 p-4 sm:p-5"
            >
              <Step step={s} number={i + 1}>
                {s.kind === "own" && !s.done && <RealDay today={today} plan={plan} />}
              </Step>
            </motion.li>
          ))}
        </ol>
        <div className="flex flex-col gap-0.5 border-t border-separator p-4 sm:p-5">
          <InBetween focus={plan.focus} />
        </div>
      </div>

      {profile.goal === "love" && (
        <div className="flex flex-col gap-2">
          <Text variant="subhead" className="font-medium">
            Your partner
          </Text>
          <PartnerChoice className="w-full sm:w-60" />
          <Text variant="caption">Kept on this device, not in your account.</Text>
        </div>
      )}

      <div className="flex flex-col gap-2">
        <div className="grid grid-cols-2 gap-3">
          <Field label="Level" id="plan-level">
            <Select
              value={plan.level}
              disabled={level.isPending}
              onValueChange={(value) => level.mutate(value as Level)}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {LEVELS.map((id) => (
                  <SelectItem key={id} value={id}>
                    {id}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field label="Explanations in" id="plan-language">
            <Select
              value={language.isPending ? language.variables : profile.language}
              onValueChange={(value) => language.mutate(value as LanguageCode)}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {(Object.keys(LANGUAGES) as LanguageCode[]).map((code) => (
                  <SelectItem key={code} value={code}>
                    <span lang={code}>{LANGUAGES[code].own}</span>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
        </div>
        <Text variant="caption">Too easy or too hard? Change it any time.</Text>
        {failed && (
          <Text variant="subhead" tone="danger" role="alert">
            {messageOf(failed)}
          </Text>
        )}
      </div>

      {back && (
        <Button variant="plain" tone="neutral" className="self-start" {...back}>
          <ArrowLeft />
          Back
        </Button>
      )}

      <div className="sticky bottom-0 -mx-4 -mb-6 mt-auto flex flex-col gap-2 border-t border-separator bg-canvas px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <div className="flex flex-wrap items-center gap-2">
          {step ? (
            <>
              <StartStep today={today} step={step} size="lg" />
              <Button size="lg" variant="plain" tone="neutral" className="max-sm:px-3" asChild>
                <Link to="/app">Look around first</Link>
              </Button>
            </>
          ) : (
            <Button size="lg" asChild>
              <Link to="/app">Look around</Link>
            </Button>
          )}
        </div>
        {today.guest ? (
          <Text variant="caption">
            One conversation and one exam task work without an account. The rest needs a free one.
          </Text>
        ) : (
          <div className="flex flex-wrap gap-x-2">
            <Text variant="caption">Any days you like. Nothing here can be late.</Text>
            <AllowanceNote
              allowance={today.allowance.talk}
              one="conversation"
              many="conversations"
            />
          </div>
        )}
      </div>
    </div>
  );
}

function Note({ children }: { children: ReactNode }) {
  return (
    <Alert tone="accent">
      <AlertDescription className="flex flex-wrap items-center gap-x-4 gap-y-2">
        {children}
      </AlertDescription>
    </Alert>
  );
}

function Step({ step, number, children }: { step: PlanStep; number: number; children: ReactNode }) {
  return (
    <>
      <span className="relative shrink-0 self-start">
        <StepPicture step={step} className="h-18 w-20 rounded-control sm:h-21 sm:w-28" />
        <span className="absolute -left-1.5 -top-1.5">
          <StepMark number={number} done={step.done} />
        </span>
      </span>
      <div className="flex min-w-0 flex-1 flex-col items-start gap-1">
        <Text variant="headline" as="h2" className="hyphens-auto break-words">
          {stepTitle(step)}
        </Text>
        <Text variant="subhead" tone="secondary" className="text-pretty">
          {step.why}
        </Text>
        <Text variant="caption">{step.done ? "Done" : <StepFacts step={step} />}</Text>
        {children}
      </div>
    </>
  );
}

/** The real conversation has a date, if they know it. */
function RealDay({ today, plan }: { today: Today; plan: LearningPlan }) {
  const [open, setOpen] = useState(false);
  const save = useChangePlan();
  const day = plan.realDay && plan.realDay >= today.day ? plan.realDay : null;
  const change = (realDay: string | null) =>
    save.mutate({ realDay }, { onSuccess: () => setOpen(false) });
  return (
    <div className="flex w-full flex-col items-start gap-2">
      <Button
        size="sm"
        variant="tinted"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="mt-1"
      >
        <CalendarPlus />
        {day ? dayName(today.day, day) : "Add the date"}
        {day && <span className="sr-only">, change the date</span>}
      </Button>
      {open && (
        <div className="flex w-full flex-col items-start gap-2">
          <DatePicker
            className="w-full"
            label="When is the real one?"
            hint="Only if you know it already."
            value={day ? `${day}T00:00:00.000Z` : ""}
            disabled={save.isPending}
            minDate={new Date()}
            onChange={(date) => change(date?.slice(0, 10) ?? null)}
          />
          {day && (
            <Button
              size="sm"
              variant="plain"
              tone="neutral"
              disabled={save.isPending}
              onClick={() => change(null)}
            >
              I don't know yet
            </Button>
          )}
        </div>
      )}
      {save.error && (
        <Text variant="subhead" tone="danger" role="alert">
          {messageOf(save.error)}
        </Text>
      )}
    </div>
  );
}
