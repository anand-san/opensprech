/**
 * Verb forms. Regular verbs are built from the infinitive; irregular ones only
 * store what the rules can't derive.
 */
export type Person = "ich" | "du" | "er" | "wir" | "ihr" | "sie";
export const PERSONS: Person[] = ["ich", "du", "er", "wir", "ihr", "sie"];

export interface Verb {
  inf: string;
  en: string;
  /** Partizip II. */
  pp: string;
  aux: "haben" | "sein";
  /** du/er stem when the vowel changes: fahren → "fähr". */
  stem2?: string;
  /** Separable prefix: aufstehen → "auf". */
  sep?: string;
  /** Something that naturally goes with the verb, for sentences: "nach Berlin". */
  with?: string;
  /** Verbs whose present tense follows no rule. */
  present?: Record<Person, string>;
}

const FULL: Record<string, Record<Person, string>> = {
  sein: { ich: "bin", du: "bist", er: "ist", wir: "sind", ihr: "seid", sie: "sind" },
  haben: { ich: "habe", du: "hast", er: "hat", wir: "haben", ihr: "habt", sie: "haben" },
  werden: { ich: "werde", du: "wirst", er: "wird", wir: "werden", ihr: "werdet", sie: "werden" },
  wissen: { ich: "weiß", du: "weißt", er: "weiß", wir: "wissen", ihr: "wisst", sie: "wissen" },
  können: { ich: "kann", du: "kannst", er: "kann", wir: "können", ihr: "könnt", sie: "können" },
  müssen: { ich: "muss", du: "musst", er: "muss", wir: "müssen", ihr: "müsst", sie: "müssen" },
  wollen: { ich: "will", du: "willst", er: "will", wir: "wollen", ihr: "wollt", sie: "wollen" },
  dürfen: { ich: "darf", du: "darfst", er: "darf", wir: "dürfen", ihr: "dürft", sie: "dürfen" },
  sollen: { ich: "soll", du: "sollst", er: "soll", wir: "sollen", ihr: "sollt", sie: "sollen" },
  mögen: { ich: "mag", du: "magst", er: "mag", wir: "mögen", ihr: "mögt", sie: "mögen" },
  tun: { ich: "tue", du: "tust", er: "tut", wir: "tun", ihr: "tut", sie: "tun" },
};

/** The conjugated part and, for separable verbs, the prefix that goes to the end. */
export function present(verb: Verb, person: Person): { form: string; prefix: string } {
  const prefix = verb.sep ?? "";
  const base = prefix ? verb.inf.slice(prefix.length) : verb.inf;
  const full = verb.present ?? FULL[base];
  if (full) return { form: full[person], prefix };

  const infStem = base.endsWith("en") ? base.slice(0, -2) : base.slice(0, -1);
  const eln = base.endsWith("eln");
  if (person === "wir" || person === "sie") return { form: base, prefix };
  if (person === "ich") {
    // sammeln → ich sammle
    return { form: eln ? `${infStem.slice(0, -2)}le` : `${infStem}e`, prefix };
  }
  const changed = verb.stem2 !== undefined && person !== "ihr";
  const stem = changed ? verb.stem2! : infStem;
  // arbeiten → arbeitest, öffnen → öffnet, rechnen → rechnet; not after a vowel change: hältst, lädt
  const linking =
    !changed && (/[dt]$/.test(stem) || /([^aeiouäöürlhmn]|ch)[mn]$/.test(stem)) ? "e" : "";
  if (person === "du") {
    const s = !linking && /(s|ß|x|z)$/.test(stem) ? "t" : "st";
    return { form: stem + linking + s, prefix };
  }
  const t = changed && stem.endsWith("t") ? "" : "t";
  return { form: stem + linking + t, prefix };
}

export function auxiliary(aux: "haben" | "sein", person: Person): string {
  return FULL[aux]![person];
}
