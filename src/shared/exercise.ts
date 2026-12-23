/** The exercises every practice session is made of, and how answers are graded. */
import { check, plain, words, type Verdict } from "./german/text.ts";
import type { Gender } from "./german/decline.ts";

interface Base {
  /** Grammar topic it trains (src/shared/content/topics.ts). */
  topic: string;
  /** Why the answer is right, in a sentence or two. */
  why?: string;
  /** What the sentence means. */
  en?: string;
}

/** `sentence` holds one or more gaps, written ___. */
export interface ChoiceExercise extends Base {
  type: "choice";
  sentence: string;
  options: string[];
  answer: string;
}

export interface GapExercise extends Base {
  type: "gap";
  sentence: string;
  /** One list of accepted answers per gap. */
  answers: string[][];
  /** The word to put into the right form, such as "(der Hund)". */
  hint?: string;
}

export interface OrderExercise extends Base {
  type: "order";
  /** The sentence in the right order. */
  answer: string;
  /** Other orders that are also right. */
  also?: string[];
}

export interface GenderExercise extends Base {
  type: "gender";
  noun: string;
  gender: Gender;
  plural: string | null;
}

/** A sentence with a mistake in it, to be written correctly. */
export interface FixExercise extends Base {
  type: "fix";
  wrong: string;
  answers: string[];
}

/** Say it or type it in German. */
export interface TranslateExercise extends Base {
  type: "translate";
  prompt: string;
  answers: string[];
}

/** Heard, not shown. */
export interface DictationExercise extends Base {
  type: "dictation";
  text: string;
  /** Other spellings, such as digits for a number. */
  also?: string[];
}

export type Exercise =
  | ChoiceExercise
  | GapExercise
  | OrderExercise
  | GenderExercise
  | FixExercise
  | TranslateExercise
  | DictationExercise;

export const GAP = "___";

export function gapCount(sentence: string): number {
  return sentence.split(GAP).length - 1;
}

/** The sentence with its gaps filled. */
export function fill(sentence: string, parts: readonly string[]): string {
  let i = 0;
  const text = sentence.replaceAll(GAP, () => parts[i++] ?? GAP);
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** What the learner should end up with, as one string. */
export function solution(exercise: Exercise): string {
  switch (exercise.type) {
    case "choice":
      return fill(exercise.sentence, exercise.answer.split(" … "));
    case "gap":
      return fill(
        exercise.sentence,
        exercise.answers.map((a) => a[0] ?? ""),
      );
    case "order":
      return exercise.answer;
    case "gender":
      return `${{ m: "der", f: "die", n: "das" }[exercise.gender]} ${exercise.noun}`;
    case "fix":
    case "translate":
      return exercise.answers[0] ?? "";
    case "dictation":
      return exercise.text;
  }
}

/** Grade an answer. Gaps are given in order; everything else is one string. */
export function grade(exercise: Exercise, given: string | readonly string[]): Verdict {
  const text = typeof given === "string" ? given : given.join(" ");
  switch (exercise.type) {
    case "choice":
      return text === exercise.answer ? { correct: true } : { correct: false, close: false };
    case "gender":
      return text === exercise.gender ? { correct: true } : { correct: false, close: false };
    case "gap": {
      const parts = typeof given === "string" ? [given] : given;
      const verdicts = exercise.answers.map((accepted, i) => check(parts[i] ?? "", accepted));
      const wrong = verdicts.filter((v) => !v.correct);
      if (wrong.length) {
        return { correct: false, close: wrong.every((v) => !v.correct && v.close) };
      }
      const noted = verdicts.find((v) => v.correct && v.note);
      return noted ?? { correct: true };
    }
    case "order":
      return check(text, [exercise.answer, ...(exercise.also ?? [])]);
    case "fix":
    case "translate":
      return check(text, exercise.answers);
    case "dictation":
      return check(text, [exercise.text, ...(exercise.also ?? [])]);
  }
}

/** The pieces of an `order` exercise: words, with commas kept on the word before. */
export function pieces(answer: string): string[] {
  const list = words(answer.replace(/[.!?]$/, ""));
  // The first word loses its capital unless it is a noun, or it would give the start away
  return list.map((word, i) => (i === 0 && !KEEPS_CAPITAL.has(word) ? lowerFirst(word) : word));
}

const lowerFirst = (word: string) => word.charAt(0).toLowerCase() + word.slice(1);

/** Sentence starts in the content that are names or nouns. */
const KEEPS_CAPITAL = new Set(["Sie", "Ihnen", "Anna", "Tom", "Paul", "Deutsch", "Kaffee", "Herr"]);

export function sameAnswer(a: string, b: string): boolean {
  return plain(a) === plain(b);
}
