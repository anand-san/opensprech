/**
 * The rules of a learning plan: three conversations for what's coming up for
 * somebody, and one thing to drill in between. No model, no dates, nothing that
 * can be late. What it picks from is in src/shared/content/needs.ts.
 */
import type { Goal, Level, SceneMode, TopicProgress } from "@/shared/api.ts";
import { EXAM_BY_ID, type ExamId, findPart } from "@/shared/content/exams.ts";
import { LEVELS } from "@/shared/content/level-check.ts";
import {
  type Ease,
  englishScene,
  listFor,
  type Need,
  type NeedId,
  NEEDS,
} from "@/shared/content/needs.ts";
import { TOPIC_BY_ID, type TopicId } from "@/shared/content/topics.ts";

import { addDays } from "./learner.ts";
import { LOVE, SCENE_BY_ID, type Scene, SCENES } from "./scenes.ts";

export const SLOTS = ["first", "second", "third"] as const;
export type Slot = (typeof SLOTS)[number];

export interface Step {
  slot: Slot;
  kind: "scene" | "own" | "exam" | "next" | "words";
  /** scene: its id. exam: "goethe-b1/planen". next: the conversation it goes on from. */
  id?: string;
}

/** Everything the rules look at. */
export interface Situation {
  goal: Goal;
  need: NeedId;
  level: Level;
  ease: Ease;
  shift: number;
  /** They've just said that this round is too hard. */
  hard?: boolean;
  round: number;
  examId: ExamId | null;
  /** Until their exam. Negative once it's over, null without a date. */
  examDays: number | null;
  /** Exam tasks they can still do this month. */
  examTasks: number;
  /** Their result in each part of the exam they've tried. */
  tried: ReadonlyMap<string, number>;
  /** How often they've finished each scene. */
  played: ReadonlyMap<string, number>;
  /** Their own conversation belongs in the plan: not rehearsed lately, and they haven't said no. */
  own: boolean;
  /** The conversation that could go on. */
  sequel: string | null;
  /** Words and phrases on their cards that they're still learning. */
  words: number;
}

const rank = (level: Level) => LEVELS.indexOf(level);
const levelAt = (i: number) => LEVELS[Math.min(Math.max(i, 0), LEVELS.length - 1)]!;

/* ── how hard ──────────────────────────────────────────────────────────── */

/** Whoever understands more than they say starts one level easier. Nothing is easier than A1. */
export const firstShift = (ease: Ease, level: Level) =>
  ease === "fine" || level === "A1" ? 0 : -1;

/**
 * The scenes' level, and the one the third conversation goes back up to. After "too hard" that has to be
 * lower than it was, too: they've been told that the next ones are easier.
 */
export function levelsOf({ level, shift, hard }: Pick<Situation, "level" | "shift" | "hard">) {
  const start = levelAt(rank(level) + shift);
  const back = shift < (hard ? -1 : 0) ? levelAt(Math.min(rank(start) + 1, rank(level))) : start;
  return { start, back };
}

export type Felt = "easy" | "right" | "hard";

/** `most`: it can't go further that way. */
export function shiftAfter(felt: Felt, { level, shift }: Pick<Situation, "level" | "shift">) {
  const by = { easy: 1, right: 0, hard: -1 }[felt];
  const next = shift + by;
  const reachable = next >= -2 && next <= 1 && LEVELS[rank(level) + next] !== undefined;
  return reachable ? { shift: next, most: false } : { shift, most: true };
}

/** A new round goes one level up again, unless it was hard, or they've just gone up. */
export const shiftForNext = (shift: number, felt: Felt | null) =>
  shift < 0 && (felt === null || felt === "right") ? shift + 1 : shift;

/* ── picking ───────────────────────────────────────────────────────────── */

const WORK = "Arbeit";

/** Scenes that can stand in when a list has nothing left. */
const standsIn = (scene: Scene, goal: Goal) =>
  !scene.season &&
  !scene.english &&
  (goal === "love" || scene.category !== LOVE) &&
  (goal === "work" || scene.category !== WORK);

const taken = (steps: readonly Step[]) =>
  new Set(steps.filter((step) => step.kind === "scene").map((step) => step.id!));

/** The first scene of the list at the first of these levels that's new to them. */
function pick(
  list: Need,
  levels: (Level | undefined)[],
  { goal, played }: Situation,
  steps: readonly Step[],
): string {
  const used = taken(steps);
  const open = (scenes: Scene[]) => scenes.filter((s) => !used.has(s.id) && !s.season);
  const listed = levels.flatMap((level) =>
    level ? open(list.scenes[level].flatMap((id) => SCENE_BY_ID.get(id) ?? [])) : [],
  );
  const others = open(SCENES.filter((s) => s.level === levels[0] && standsIn(s, goal)));
  const all = [...listed, ...others];
  const times = (scene: Scene) => played.get(scene.id) ?? 0;
  return (all.find((s) => !times(s)) ?? all.reduce((a, b) => (times(b) < times(a) ? b : a))).id;
}

