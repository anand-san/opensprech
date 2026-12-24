/**
 * Makes exercises from the grammar tables, so a topic never runs out and every
 * answer is right by rule. Each generator pairs verbs only with nouns they make
 * sense with. Same random source, same exercise.
 */
import type { TopicId } from "../content/topics.ts";
import type { Exercise } from "../exercise.ts";
import { auxiliary, type Person, present, type Verb } from "../german/conjugate.ts";
import {
  adjective,
  ARTICLE,
  type Case,
  definite,
  einWord,
  type Gender,
  genitives,
  indefinite,
  nounForm,
} from "../german/decline.ts";
import { genderClue, type LexNoun, NOUNS, nounsOf, type Theme } from "../german/nouns.ts";
import { VERBS } from "../german/verbs.ts";
import { pick, type Random, shuffle } from "../random.ts";

type Generator = (random: Random) => Exercise;

const upper = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
const the = (noun: LexNoun) => `${ARTICLE[noun.g]} ${noun.de}`;
const others = (answer: string, options: readonly string[]) => [
  answer,
  ...options.filter((o) => o !== answer),
];

const CASE_RULE: Record<"akk" | "dat" | "gen", Record<Gender, string>> = {
  akk: {
    m: "der becomes den",
    f: "die stays die",
    n: "das stays das",
  },
  dat: {
    m: "der becomes dem",
    f: "die becomes der",
    n: "das becomes dem",
  },
  gen: {
    m: "der becomes des",
    f: "die becomes der",
    n: "das becomes des",
  },
};

/* ── gender and plural ─────────────────────────────────────────────────── */

const gender: Generator = (random) => {
  const noun = pick(NOUNS, random);
  const why = genderClue(noun);
  return {
    type: "gender",
    topic: "gender",
    noun: noun.de,
    gender: noun.g,
    plural: noun.pl,
    en: noun.en,
    ...(why && { why }),
  };
};

const plural: Generator = (random) => {
  const noun = pick(
    NOUNS.filter((n) => n.pl && n.theme !== "abstract" && n.theme !== "drink"),
    random,
  );
  const count = pick(["zwei", "drei", "vier", "viele"], random);
  return {
    type: "gap",
    topic: "plural",
    sentence: `${count} ___`,
    answers: [[noun.pl!, ...noun.otherPlurals]],
    hint: the(noun),
    why: `${the(noun)}, die ${[noun.pl, ...noun.otherPlurals].join(" or ")}.`,
    en: noun.en,
  };
};

/* ── accusative, dative, genitive ──────────────────────────────────────── */

interface Frame {
  text: string;
  themes: Theme[];
  /** Why this case: the verb or preposition behind it. */
  because: string;
  /** Sounds odd with ein: "Hast du einen Schlüssel gesehen?" */
  definiteOnly?: true;
  only?: string[];
}

/** People there is only one of: "mit einer Mutter" is right but nobody says it. */
const FAMILY = ["Vater", "Mutter", "Bruder", "Schwester"];
const ONLY_ONE = new Set(["Chef", "Chefin", "Vermieter"]);

const AKK: Frame[] = [
  {
    text: "Ich kaufe ___ {n}.",
    themes: ["clothing", "furniture"],
    because: "It's the object of kaufen",
  },
  {
    text: "Hast du ___ {n} gesehen?",
    themes: ["object", "person"],
    because: "It's the object of sehen",
    definiteOnly: true,
  },
  {
    text: "Ich suche ___ {n}.",
    themes: ["object", "clothing", "place"],
    because: "It's the object of suchen",
  },
  {
    text: "Wir brauchen ___ {n}.",
    themes: ["furniture", "object", "appliance"],
    because: "It's the object of brauchen",
  },
  {
    text: "Ich finde ___ {n} schön.",
    themes: ["clothing", "furniture", "place"],
    because: "It's the object of finden",
    definiteOnly: true,
  },
  {
    text: "Bringen Sie bitte ___ {n} mit.",
    themes: ["paper"],
    because: "It's the object of mitbringen",
  },
  {
    text: "Ich habe ___ {n} vergessen.",
    themes: ["object", "paper"],
    because: "It's the object of vergessen",
  },
  {
    text: "Ohne ___ {n} gehe ich nicht.",
    themes: ["clothing", "object"],
    because: "ohne takes the accusative",
    only: ["Schlüssel", "Handy", "Brille", "Regenschirm", "Tasche", "Jacke", "Mantel"],
  },
  { text: "Das ist für ___ {n}.", themes: ["person"], because: "für takes the accusative" },
];

