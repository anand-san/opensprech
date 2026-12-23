/**
 * German declension as code: articles, possessives, adjective endings and noun
 * forms. The drills in training/ are generated from these tables, so an answer
 * the app marks as right is right by rule, not because a model said so.
 */
export type Gender = "m" | "f" | "n";
/** Gender, or `p` for any plural. */
export type Slot = Gender | "p";
export type Case = "nom" | "akk" | "dat" | "gen";

export const ARTICLE: Record<Gender, "der" | "die" | "das"> = { m: "der", f: "die", n: "das" };

export const CASE_NAMES: Record<Case, string> = {
  nom: "Nominativ",
  akk: "Akkusativ",
  dat: "Dativ",
  gen: "Genitiv",
};

const DEFINITE: Record<Case, Record<Slot, string>> = {
  nom: { m: "der", f: "die", n: "das", p: "die" },
  akk: { m: "den", f: "die", n: "das", p: "die" },
  dat: { m: "dem", f: "der", n: "dem", p: "den" },
  gen: { m: "des", f: "der", n: "des", p: "der" },
};

/** What ein, kein, mein, unser… add in each slot. */
const EIN_ENDING: Record<Case, Record<Slot, string>> = {
  nom: { m: "", f: "e", n: "", p: "e" },
  akk: { m: "en", f: "e", n: "", p: "e" },
  dat: { m: "em", f: "er", n: "em", p: "en" },
  gen: { m: "es", f: "er", n: "es", p: "er" },
};

export function definite(kase: Case, slot: Slot): string {
  return DEFINITE[kase][slot];
}

/** `ein` in the singular. There is no plural of ein. */
export function indefinite(kase: Case, gender: Gender): string {
  return `ein${EIN_ENDING[kase][gender]}`;
}

/** kein, mein, dein, sein, ihr, unser, euer with the right ending. */
export function einWord(stem: string, kase: Case, slot: Slot): string {
  const ending = EIN_ENDING[kase][slot];
  // euer loses its second e as soon as an ending follows: eure, eurem
  if (stem === "euer" && ending) return `eur${ending}`;
  return stem + ending;
}

/** The article word before the adjective decides the adjective's ending. */
export type Determiner = "definite" | "ein" | "none";

const ADJECTIVE: Record<Determiner, Record<Case, Record<Slot, string>>> = {
  definite: {
    nom: { m: "e", f: "e", n: "e", p: "en" },
    akk: { m: "en", f: "e", n: "e", p: "en" },
    dat: { m: "en", f: "en", n: "en", p: "en" },
    gen: { m: "en", f: "en", n: "en", p: "en" },
  },
  ein: {
    nom: { m: "er", f: "e", n: "es", p: "en" },
    akk: { m: "en", f: "e", n: "es", p: "en" },
    dat: { m: "en", f: "en", n: "en", p: "en" },
    gen: { m: "en", f: "en", n: "en", p: "en" },
  },
  none: {
    nom: { m: "er", f: "e", n: "es", p: "e" },
    akk: { m: "en", f: "e", n: "es", p: "e" },
    dat: { m: "em", f: "er", n: "em", p: "en" },
    gen: { m: "en", f: "er", n: "en", p: "er" },
  },
};

export function adjectiveEnding(determiner: Determiner, kase: Case, slot: Slot): string {
  return ADJECTIVE[determiner][kase][slot];
}

/** Adjective stems that change before an ending. */
export function adjective(base: string, determiner: Determiner, kase: Case, slot: Slot): string {
  const ending = adjectiveEnding(determiner, kase, slot);
  if (base === "hoch") return `hoh${ending}`;
  // dunkel → dunkle, teuer → teure; but sauber → saubere
  if (/[^aeiou]el$/.test(base)) return `${base.slice(0, -2)}l${ending}`;
  if (/(eu|au)er$/.test(base)) return `${base.slice(0, -2)}r${ending}`;
  if (base.endsWith("e")) return base + ending.slice(1);
  return base + ending;
}

export interface Noun {
  de: string;
  g: Gender;
  /** null when the noun has no everyday plural. */
  pl: string | null;
  en: string;
  /** n-declension: the ending every form except the nominative singular takes. */
  weak?: "n" | "en";
}

/** The noun itself in a case. Its article is separate. */
export function nounForm(noun: Noun, kase: Case, plural = false): string {
  if (plural) {
    if (!noun.pl) throw new Error(`${noun.de} has no plural`);
    return kase === "dat" && !/[ns]$/.test(noun.pl) ? `${noun.pl}n` : noun.pl;
  }
  if (noun.weak) {
    if (kase === "nom") return noun.de;
    const form = noun.de + noun.weak;
    // der Name, des Namens: weak, with a genitive -s on top
    return kase === "gen" && noun.de === "Name" ? `${form}s` : form;
  }
  if (kase === "gen" && noun.g !== "f") return genitives(noun)[0]!;
  return noun.de;
}

/** Every accepted genitive singular of a strong der/das noun, the usual one first. */
export function genitives(noun: Noun): string[] {
  const { de } = noun;
  if (/(^B|b)us$/.test(de)) return [`${de}ses`]; // des Busses
  if (de.endsWith("nis")) return [`${de}ses`];
  if (/(s|ß|x|z)$/.test(de)) return [`${de}es`];
  if (de === "Chef" || de === "Schal") return [`${de}s`];
  if (de.endsWith("sch")) return [`${de}es`, `${de}s`];
  if (
    /(hof|markt|bad|trag|schrank|schirm|rad|schlag|druck|schied|spräch|schenk|urlaub|monat|sack|park|rezept|paket)$/i.test(
      de,
    )
  ) {
    return [`${de}s`, `${de}es`];
  }
  const syllables = (de.toLowerCase().match(/[aeiouyäöü]+/g) ?? []).length;
  const vowelEnd = /[aeiouäöü]$/i.test(de);
  if (syllables === 1 && !vowelEnd && !de.includes("-")) return [`${de}es`, `${de}s`];
  return [`${de}s`];
}

/** Article and noun together: ("dat", Hund) → "dem Hund". */
export function theNoun(noun: Noun, kase: Case, plural = false): string {
  return `${definite(kase, plural ? "p" : noun.g)} ${nounForm(noun, kase, plural)}`;
}

export function aNoun(noun: Noun, kase: Case): string {
  return `${indefinite(kase, noun.g)} ${nounForm(noun, kase)}`;
}
