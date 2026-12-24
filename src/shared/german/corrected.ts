/**
 * Puts corrections back into the sentences they were made in. A correction
 * quotes a few words. What people practise, and take along, is a whole sentence.
 */
import type { Correction, Review } from "../api.ts";
import { wordKey, words } from "./text.ts";

export interface CorrectedSentence {
  wrong: string;
  right: string;
  fixes: Correction[];
}

/** Longer than this, nobody says it from memory. */
const MAX_WORDS = 14;

export interface Heard extends Pick<Review, "corrections" | "recast"> {
  /** Misheard, so it was said right: nothing may teach it the way it was heard. */
  dismissed?: Correction[];
  /** Nobody knows what was said there: nothing may teach it at all. */
  misheard?: { heard: string }[];
}

/** Each sentence that has mistakes in it, once, with all of them corrected. */
export function inSentences(heard: string[], review: Heard): CorrectedSentence[] {
  const { dismissed = [], misheard = [], recast = [] } = review;
  const lines = heard.map((line) => correctedLine(line, dismissed));
  // A longer correction can quote the misheard words too
  const corrections = review.corrections
    .map((fix) => ({ ...fix, wrong: correctedLine(fix.wrong, dismissed) }))
    .filter((fix) => wordKey(fix.wrong) !== wordKey(fix.right));
  const remaining = longestFirst(corrections);
  const out: CorrectedSentence[] = [];
  for (const line of lines) {
    for (const { sentence, unclear } of sentencesIn(line, misheard)) {
      const edits = takeEdits(sentence, remaining);
      for (const { start, end, edits: inside } of stretches(sentence, edits, unclear)) {
        const right = corrected(sentence, start, end, inside);
        const again = recast.find(({ from }) => wordKey(from) === wordKey(right));
        if (again?.to !== null) {
          out.push({
            wrong: sentence.slice(start, end),
            right: again?.to ?? right,
            fixes: inside.flatMap((edit) => edit.fixes),
          });
          continue;
        }
        // The sentence isn't right, but each correction by itself was checked
        for (const edit of inside) {
          if (wordKey(edit.right) === wordKey(right)) continue;
          const { start, end, fixes } = edit;
          const wrong = sentence.slice(start, end);
          out.push({ wrong, right: corrected(sentence, start, end, [edit]), fixes });
        }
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

/** The first thing they said that's more than a hello. */
export const openingOf = (said: string[]) => said.find((line) => words(line).length >= 4) ?? "";

/** One line as it should have been, without the sentences that nobody understood or that still aren't right. */
export function saidRight(line: string, review: Heard): string {
  const { corrections, dismissed = [], misheard = [], recast = [] } = review;
  return sentencesIn(correctedLine(line, [...corrections, ...dismissed]), misheard)
    .filter(({ unclear }) => !unclear.length)
    .flatMap(({ sentence }) => {
      let right = sentence;
      for (const { from, to } of recast) {
        const found = findWords(right, from);
        if (!found) continue;
        if (to === null) return [];
        right = right.slice(0, found.start) + bare(to) + right.slice(found.end);
      }
      return right;
    })
    .join(" ");
}

/** Whether a correction is only about words that were misheard. */
export function isAbout(fix: { wrong: string }, heard: string, lines: string[]): boolean {
  const places = lines.flatMap((line) => {
    const at = findWords(line, fix.wrong);
    if (!at) return [];
    const unclear = findWords(line, heard);
    return [Boolean(unclear && overlap(at, unclear))];
  });
  return places.length > 0 && places.every(Boolean);
}

/** The sentence they were heard in, to show it. */
export function sentenceAround(lines: string[], heard: string): string {
  for (const line of lines) {
    const inside = sentencesIn(line, [{ heard }]).filter(({ unclear }) => unclear.length);
    if (inside.length) return inside.map(({ sentence }) => sentence).join(" ");
  }
  return heard;
}

interface Span {
  start: number;
  end: number;
}

interface Edit extends Span {
  right: string;
  fixes: Correction[];
}

const overlap = (a: Span, b: Span) => a.start < b.end && a.end > b.start;

const sentences = new Intl.Segmenter("de", { granularity: "sentence" });

/** The sentences of a line, and where in them something was misheard. */
export function sentencesIn(line: string, misheard: { heard: string }[]) {
  const spans = misheard.flatMap(({ heard }) => findWords(line, heard) ?? []);
  return [...sentences.segment(line)].map(({ segment, index }) => {
    const sentence = segment.trim();
    const from = index + segment.indexOf(sentence);
    const unclear = spans
      .map(({ start, end }) => ({ start: start - from, end: end - from }))
      .filter((span) => overlap(span, { start: 0, end: sentence.length }));
    return { sentence, unclear };
  });
}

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
    const around = edits.find((edit) => overlap(found, edit));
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

function findWords(text: string, quote: string): Span | null {
  const tokens = wordsIn(text);
  const wanted = wordKey(quote).split(" ");
  const at = tokens.findIndex((_, i) =>
    wanted.every((word, j) => word === wordKey(tokens[i + j]?.[0] ?? "")),
  );
  if (at < 0) return null;
  const last = tokens[at + wanted.length - 1]!;
  return { start: tokens[at]!.index, end: last.index + last[0].length };
}

/** The whole sentence, or in a long or partly misheard one the clause around each mistake. */
function stretches(sentence: string, edits: Edit[], unclear: Span[]) {
  if (!edits.length) return [];
  if (!unclear.length && wordsIn(sentence).length <= MAX_WORDS) {
    return [{ start: 0, end: sentence.length, edits }];
  }
  const cut: (Span & { edits: Edit[] })[] = [];
  for (const edit of edits) {
    let start = sentence.lastIndexOf(",", edit.start) + 1;
    while (sentence[start] === " ") start++;
    const comma = sentence.indexOf(",", edit.end);
    let end = comma < 0 ? sentence.length : comma;
    if (
      wordsIn(sentence.slice(start, end)).length > MAX_WORDS ||
      unclear.some((span) => overlap(span, { start, end }))
    )
      ({ start, end } = edit);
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