const DAT: Frame[] = [
  {
    text: "Ich fahre mit ___ {n}.",
    themes: ["vehicle"],
    because: "mit takes the dative",
    definiteOnly: true,
  },
  { text: "Ich helfe ___ {n}.", themes: ["person"], because: "helfen takes the dative" },
  { text: "Ich spreche mit ___ {n}.", themes: ["person"], because: "mit takes the dative" },
  { text: "Das Buch gehört ___ {n}.", themes: ["person"], because: "gehören takes the dative" },
  {
    text: "Ich danke ___ {n}.",
    themes: ["person"],
    because: "danken takes the dative",
    definiteOnly: true,
  },
  { text: "Der Brief ist von ___ {n}.", themes: ["person"], because: "von takes the dative" },
  {
    text: "Was machst du mit ___ {n}?",
    themes: ["object", "clothing", "appliance"],
    because: "mit takes the dative",
    definiteOnly: true,
  },
];

const GEN: Frame[] = [
  { text: "Wegen ___ {n} rufe ich an.", themes: ["paper"], because: "wegen takes the genitive" },
  {
    text: "Die Farbe ___ {n} gefällt mir.",
    themes: ["clothing", "furniture"],
    because: "It says whose colour it is",
  },
  {
    text: "Der Name ___ {n} fällt mir nicht ein.",
    themes: ["person"],
    because: "It says whose name it is",
  },
  {
    text: "Der Eingang ___ {n} ist links.",
    themes: ["place"],
    because: "It says which building's entrance",
  },
];

function articleExercise(topic: TopicId, kase: "akk" | "dat", frames: Frame[]): Generator {
  return (random) => {
    const frame = pick(frames, random);
    // The accusative only shows on der nouns, so they come up more often
    const pool = nounsOf(...frame.themes).filter(
      (n) =>
        !FAMILY.includes(n.de) &&
        n.de !== "Schuh" &&
        n.de !== "Stadt" &&
        (!frame.only || frame.only.includes(n.de)),
    );
    const masculine = pool.filter((n) => n.g === "m");
    const noun = pick(kase === "akk" && random() < 0.5 ? masculine : pool, random);
    const indefinitely = !frame.definiteOnly && !ONLY_ONE.has(noun.de) && random() < 0.6;
    const answer = indefinitely ? indefinite(kase, noun.g) : definite(kase, noun.g);
    const options = indefinitely
      ? ["ein", "eine", "einen", "einem", "einer"]
      : ["der", "die", "das", "den", "dem"];
    // "die Schlüssel" and "den Kollegen" can also be plural.
    const pluralArticle =
      noun.pl && nounForm(noun, kase, true) === nounForm(noun, kase) ? definite(kase, "p") : null;
    const wrong = shuffle(
      options.filter((o) => o !== answer && o !== pluralArticle),
      random,
    ).slice(0, 3);
    // Offer the nominative too: it is the mistake people actually make
    const nominative = indefinitely ? indefinite("nom", noun.g) : ARTICLE[noun.g];
    if (nominative !== answer && !wrong.includes(nominative)) wrong[0] = nominative;
    return {
      type: "choice",
      topic,
      sentence: fillNoun(frame.text, nounForm(noun, kase)),
      options: shuffle([answer, ...wrong], random),
      answer,
      why: `${frame.because}. ${upper(the(noun))}: ${CASE_RULE[kase][noun.g]}${indefinitely ? `, so ${answer}` : ""}.`,
    };
  };
}

const fillNoun = (text: string, noun: string) => text.replace("{n}", noun);

