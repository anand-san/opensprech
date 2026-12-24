/**
 * Puts corrections back into the sentences they were made in. A correction
 * quotes a few words. What people practise, and take along, is a whole sentence.
 */
import type { Correction } from "../api.ts";
import { wordKey } from "./text.ts";

export interface CorrectedSentence {
  wrong: string;
  right: string;
  fixes: Correction[];
}

/** Longer than this, nobody says it from memory. */
const MAX_WORDS = 14;

export interface Heard {
  corrections: Correction[];
  /** Misheard, so it was said right: nothing may teach it the way it was heard. */
  dismissed?: Correction[];
}

/** Each sentence that has mistakes in it, once, with all of them corrected. */
export function inSentences(heard: string[], review: Heard): CorrectedSentence[] {
  const { dismissed = [] } = review;
  const lines = heard.map((line) => correctedLine(line, dismissed));
  // A longer correction can quote the misheard words too
  const corrections = review.corrections
    .map((fix) => ({ ...fix, wrong: correctedLine(fix.wrong, dismissed) }))
    .filter((fix) => wordKey(fix.wrong) !== wordKey(fix.right));
  const remaining = longestFirst(corrections);
  const out: CorrectedSentence[] = [];
  for (const line of lines) {
    for (const { segment } of sentences.segment(line)) {
      const sentence = segment.trim();
      const edits = takeEdits(sentence, remaining);
      for (const { start, end, edits: inside } of stretches(sentence, edits)) {
        out.push({
          wrong: sentence.slice(start, end),
          right: corrected(sentence, start, end, inside),
          fixes: inside.flatMap((edit) => edit.fixes),
        });
      }
    }
  }
  // Not found word for word in one sentence: better a few words than nothing
  for (const fix of remaining) out.push({ wrong: fix.wrong, right: fix.right, fixes: [fix] });
  return out;
}

/** One line as it should have been. */
export function correctedLine(line: string, corrections: Correction[]): string {
  const edits = takeEdits(line, longestFirst(corrections));
  return corrected(line, 0, line.length, edits);
}

interface Edit {
  start: number;
  end: number;
  right: string;
  fixes: Correction[];
}

const sentences = new Intl.Segmenter("de", { granularity: "sentence" });

/** A shorter quote inside a longer one often describes the same mistake. */
const longestFirst = (corrections: Correction[]) =>
  new Set([...corrections].sort((a, b) => b.wrong.length - a.wrong.length));

/** Where the corrections go in this text. The ones that are used leave the set. */
function takeEdits(text: string, remaining: Set<Correction>): Edit[] {
  const edits: Edit[] = [];
  for (const fix of remaining) {
    const found = findWords(text, fix.wrong);
    if (!found) continue;
    remaining.delete(fix);
    const around = edits.find((e) => found.start < e.end && found.end > e.start);
    if (!around) {
      edits.push({ ...found, right: bare(fix.right), fixes: [fix] });
      continue;
    }
    // Inside a longer one: its correction may still have this mistake in it
    const inside = findWords(around.right, fix.wrong);
    if (inside) {
      around.right =
        around.right.slice(0, inside.start) + bare(fix.right) + around.right.slice(inside.end);
      around.fixes.push(fix);
    }
  }
  return edits.sort((a, b) => a.start - b.start);
}

const bare = (text: string) => text.trim().replace(/[.,!?;:…]+$/, "");

const wordsIn = (text: string) => [...text.matchAll(/[\p{L}\p{M}\d-]+/gu)];

function findWords(text: string, quote: string): { start: number; end: number } | null {
  const tokens = wordsIn(text);
  const wanted = wordKey(quote).split(" ");
  const at = tokens.findIndex((_, i) =>
    wanted.every((word, j) => word === wordKey(tokens[i + j]?.[0] ?? "")),
  );
  if (at < 0) return null;
  const last = tokens[at + wanted.length - 1]!;
  return { start: tokens[at]!.index, end: last.index + last[0].length };
}

/** The whole sentence, or in a long one the clause around each mistake. */
function stretches(sentence: string, edits: Edit[]) {
  if (!edits.length) return [];
  if (wordsIn(sentence).length <= MAX_WORDS) {
    return [{ start: 0, end: sentence.length, edits }];
  }
  const cut: { start: number; end: number; edits: Edit[] }[] = [];
  for (const edit of edits) {
    let start = sentence.lastIndexOf(",", edit.start) + 1;
    while (sentence[start] === " ") start++;
    const comma = sentence.indexOf(",", edit.end);
    let end = comma < 0 ? sentence.length : comma;
    if (wordsIn(sentence.slice(start, end)).length > MAX_WORDS) ({ start, end } = edit);
    const before = cut.at(-1);
    if (before && start < before.end) {
      before.end = Math.max(before.end, end);
      before.edits.push(edit);
    } else cut.push({ start, end, edits: [edit] });
  }
  return cut;
}

function corrected(text: string, from: number, to: number, edits: Edit[]): string {
  let out = "";
  let at = from;
  for (const { start, end, right } of edits) {
    out += text.slice(at, start);
    out += start === 0 ? right.charAt(0).toUpperCase() + right.slice(1) : right;
    at = end;
  }
  return out + text.slice(at, to);
}
