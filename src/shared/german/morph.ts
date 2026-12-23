/**
 * Lines up a wrong sentence with its correction, word by word, so the interface
 * can move the words that moved, swap the ones that changed, and leave the rest
 * alone. In "weil meine Heizung ist kaputt" the learner watches "ist" travel to
 * the end.
 */
import { distance, plain, words } from "./text.ts";

export interface MorphToken {
  /** Shared by the two versions of a word. */
  id: string;
  text: string;
  state: "same" | "moved" | "changed" | "removed" | "added";
}

export interface Morph {
  from: MorphToken[];
  to: MorphToken[];
}

export function morph(wrong: string, right: string): Morph {
  const a = words(wrong);
  const b = words(right);
  const partner = Array.from({ length: a.length }, () => -1); // index in b
  const taken = Array.from({ length: b.length }, () => false);

  // 1. Words that keep their order
  for (const [i, j] of commonSubsequence(a.map(plain), b.map(plain))) {
    partner[i] = j;
    taken[j] = true;
  }
  const inOrder = partner.map((j) => j !== -1);

  // 2. The same word somewhere else: it moved
  a.forEach((word, i) => {
    if (partner[i] !== -1) return;
    const j = b.findIndex((other, k) => !taken[k] && plain(other) === plain(word));
    if (j !== -1) {
      partner[i] = j;
      taken[j] = true;
    }
  });

  // 3. A different form of the word: der → dem, mein → meinem, habe → bin
  const free = () => a.map((_, i) => i).filter((i) => partner[i] === -1);
  for (const i of free()) {
    let best = -1;
    let bestScore = 0;
    b.forEach((word, j) => {
      if (taken[j]) return;
      const score = likeness(a[i]!, word) - Math.abs(i - j) * 0.03;
      if (score > bestScore) {
        best = j;
        bestScore = score;
      }
    });
    if (best !== -1 && bestScore >= 0.45) {
      partner[i] = best;
      taken[best] = true;
    }
  }
  // …or, failing that, whatever stands in the same gap between two kept words
  for (const i of free()) {
    const before = lastKept(partner, i);
    const after = nextKept(partner, i, b.length);
    const j = b.findIndex((_, k) => !taken[k] && k > before && k < after);
    if (j !== -1) {
      partner[i] = j;
      taken[j] = true;
    }
  }

  const from = a.map<MorphToken>((text, i) => {
    const j = partner[i]!;
    if (j === -1) return { id: `r${i}`, text, state: "removed" };
    const state = plain(text) === plain(b[j]!) ? (inOrder[i] ? "same" : "moved") : "changed";
    return { id: `w${j}`, text, state };
  });
  const states = new Map(from.map((token) => [token.id, token.state]));
  const to = b.map<MorphToken>((text, j) => ({
    id: `w${j}`,
    text,
    state: states.get(`w${j}`) ?? "added",
  }));
  return { from, to };
}

const ARTICLES = /^(der|die|das|den|dem|des|(ein|kein|mein|dein|sein|ihr|unser|euer)\p{L}{0,2})$/u;
const AUXILIARY = /^(bin|bist|ist|sind|seid|habe|hast|hat|haben|habt|war|hatte)$/;

function likeness(a: string, b: string): number {
  const x = plain(a);
  const y = plain(b);
  if (ARTICLES.test(x) && ARTICLES.test(y)) return 0.9;
  if (AUXILIARY.test(x) && AUXILIARY.test(y)) return 0.85;
  const longest = Math.max(x.length, y.length);
  return longest ? 1 - distance(x, y) / longest : 0;
}

function lastKept(partner: number[], i: number): number {
  for (let k = i - 1; k >= 0; k--) if (partner[k] !== -1) return partner[k]!;
  return -1;
}

function nextKept(partner: number[], i: number, end: number): number {
  for (let k = i + 1; k < partner.length; k++) if (partner[k] !== -1) return partner[k]!;
  return end;
}

function commonSubsequence(a: string[], b: string[]): [number, number][] {
  const table = Array.from({ length: a.length + 1 }, () =>
    Array.from({ length: b.length + 1 }, () => 0),
  );
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) {
      table[i]![j] =
        a[i] === b[j] ? table[i + 1]![j + 1]! + 1 : Math.max(table[i + 1]![j]!, table[i]![j + 1]!);
    }
  }
  const pairs: [number, number][] = [];
  let i = 0;
  let j = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) pairs.push([i++, j++]);
    else if (table[i + 1]![j]! >= table[i]![j + 1]!) i++;
    else j++;
  }
  return pairs;
}