const genitive: Generator = (random) => {
  const frame = pick(GEN, random);
  const noun = pick(
    nounsOf(...frame.themes).filter((n) => n.de !== "Stadt" && !FAMILY.includes(n.de)),
    random,
  );
  const nouns = noun.weak || noun.g === "f" ? [nounForm(noun, "gen")] : genitives(noun);
  // Both are right: des Nachbarn, des Nachbars
  if (noun.de === "Nachbar") nouns.push("Nachbars");
  return {
    type: "gap",
    topic: "genitive",
    sentence: frame.text.replace("{n}", "___"),
    // "Wegen einer Rechnung" is just as right. The other sentences are about a certain one
    answers: [
      frame.text.startsWith("Wegen")
        ? [definite("gen", noun.g), indefinite("gen", noun.g)]
        : [definite("gen", noun.g)],
      nouns,
    ],
    hint: the(noun),
    why: `${frame.because}. ${upper(the(noun))}: ${CASE_RULE.gen[noun.g]}${noun.g === "f" ? "" : `, and the noun takes an ending: ${nouns[0]}`}.`,
  };
};

const nDeclension: Generator = (random) => {
  const noun = pick(
    NOUNS.filter((n) => n.weak),
    random,
  );
  const [sentence, kase] = pick(
    [
      ["Ich habe den ___ angerufen.", "akk"],
      ["Ich spreche mit dem ___.", "dat"],
      ["Ich kenne einen ___ aus Hamburg.", "akk"],
      ["Das gehört meinem ___.", "dat"],
    ] as [string, Case][],
    random,
  );
  return {
    type: "gap",
    topic: "n-declension",
    sentence,
    answers: [[nounForm(noun, kase)]],
    hint: the(noun),
    why: `${the(noun)} is a weak noun: -${noun.weak} everywhere except in the nominative singular.`,
    en: noun.en,
  };
};

/* ── two-way prepositions ──────────────────────────────────────────────── */

const PREPOSITIONS = ["auf", "unter", "neben", "hinter", "vor", "in", "an"] as const;

const twoWay: Generator = (random) => {
  const moving = random() < 0.5;
  const preposition = pick(PREPOSITIONS, random);
  if (preposition === "an" || preposition === "in") {
    const wall = preposition === "an";
    const noun = pick(
      wall ? ["Foto", "Bild", "Poster"] : ["Handy", "Buch", "Portemonnaie"],
      random,
    );
    const place = wall ? "an ___ Wand" : "in ___ Tasche";
    return {
      type: "choice",
      topic: "two-way",
      sentence: moving
        ? `Ich ${wall ? "hänge" : "lege"} das ${noun} ${place}.`
        : `Das ${noun} ${wall ? "hängt" : "liegt"} ${place}.`,
      options: shuffle(["die", "der", "den"], random),
      answer: moving ? "die" : "der",
      why: moving ? "Wohin? Accusative. Die stays die." : "Wo? Dative. Die becomes der.",
    };
  }
  const target = pick(
    nounsOf("furniture").filter((n) =>
      ["Tisch", "Stuhl", "Bett", "Sofa", "Schreibtisch", "Kommode"].includes(n.de),
    ),
    random,
  );
  const item = pick(
    nounsOf("object").filter((n) =>
      ["Buch", "Handy", "Schlüssel", "Tasche", "Paket"].includes(n.de),
    ),
    random,
  );
  const kase = moving ? "akk" : "dat";
  const answer = definite(kase, target.g);
  const itemText = moving ? definite("akk", item.g) : ARTICLE[item.g];
  return {
    type: "choice",
    topic: "two-way",
    sentence: moving
      ? `Ich lege ${itemText} ${item.de} ${preposition} ___ ${target.de}.`
      : `${upper(itemText)} ${item.de} liegt ${preposition} ___ ${target.de}.`,
    options: shuffle(
      others(
        answer,
        target.g === "f" ? ["die", "der", "den"] : ["den", "dem", target.g === "n" ? "das" : "der"],
      ),
      random,
    ),
    answer,
    why: moving
      ? `Wohin? legen gives a destination, so accusative. ${upper(the(target))}: ${CASE_RULE.akk[target.g]}.`
      : `Wo? liegen is a position, so dative. ${upper(the(target))}: ${CASE_RULE.dat[target.g]}.`,
  };
};

