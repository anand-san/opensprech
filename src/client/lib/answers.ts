/**
 * The answers on the way to a learning plan (/welcome). They wait on this device
 * for a day, so a reload or signing in with Google loses nothing.
 */
import type { Goal, Level, PlanInput } from "@/shared/api.ts";
import type { ExamId } from "@/shared/content/exams.ts";
import {
  type CheckAnswer,
  type CheckStart,
  LEVELS,
  NOT_SURE,
  startAt,
} from "@/shared/content/level-check.ts";
import { type Ease, type NeedId, needFits } from "@/shared/content/needs.ts";
import type { TopicId } from "@/shared/content/topics.ts";

import { withStorage } from "./leave.ts";

export const ANSWERS_KEY = "opensprech.answers";
const A_DAY = 86_400_000;

export type Claim = Level | "unsure";

export interface Answers {
  goal?: Goal;
  need?: NeedId;
  examId?: ExamId;
  examDate?: string | null;
  claim?: Claim;
  /** Questions answered so far. `from`: what the check began with. */
  asked?: { from: Claim; list: CheckAnswer[] };
  /** What came of it. level null: they skipped it. */
  check?: { from: Claim; level: Level | null; weak: TopicId[] };
  ease?: Ease;
}

/** What needs no asking. */
export interface Known {
  level: Level | null;
  /** The level of the exam they've picked. */
  examLevel: Level | null;
}

export const STEPS = ["goal", "need", "level", "check", "speaking", "plan"] as const;
export type WelcomeStep = (typeof STEPS)[number];
export const isStep = (step: string | null): step is WelcomeStep =>
  STEPS.includes(step as WelcomeStep);

/** Where the check begins. null: it can't yet. */
function claimOf(answers: Answers, { examLevel }: Known): Claim | null {
  return answers.goal === "exam" ? examLevel : (answers.claim ?? null);
}

export function checkStart(answers: Answers, known: Known): CheckStart {
  const claim = claimOf(answers, known);
  return !claim || claim === "unsure" ? NOT_SURE : startAt(claim);
}

/** The lower one of what they say and what the questions say: too hard is worse than too easy. */
export function levelOf(answers: Answers, known: Known): Level | null {
  if (known.level) return known.level;
  const claim = claimOf(answers, known);
  if (!claim) return null;
  const checked = answers.check?.from === claim ? answers.check.level : null;
  if (claim === "unsure") return checked ?? NOT_SURE.level;
  if (!checked || answers.goal === "exam") return checked ?? claim;
  return LEVELS.indexOf(checked) < LEVELS.indexOf(claim) ? checked : claim;
}

const isAnswered: Record<WelcomeStep, (answers: Answers, known: Known) => boolean> = {
  goal: ({ goal }) => goal !== undefined,
  need: ({ goal, need, examId, examDate }) =>
    goal === "exam"
      ? examId !== undefined && examDate !== undefined
      : goal !== undefined && need !== undefined && needFits(goal, need),
  // For an exam, the exam says it
  level: ({ goal, claim }, known) => goal === "exam" || known.level !== null || claim !== undefined,
  check: (answers, known) =>
    known.level !== null || answers.check?.from === claimOf(answers, known),
  // At A1 there's nothing easier to begin with
  speaking: (answers, known) => answers.ease !== undefined || levelOf(answers, known) === "A1",
  plan: () => false,
};

/** The first question that's still open. "plan": there is none. */
export const openStep = (answers: Answers, known: Known): WelcomeStep =>
  STEPS.find((step) => !isAnswered[step](answers, known))!;

/** Questions they don't get to see. */
const isLeftOut = (step: WelcomeStep, answers: Answers, known: Known) =>
  (step === "level" && (answers.goal === "exam" || known.level !== null)) ||
  (step === "check" && isAnswered.check(answers, known)) ||
  (step === "speaking" && levelOf(answers, known) === "A1");

/** Where an answer leads, also when a later question has been answered before. */
export const stepAfter = (step: WelcomeStep, answers: Answers, known: Known): WelcomeStep =>
  STEPS.slice(STEPS.indexOf(step) + 1).find((next) => !isLeftOut(next, answers, known)) ?? "plan";

export const stepBefore = (step: WelcomeStep, answers: Answers, known: Known): WelcomeStep | null =>
  STEPS.slice(0, STEPS.indexOf(step)).findLast((prev) => !isLeftOut(prev, answers, known)) ?? null;

/** What the server makes the plan from. null while something is missing. */
export function planInput(answers: Answers, known: Known, weak: TopicId[]): PlanInput | null {
  const { goal, ease, examId, examDate } = answers;
  const level = levelOf(answers, known);
  const need = goal === "exam" ? "exam" : answers.need;
  if (openStep(answers, known) !== "plan" || !goal || !need || !level) return null;
  return {
    goal,
    need,
    level,
    ease: ease ?? "fine",
    weak: (answers.check?.weak.length ? answers.check.weak : weak).slice(0, 12),
    ...(goal === "exam" && { examId, examDate: examDate ?? null }),
  };
}

/* ── kept on the device ────────────────────────────────────────────────── */

interface Stored {
  at: number;
  answers: Answers;
  /** Everything is answered, only an account was missing. */
  waiting?: boolean;
}

function read(now = Date.now()): Stored | null {
  return withStorage("localStorage", (store) => {
    const stored = JSON.parse(store.getItem(ANSWERS_KEY) ?? "null") as Stored | null;
    return stored?.answers && now - stored.at < A_DAY ? stored : null;
  });
}

export const loadAnswers = (now?: number): Answers => read(now)?.answers ?? {};

export function saveAnswers(answers: Answers, waiting = false) {
  withStorage("localStorage", (store) =>
    store.setItem(ANSWERS_KEY, JSON.stringify({ at: Date.now(), answers, waiting })),
  );
}

export const forgetAnswers = () =>
  withStorage("localStorage", (store) => store.removeItem(ANSWERS_KEY));

/** After signing in, the plan is made from them, and nothing is asked twice. */
export const answersWait = () => read()?.waiting === true;
/** Where signing in leads. */
export const afterSignIn = () => (answersWait() ? "/welcome" : "/app");
