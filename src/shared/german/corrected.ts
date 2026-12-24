/**
 * Puts corrections back into the sentences they were made in. A correction
 * quotes a few words. What people practise, and take along, is a whole sentence.
 */
import type { Correction, GotRight, Review } from "../api.ts";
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
  // A longer correction can quote the misheard words too
  const corrections = review.corrections
    .map((fix) => ({ ...fix, wrong: correctedLine(fix.wrong, dismissed) }))
    .filter((fix) => wordKey(fix.wrong) !== wordKey(fix.right));
  const remaining = longestFirst(corrections);
  const out: CorrectedSentence[] = [];
  for (const line of heard) {
    for (const { sentence, unclear } of sentencesIn(line, misheard, dismissed)) {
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

/** The sentences of a line as they should have been, without the ones that nobody understood. */
export function clearSentences(line: string, review: Heard) {
  const { corrections, dismissed = [], misheard = [] } = review;
  return sentencesIn(line, misheard, [...corrections, ...dismissed])
    .filter(({ unclear }) => !unclear.length)
    .map(({ sentence, fixes }) => ({ right: sentence, fixes }));
}

/**
 * What was wrong in an earlier conversation and is right in this one, the same
 * words in a sentence without mistakes. Only what's certain: better no praise
 * than praise for something they still get wrong. The latest one counts.
 */
export function gotRight(said: string[], review: Review, earlier: Earlier): GotRight | null {
  if (review.checkFailed !== false) return null;
  const clean = said
    .flatMap((line) => clearSentences(line, review))
    .filter(({ fixes }) => !fixes.length)
    .map(({ right }) => right)
    // The same mistake twice is only corrected once
    .filter((sentence) => !review.corrections.some(({ wrong }) => findWords(sentence, wrong)))
    .filter((sentence) => !review.recast?.some(({ from }) => wordKey(from) === wordKey(sentence)));
  return sameWords(said, clean, earlier) ?? sameRule(review, clean, earlier);
}

type Earlier = { at: string; corrections: Correction[] }[];

function sameWords(said: string[], clean: string[], earlier: Earlier): GotRight | null {
  for (const { at, corrections } of earlier) {
    for (const { wrong, right } of corrections) {
      // Two words can be right by accident
      if (wordsIn(right).length < 3 || wordKey(wrong) === wordKey(right)) continue;
      if (said.some((line) => findWords(line, wrong))) continue;
      const now = clean.find((sentence) => findWords(sentence, right));
      if (!now) continue;
      return { at, wrong, now: wordsIn(now).length > MAX_WORDS ? bare(right) : now };
    }
  }
  return null;
}

const VERBS =
  "bin bist ist sind seid war waren habe hast hat haben hatte hatten muss musst müssen kann kannst können konnte will willst wollen wollte soll sollst sollen darf darfst dürfen möchte möchten werde wirst wird werden wurde".split(
    " ",
  );

/**
 * "weil ich muss arbeiten" on Tuesday, and today every weil has its verb at the
 * end. Counts only clauses that end in a verb we know, and have none before it.
 */
function sameRule(review: Review, clean: string[], earlier: Earlier): GotRight | null {
  const { corrections: wrongNow, dismissed = [], misheard = [] } = review;
  // Also where a word was misheard: the verb may have been wrong all the same
  const doubtful = [...wrongNow, ...dismissed, ...misheard.flatMap((m) => m.corrections)];
  if (doubtful.some(({ topic }) => topic === "verb-last")) return null;
  for (const { at, corrections } of earlier) {
    for (const { wrong, topic } of corrections) {
      const word = /\b(weil|dass|wenn|ob|obwohl)\b/i.exec(wrong)?.[0].toLowerCase();
      if (topic !== "verb-last" || !word) continue;
      const right = clean.flatMap((sentence) =>
        sentence
          .split(/[,.;:!?]/)
          .map((clause) => clause.trim())
          .filter((clause) => {
            const [first, ...rest] = wordKey(clause).split(" ");
            return (
              first === word &&
              rest.length >= 3 &&
              VERBS.includes(rest.at(-1)!) &&
              // "gehen will", "haben will", but not "will haben"
              !rest
                .slice(0, -1)
                .some(
                  (other, i) =>
                    VERBS.includes(other) &&
                    !(i === rest.length - 2 && /^(haben|werden)$/.test(other)),
                )
            );
          })
          .map((clause) => (wordsIn(sentence).length > MAX_WORDS ? clause : sentence)),
      );
      if (right.length >= 2) return { at, wrong, now: right[0]!, times: right.length };
    }
  }
  return null;
}

/** One line as it should have been. What still isn't right is left out too. */
export function saidRight(line: string, review: Heard): string {
  return clearSentences(line, review)
    .flatMap(({ right }) => {
      const again = review.recast?.find(({ from }) => wordKey(from) === wordKey(right));
      return again ? (again.to ?? []) : right;
    })
    .join(" ");
}

/** Whether a correction is only about words that were misheard. */
export function isAbout(fix: { wrong: string }, heard: string, lines: string[]): boolean {
  const places = lines.flatMap((line) => {
    const unclear = findAll(line, heard);
    return findAll(line, fix.wrong).map((at) => unclear.some((span) => overlap(at, span)));
  });
  return places.length > 0 && places.every(Boolean);
}

/** The sentence they were heard in, to show it. If there are several, the one with the mistake. */
export function sentenceAround(
  lines: string[],
  place: { heard: string; corrections: { wrong: string }[] },
): string {
  const heard = place.corrections[0]?.wrong ?? place.heard;
  for (const line of lines) {
    const inside = sentencesIn(line, [{ heard }]).filter(({ unclear }) => unclear.length);
    if (inside.length) return inside.map(({ sentence }) => sentence).join(" ");
  }
  return place.heard;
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

/** The sentences of a line with these corrections in it, and where in them something was misheard. */
function sentencesIn(line: string, misheard: { heard: string }[], fixes: Correction[] = []) {
  const edits = takeEdits(line, longestFirst(fixes));
  const text = corrected(line, 0, line.length, edits);
  // Looked for in what was heard: a correction may have changed some of these words
  const spans = misheard
    .flatMap(({ heard }) => findAll(line, heard))
    .map((span) => moved(span, edits));
  return [...sentences.segment(text)].map(({ segment, index }) => {
    const sentence = segment.trim();
    const from = index + segment.indexOf(sentence);
    const here = { start: from, end: from + sentence.length };
    return {
      sentence,
      unclear: spans
        .filter((span) => overlap(span, here))
        .map(({ start, end }) => ({ start: start - from, end: end - from })),
      fixes: edits.filter((edit) => overlap(moved(edit, edits), here)).flatMap((e) => e.fixes),
    };
  });
}

/** Where a place is once these edits are made. An edit that touches it becomes part of it. */
function moved(place: Span, edits: Edit[]): Span {
  const all = [place, ...edits.filter((edit) => overlap(place, edit))];
  const shift = (at: number) =>
    edits
      .filter(({ end }) => end <= at)
      .reduce((sum, { start, end, right }) => sum + right.length - (end - start), at);
  return {
    start: shift(Math.min(...all.map(({ start }) => start))),
    end: shift(Math.max(...all.map(({ end }) => end))),
  };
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

const findWords = (text: string, quote: string): Span | undefined => findAll(text, quote)[0];

function findAll(text: string, quote: string): Span[] {
  const tokens = wordsIn(text);
  const wanted = wordKey(quote).split(" ");
  return tokens.flatMap((first, i) => {
    const last = tokens[i + wanted.length - 1];
    if (!last || wanted.some((word, j) => word !== wordKey(tokens[i + j]![0]))) return [];
    return { start: first.index, end: last.index + last[0].length };
  });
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