/* ── possessives and adjectives ────────────────────────────────────────── */

const OWNERS = [
  { who: "Ich", means: "my", stem: "mein", seeks: "suche", be: "bin" },
  { who: "Du", means: "your", stem: "dein", seeks: "suchst", be: "bist" },
  { who: "Tom", means: "his", stem: "sein", seeks: "sucht", be: "ist" },
  { who: "Anna", means: "her", stem: "ihr", seeks: "sucht", be: "ist" },
  { who: "Wir", means: "our", stem: "unser", seeks: "suchen", be: "sind" },
  { who: "Ihr", means: "your", stem: "euer", seeks: "sucht", be: "seid" },
] as const;

const possessive: Generator = (random) => {
  const owner = pick(OWNERS, random);
  const noun = pick(
    nounsOf("object", "clothing").filter((n) => n.de !== "Schuh"),
    random,
  );
  const searching = random() < 0.6;
  const kase = searching ? "akk" : "dat";
  const answer = einWord(owner.stem, kase, noun.g);
  return {
    type: "gap",
    topic: "possessive",
    sentence: searching
      ? `${owner.who} ${owner.seeks} ___ ${noun.de}.`
      : `${owner.who} ${owner.be} mit ___ ${noun.de} zufrieden.`,
    answers: [[answer]],
    hint: `${owner.means}, ${the(noun)}`,
    why: `${owner.who}: ${owner.stem}. ${searching ? "Object, so accusative" : "mit takes the dative"}: ${the(noun)}, ${answer} ${noun.de}.`,
  };
};

const ADJECTIVES = {
  clothing: ["neu", "rot", "warm", "blau", "schwarz", "teuer"],
  furniture: ["alt", "klein", "groß", "schön", "neu"],
  drink: ["kalt", "gut"],
};

const adjectives: Generator = (random) => {
  const theme = pick(["clothing", "furniture", "drink"] as const, random);
  const noun = pick(
    nounsOf(theme).filter((n) => n.de !== "Schuh"),
    random,
  );
  const base = pick(ADJECTIVES[theme], random);
  if (theme === "drink") {
    return adjectiveGap(base, "none", "akk", noun, "Ich trinke gern ___ {n}.");
  }
  const kase = pick(["nom", "akk", "dat"] as const, random);
  const kind =
    kase === "dat" && theme === "furniture" ? "ein" : pick(["definite", "ein"] as const, random);
  const article = kind === "definite" ? definite(kase, noun.g) : indefinite(kase, noun.g);
  const sentence = {
    nom:
      kind === "definite"
        ? `${upper(article)} ___ {n} gefällt mir.`
        : `Das ist ${article} ___ {n}.`,
    akk: `Ich kaufe ${article} ___ {n}.`,
    dat:
      theme === "clothing"
        ? `Die Frau mit ${article} ___ {n} ist meine Chefin.`
        : `Wir haben ein Zimmer mit ${article} ___ {n}.`,
  }[kase];
  return adjectiveGap(base, kind, kase, noun, sentence);
};

function adjectiveGap(
  base: string,
  kind: "definite" | "ein" | "none",
  kase: Case,
  noun: LexNoun,
  sentence: string,
): Exercise {
  const answer = adjective(base, kind, kase, noun.g);
  const names = { nom: "nominative", akk: "accusative", dat: "dative", gen: "genitive" };
  const signal =
    kase === "dat"
      ? "After an article, the dative is always -en"
      : noun.g === "f"
        ? "With die nouns it's always -e here"
        : noun.g === "m" && kase === "akk"
          ? "With der nouns the accusative is always -en"
          : kind === "definite"
            ? "The article already shows the gender, so the adjective relaxes"
            : `Nothing else shows that it's ${the(noun)}, so the adjective does`;
  return {
    type: "gap",
    topic: "adjectives",
    sentence: fillNoun(sentence, noun.de),
    answers: [[answer]],
    hint: `${base}, ${the(noun)}`,
    why: `${upper(names[kase])}. ${signal}: ${answer}.`,
  };
}