const near = (level: Level, ...by: number[]) => by.map((n) => LEVELS[rank(level) + n]);

/** Untried parts in the exam's own order, then the weakest. */
function partsOf({ examId, tried }: Situation): string[] {
  const parts = (examId && EXAM_BY_ID.get(examId)?.parts.map((part) => part.id)) || [];
  return [
    ...parts.filter((id) => !tried.has(id)),
    ...parts.filter((id) => tried.has(id)).toSorted((a, b) => tried.get(a)! - tried.get(b)!),
  ];
}

const examLevels = ({ examId, ...s }: Situation) => {
  const { start } = levelsOf(s);
  const exam = examId && EXAM_BY_ID.get(examId);
  const level = exam ? levelAt(Math.min(rank(start), rank(exam.level))) : start;
  return near(level, 0, -1);
};

function examSteps(s: Situation, done: readonly Step[]): Step[] {
  const steps = [...done];
  const over = s.examDays !== null && s.examDays < 0;
  let tasks = over ? 0 : s.examTasks;
  const soon = s.examDays !== null && s.examDays <= 7;
  for (const slot of SLOTS) {
    if (steps.some((step) => step.slot === slot)) continue;
    const part = partsOf(s).find((id) => !steps.some((step) => step.id === `${s.examId}/${id}`));
    if (part && tasks > 0 && (slot !== "second" || soon)) {
      tasks--;
      steps.push({ slot, kind: "exam", id: `${s.examId}/${part}` });
    } else {
      steps.push({ slot, kind: "scene", id: pick(NEEDS.exam, examLevels(s), s, steps) });
    }
  }
  return steps;
}

/** The three steps. Those in `done` stay what and where they are. */
export function planSteps(s: Situation, done: readonly Step[] = []): Step[] {
  const inOrder = (steps: Step[]) =>
    steps.toSorted((a, b) => SLOTS.indexOf(a.slot) - SLOTS.indexOf(b.slot));
  if (s.goal === "exam") return inOrder(examSteps(s, done));

  const steps = [...done];
  const free = (slot: Slot) => !steps.some((step) => step.slot === slot);
  const has = (kind: Step["kind"]) => steps.some((step) => step.kind === kind);
  const list = listFor(s.goal, s.need);
  const { start, back } = levelsOf(s);
  // After "too hard", rather something else at the same level than something harder
  const around = s.hard ? [0, -1] : [0, 1, -1];
  const scene = (slot: Slot, levels: (Level | undefined)[]) =>
    steps.push({ slot, kind: "scene", id: pick(list, levels, s, steps) });

  if (free("first")) {
    if (s.round > 1 && s.sequel && !has("next")) {
      steps.push({ slot: "first", kind: "next", id: s.sequel });
    } else scene("first", near(start, 0, -1));
  }
  if (free("second")) {
    if (s.own && s.need !== "any" && s.goal !== "fun" && !has("own")) {
      steps.push({ slot: "second", kind: "own" });
    } else scene("second", near(start, ...around));
  }
  if (free("third")) {
    const english =
      s.ease === "english" &&
      near(back, 0, -1)
        .map((level) => level && englishScene(s.goal, level))
        .find((id) => id && SCENE_BY_ID.has(id) && !s.played.get(id) && !taken(steps).has(id));
    if (s.round > 1 && s.words >= 3 && !has("words")) steps.push({ slot: "third", kind: "words" });
    else if (english) steps.push({ slot: "third", kind: "scene", id: english });
    else scene("third", near(back, ...around));
  }
  return inOrder(steps);
}

/** Something else in the place of an open step. Goes round, so nothing is lost by looking. */
export function swapStep(s: Situation, steps: readonly Step[], slot: Slot): Step {
  const step = steps.find((x) => x.slot === slot)!;
  const others = steps.filter((x) => x !== step);
  const list = s.goal === "exam" ? NEEDS.exam : listFor(s.goal, s.need);

  if (step.kind === "exam") {
    const [examId, partId] = step.id!.split("/") as [ExamId, string];
    const parts = EXAM_BY_ID.get(examId)?.parts.map((part) => part.id) ?? [];
    const at = parts.indexOf(partId);
    const next = [...parts.slice(at + 1), ...parts.slice(0, Math.max(0, at))].find(
      (id) => !others.some((x) => x.id === `${examId}/${id}`),
    );
    if (next && s.examTasks > 0) return { slot, kind: "exam", id: `${examId}/${next}` };
    return { slot, kind: "scene", id: pick(list, examLevels(s), s, others) };
  }

  const now = step.kind === "scene" && SCENE_BY_ID.get(step.id!);
  if (!now) {
    const { start, back } = levelsOf(s);
    const levels = near(slot === "third" ? back : start, ...(s.hard ? [0, -1] : [0, 1, -1]));
    return { slot, kind: "scene", id: pick(list, levels, s, others) };
  }

  const used = taken(others);
  const fits = (scene: Scene) =>
    !used.has(scene.id) && !scene.season && (!s.played.get(scene.id) || scene === now);
  const listed = list.scenes[now.level].flatMap((id) => SCENE_BY_ID.get(id) ?? []).filter(fits);
  const all = SCENES.filter(
    (x) =>
      x.level === now.level && fits(x) && (x === now || standsIn(x, s.goal) || listed.includes(x)),
  );
  // A list with only this one in it is no choice
  const pool = listed.length > 1 ? listed : all;
  if (pool.length > 1)
    return { slot, kind: "scene", id: pool[(pool.indexOf(now) + 1) % pool.length]!.id };
  return { slot, kind: "scene", id: pick(list, [now.level], s, [...others, step]) };
}

