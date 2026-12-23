/** Comparing what a learner typed or said with what was expected. */

/** Lowercase, no punctuation, single spaces. Umlauts stay. */
export function plain(text: string): string {
  return text
    .normalize("NFC")
    .toLowerCase()
    .replace(/[„“”"»«‚‘’'`.,!?;:…()[\]]/g, " ")
    .replace(/\s*[–—]\s*/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** ä → ae and so on, for people without a German keyboard. */
export function transliterate(text: string): string {
  return text
    .replace(/ä/g, "ae")
    .replace(/ö/g, "oe")
    .replace(/ü/g, "ue")
    .replace(/Ä/g, "Ae")
    .replace(/Ö/g, "Oe")
    .replace(/Ü/g, "Ue")
    .replace(/ß/g, "ss");
}

export type Verdict =
  | { correct: true; note?: "umlaut" | "capital" }
  | { correct: false; close: boolean };

/**
 * Whether an answer counts. Punctuation never matters. Spelling umlauts as ae
 * and missing capitals pass with a note, because neither can be heard.
 */
export function check(answer: string, accepted: readonly string[]): Verdict {
  const given = plain(answer);
  if (!given) return { correct: false, close: false };
  for (const option of accepted) {
    if (given === plain(option)) {
      const bare = (s: string) =>
        s
          .replace(/[.,!?;:„“”"]/g, "")
          .replace(/\s+/g, " ")
          .trim();
      return bare(answer) === bare(option) ? { correct: true } : { correct: true, note: "capital" };
    }
  }
  for (const option of accepted) {
    if (transliterate(given) === transliterate(plain(option))) {
      return { correct: true, note: "umlaut" };
    }
  }
  const close = accepted.some((option) => {
    const target = plain(option);
    return target.length > 3 && distance(given, target) <= 1;
  });
  return { correct: false, close };
}

/** Levenshtein distance. */
export function distance(a: string, b: string): number {
  let previous = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      row[j] = Math.min(
        previous[j]! + 1,
        row[j - 1]! + 1,
        previous[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
    }
    previous = row;
  }
  return previous[b.length]!;
}

export function words(text: string): string[] {
  return text.trim().split(/\s+/).filter(Boolean);
}

/** The gender a German entry carries in its article: "der Termin" → "m". */
export function genderOf(entry: string): "m" | "f" | "n" | null {
  const article = /^(der|die|das)\s+\p{Lu}/u.exec(entry)?.[1];
  return article === "der" ? "m" : article === "die" ? "f" : article === "das" ? "n" : null;
}

/** The key that makes "Der Termin." and "der termin" the same card. */
export function wordKey(entry: string): string {
  return plain(entry);
}

/** How much of `target` was heard, word by word, for speaking checks. */
export function matchSpoken(target: string, heard: string): { word: string; ok: boolean }[] {
  const wanted = words(target);
  const got = words(plain(heard));
  // Longest common subsequence, tolerant of one letter in longer words
  const same = (a: string, b: string) => {
    const x = plain(a);
    return x === b || (x.length > 5 && distance(x, b) <= 1 && x.slice(-2) === b.slice(-2));
  };
  const n = wanted.length;
  const m = got.length;
  const table = Array.from({ length: n + 1 }, () => Array.from({ length: m + 1 }, () => 0));
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      table[i]![j] = same(wanted[i]!, got[j]!)
        ? table[i + 1]![j + 1]! + 1
        : Math.max(table[i + 1]![j]!, table[i]![j + 1]!);
    }
  }
  const result = wanted.map((word) => ({ word, ok: false }));
  const extras: { at: number; word: string }[] = [];
  let i = 0;
  let j = 0;
  while (j < m) {
    if (i < n && same(wanted[i]!, got[j]!)) {
      result[i]!.ok = true;
      i++;
      j++;
    } else if (i < n && table[i + 1]![j]! >= table[i]![j + 1]!) i++;
    else {
      const word = got[j]!;
      if (word !== got[j - 1] && !/^(äh|ähm|hm)$/.test(word)) extras.push({ at: i, word });
      j++;
    }
  }
  // For a replacement, show the word to say. For an insertion, show what to leave out.
  if (result.every((r) => r.ok || !plain(r.word))) {
    for (const { at, word } of extras.reverse()) result.splice(at, 0, { word, ok: false });
  }
  // A dash or a lone quote is not a word anybody can say
  return result.map((r) => (plain(r.word) ? r : { ...r, ok: true }));
}