/* ── verbs ─────────────────────────────────────────────────────────────── */

const SUBJECTS: { text: string; person: Person }[] = [
  { text: "ich", person: "ich" },
  { text: "du", person: "du" },
  { text: "er", person: "er" },
  { text: "meine Schwester", person: "er" },
  { text: "Tom", person: "er" },
  { text: "wir", person: "wir" },
  { text: "ihr", person: "ihr" },
  { text: "meine Eltern", person: "sie" },
  // At the start of a sentence Sie could also mean she.
  { text: "Frau Klein, Sie", person: "sie" },
  { text: "man", person: "er" },
];

const presentTense: Generator = (random) => {
  const verb = pick(
    VERBS.filter((v) => !v.sep),
    random,
  );
  // Vowel changes only show with du and third-person singular
  const pool = verb.stem2 ? SUBJECTS.filter((s) => ["du", "er"].includes(s.person)) : SUBJECTS;
  const subject = pick(pool, random);
  const { form } = present(verb, subject.person);
  return {
    type: "gap",
    topic: "present",
    sentence: `${upper(subject.text)} ___ ${verb.with}.`,
    answers: [[form]],
    hint: verb.inf,
    why: verb.stem2
      ? `${verb.inf} changes its vowel with du and er/sie/es/man: ${form}.`
      : `${verb.inf}: ${subject.text} ${form}.`,
    en: verb.en,
  };
};

const separable: Generator = (random) => {
  const verb = pick(
    VERBS.filter((v) => v.sep),
    random,
  );
  const subject = pick(SUBJECTS, random);
  const { form, prefix } = present(verb, subject.person);
  return {
    type: "gap",
    topic: "separable",
    sentence: `${upper(subject.text)} ___ ${verb.with} ___.`,
    answers: [[form], [prefix]],
    hint: verb.inf,
    why: `${verb.inf} splits: ${form} … ${prefix}.`,
    en: verb.en,
  };
};

function perfektWhy(verb: Verb): string {
  if (verb.aux === "sein") {
    return verb.inf === "bleiben"
      ? "bleiben takes sein."
      : `${verb.inf} is movement or a change of state, so it takes sein.`;
  }
  if (verb.inf.endsWith("ieren") && verb.inf !== "verlieren") return "-ieren verbs take no ge-.";
  if (/^(be|ge|er|ver|zer|ent|emp|miss)/.test(verb.inf) && !verb.pp.startsWith("ge")) {
    return `${verb.inf} starts with an unstressed prefix, so there's no ge-.`;
  }
  return `${verb.inf}, hat ${verb.pp}.`;
}

const perfekt: Generator = (random) => {
  const verb = pick(VERBS, random);
  const subject = pick(
    SUBJECTS.filter((s) => s.text !== "man"),
    random,
  );
  const when = verb.inf === "wohnen" || verb.inf === "studieren" ? "früher" : "gestern";
  const aux = auxiliary(verb.aux, subject.person);
  if (random() < 0.35) {
    const wrong = auxiliary(verb.aux === "sein" ? "haben" : "sein", subject.person);
    return {
      type: "choice",
      topic: "perfekt",
      sentence: `${upper(subject.text)} ___ ${when} ${verb.with} ${verb.pp}.`,
      options: shuffle([aux, wrong], random),
      answer: aux,
      why: perfektWhy(verb),
      en: verb.en,
    };
  }
  return {
    type: "gap",
    topic: "perfekt",
    sentence: `${upper(subject.text)} ___ ${when} ${verb.with} ___.`,
    answers: [[aux], [verb.pp]],
    hint: verb.inf,
    why: perfektWhy(verb),
    en: verb.en,
  };
};

export const GENERATORS: Partial<Record<TopicId, Generator>> = {
  gender,
  plural,
  present: presentTense,
  akkusativ: articleExercise("akkusativ", "akk", AKK),
  dativ: articleExercise("dativ", "dat", DAT),
  genitive,
  "n-declension": nDeclension,
  "two-way": twoWay,
  possessive,
  adjectives,
  separable,
  perfekt,
};