/* ── in between ────────────────────────────────────────────────────────── */

export interface Focus {
  topic: TopicId;
  why: "mistakes" | "check" | "need";
}

export function chooseFocus(
  { goal, need, level }: Pick<Situation, "goal" | "need" | "level">,
  /** What goes wrong most when they speak. */
  mistakes: TopicId | null,
  /** From the level check. */
  weak: readonly TopicId[] = [],
): Focus {
  if (mistakes) return { topic: mistakes, why: "mistakes" };
  const missed = weak.find((id) => rank(TOPIC_BY_ID.get(id)!.level) <= rank(level));
  if (missed) return { topic: missed, why: "check" };
  return { topic: listFor(goal, need).focus[level], why: "need" };
}

export const mistakesIn = (topics: readonly TopicProgress[], topic: string) =>
  topics.find((t) => t.topic === topic)?.mistakes ?? 0;

/* ── how it's shown ────────────────────────────────────────────────────── */

/** Done ones first. The real one is close: their own conversation doesn't wait any longer. */
export function inOrder<T extends { kind: Step["kind"]; done: boolean }>(
  steps: readonly T[],
  day: string,
  realDay: string | null,
): T[] {
  const close = realDay !== null && realDay >= day && realDay <= addDays(day, 2);
  const at = (step: T) => (step.done ? 0 : close && step.kind === "own" ? 1 : 2);
  return steps.toSorted((a, b) => at(a) - at(b));
}

/** "on Thursday", "on 12 January", "tomorrow" */
function onDay(day: string, realDay: string): string {
  if (realDay === day) return "today";
  if (realDay === addDays(day, 1)) return "tomorrow";
  const date = new Date(`${realDay}T12:00:00Z`);
  const say = (options: Intl.DateTimeFormatOptions) =>
    `on ${date.toLocaleDateString("en-GB", { ...options, timeZone: "UTC" })}`;
  return realDay < addDays(day, 7)
    ? say({ weekday: "long" })
    : say({ day: "numeric", month: "long" });
}

/** Why this one, in a sentence. */
export function whyOf(
  step: Step,
  steps: readonly Step[],
  { level, shift, goal }: Pick<Situation, "level" | "shift" | "goal">,
  day: string,
  realDay: string | null,
): string {
  if (step.kind === "own") {
    return realDay && realDay >= day
      ? `Before the real one ${onDay(day, realDay)}.`
      : "Tell us what's coming up, and have it here first.";
  }
  if (step.kind === "words") return "Four words from your cards that you'll need in it.";
  const scene = SCENE_BY_ID.get(step.id!);
  // Exam parts and sequels say it themselves (learning-plan-rows.ts)
  if (step.kind !== "scene" || !scene) return "";
  if (scene.english) return "They'll answer in English. You bring them back to German.";
  if (goal === "exam") return "The same skill, without a task sheet.";
  if (step.slot === "first") {
    return shift < 0 && rank(scene.level) < rank(level)
      ? "A level easier than what you understand, so the words have time to come."
      : "To get going. Something won't go to plan, but you have time.";
  }
  const first = steps.find((x) => x.slot === "first");
  const before = first?.kind === "scene" ? SCENE_BY_ID.get(first.id!)?.level : undefined;
  return rank(scene.level) > rank(before ?? level)
    ? "A little harder than the first one."
    : "About as hard, with somebody else.";
}

/** What a scene or an exam part says about itself. null: it isn't there any more. */
export function aboutStep(step: Step): {
  title: string;
  summary: string;
  level: Level;
  mode: SceneMode;
  motif: string;
  /** Why, for an exam part: what happens in it. */
  text: string;
} | null {
  if (step.kind === "scene") {
    const scene = SCENE_BY_ID.get(step.id ?? "");
    return scene ? { ...scene, text: "" } : null;
  }
  if (step.kind !== "exam") return null;
  const [examId = "", partId = ""] = step.id?.split("/") ?? [];
  const found = findPart(examId, partId);
  if (!found) return null;
  const { exam, part } = found;
  return {
    title: part.title,
    summary: exam.name,
    level: exam.level,
    mode: "in-person",
    motif: part.skill === "writing" ? "letter" : part.kind === "monologue" ? "book" : "chat",
    text: part.en,
  };
}
