import type { Briefing, Level, SceneMode } from "@/shared/api.ts";
import type { Exam, ExamPart, ExamPrompt } from "@/shared/content/exams.ts";

import { OPENERS } from "../content/openers.ts";
import list from "../content/scenes.json";

export interface Scene {
  id: string;
  level: Level;
  motif: string;
  category: string;
  mode: SceneMode;
  title: string;
  summary: string;
  place: string;
  register: "du" | "Sie";
  character: {
    role: string;
    gender: "male" | "female" | "any";
    ageRange: [number, number];
    moods: string[];
  };
  /** Written from the learner's side: "du" is the learner. "{Er|Sie}" is the character, once it's clear who that is, "{schatz}" and "[er|sie]" the learner's partner. */
  goal: string;
  complication: string;
  /** Where something is sold: all there is, with prices. Without it they said yes one moment and no the next. */
  stock?: string;
  learnerSituation: string;
  mission: string | null;
  keyVocab: string[];
  /** What the words above mean, in English. */
  glosses?: Record<string, string>;
  /** partner: always the same person, theirs. date: somebody they're only getting to know. */
  bond?: "partner" | "date";
  /** What people say at the end here, when it isn't "Tschüss". saysGoodbye() has to know it. */
  bye?: string;
  /** They speak English to you, from the start or soon after. Asking for German is enough, unless "until" wants more. */
  english?: { starts: boolean; until?: string };
  /** First and last day ("12-26") of the time of year it belongs to. */
  season?: [string, string];
  /** The conversation this one goes on from (lib/sequels.ts). */
  after?: string;
  /** What was said the last time, when that was a real conversation and not one of ours. */
  recap?: string;
  /** Exam parts only. */
  exam?: Briefing["exam"];
  partner?: string;
}

/** The theme about life with a partner. */
export const LOVE = "Liebe & Beziehung";

export const SCENES = list as unknown as Scene[];
export const SCENE_BY_ID = new Map(SCENES.map((scene) => [scene.id, scene]));

/** Nobody plans a barbecue in December. Scenes that belong to no season always fit. */
export function inSeason({ season }: Pick<Scene, "season">, day: string): boolean {
  const today = day.slice(5);
  return !season || (season[0] <= today && today <= season[1]);
}

export function briefingOf(scene: Scene): Briefing {
  return {
    title: scene.title,
    place: scene.place,
    mode: scene.mode,
    motif: scene.motif,
    level: scene.level,
    register: scene.register,
    ...(scene.category === LOVE && { atHome: true as const }),
    situation: scene.learnerSituation,
    mission: scene.mission ?? (scene.exam ? null : scene.summary),
    keyVocab: scene.keyVocab,
    ...(scene.glosses && { glosses: scene.glosses }),
    ...(OPENERS[scene.id] && { openers: OPENERS[scene.id] }),
    ...(scene.exam && { exam: scene.exam }),
  };
}

/** An exam part played as a conversation. */
export function examScene(exam: Exam, part: ExamPart, prompt: ExamPrompt): Scene {
  const formal = /siez/i.test(part.partner ?? "");
  return {
    id: `${exam.id}:${part.id}:${prompt.id}`,
    level: exam.level,
    motif: part.kind === "monologue" ? "book" : "chat",
    category: "Prüfung",
    mode: "in-person",
    title: prompt.title,
    summary: part.en,
    place: `Prüfungsraum, ${exam.name}`,
    register: formal ? "Sie" : "du",
    character: {
      role: part.kind === "monologue" ? "Prüfer" : "Prüfungspartner",
      gender: "any",
      ageRange: part.kind === "monologue" ? [38, 62] : [22, 45],
      moods: ["freundlich"],
    },
    goal: prompt.task,
    complication: "",
    learnerSituation: prompt.task,
    mission: null,
    keyVocab: [],
    partner: part.partner ?? "",
    exam: {
      examId: exam.id,
      partId: part.id,
      promptId: prompt.id,
      task: prompt.task,
      points: prompt.points,
      minutes: part.minutes,
      kind: part.kind === "monologue" ? "monologue" : "dialogue",
    },
  };
}
