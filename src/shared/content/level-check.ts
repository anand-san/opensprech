/**
 * The level check: short, adaptive, no account needed. Questions go up a level
 * after two right answers in a row and down after a wrong one.
 */
import type { TopicId } from "./topics.ts";

export const LEVELS = ["A1", "A2", "B1", "B2"] as const;
export type Level = (typeof LEVELS)[number];

export interface CheckItem {
  id: string;
  level: Level;
  topic: TopicId | "word-choice";
  sentence: string;
  answer: string;
  options: string[];
}

const items = (level: Level, lines: string): CheckItem[] =>
  lines
    .trim()
    .split("\n")
    .map((line, i) => {
      const [topic = "", sentence = "", answer = "", ...wrong] = line
        .split("|")
        .map((p) => p.trim());
      return {
        id: `${level}-${i}`,
        level,
        topic: topic as CheckItem["topic"],
        sentence,
        answer,
        options: [answer, ...wrong],
      };
    });

export const CHECK_ITEMS: CheckItem[] = [
  ...items(
    "A1",
    `
present | Wie ___ du? | heißt | heißen | heiße
word-choice | Ich komme ___ Indien. | aus | von | nach
akkusativ | Ich möchte ___ Kaffee, bitte. | einen | ein | eine
negation | Ich habe heute ___ Zeit. | keine | nicht | kein
verb-second | Morgen ___ nach Berlin. | fahre ich | ich fahre | fahren ich
gender | ___ Zeitung ist von heute. | Die | Der | Das
modal | Ich kann gut ___. | kochen | koche | zu kochen
separable | Der Kurs fängt um neun ___. | an | auf | ab`,
  ),
  ...items(
    "A2",
    `
perfekt | Wir ___ gestern spät nach Hause gekommen. | sind | haben | waren
dativ | Ich fahre immer mit ___ Fahrrad zur Arbeit. | dem | das | den
verb-last | Ich bleibe im Bett, weil ich krank ___. | bin | ist | sein
two-way | Ich hänge das Bild an ___ Wand. | die | der | den
comparison | Mein Bruder ist älter ___ ich. | als | wie | dann
reflexive | Wir müssen ___ beeilen. | uns | sich | wir
praeteritum | Als Kind ___ ich nicht schwimmen. | konnte | kann | könnte
dativ | Kannst du ___ bitte helfen? | mir | mich | ich`,
  ),
  ...items(
    "B1",
    `
relative | Das ist die Kollegin, mit ___ ich zusammenarbeite. | der | die | den
konjunktiv | Wenn ich mehr Zeit ___, würde ich öfter lesen. | hätte | habe | würde
adjectives | Sie trägt einen ___ Mantel. | roten | roter | rote
passive | Das Haus ___ 1920 gebaut. | wurde | war | hat
verb-preposition | Ich freue mich schon ___ das Wochenende. | auf | über | für
zu-infinitive | Er geht in die Bibliothek, ___ in Ruhe zu lernen. | um | damit | für
indirect-questions | Weißt du, wann ___? | der Zug abfährt | fährt der Zug ab | der Zug fährt ab
genitive | Trotz ___ Wetters sind wir gewandert. | des schlechten | dem schlechten | der schlechten`,
  ),
  ...items(
    "B2",
    `
connectors | Je mehr man übt, ___ sicherer wird man. | desto | als | wie
n-declension | Das muss ich erst mit meinem ___ besprechen. | Kollegen | Kollege | Kolleges
konjunktiv | Hättest du früher angerufen, ___ ich dir geholfen. | hätte | habe | würde
passive | Der Antrag hätte schon letzte Woche bearbeitet ___ müssen. | werden | worden | sein
connectors | Sie spricht ___ Türkisch als auch Arabisch. | sowohl | weder | entweder
word-choice | Wir müssen eine Entscheidung ___. | treffen | machen | nehmen
relative | Der Autor, ___ Buch ich gerade lese, kommt aus Wien. | dessen | deren | dem
word-choice | Das kommt für mich nicht in ___. | Frage | Kauf | Sicht`,
  ),
];

export const CHECK_LENGTH = 12;

export interface CheckAnswer {
  id: string;
  right: boolean;
}

const levelOf = (id: string) => LEVELS.indexOf(id.split("-")[0] as Level);

/** The level the next question should come from. */
export function nextLevel(answers: readonly CheckAnswer[]): number {
  let level = 1; // Start at A2: most people who test themselves are past the first week
  let streak = 0;
  for (const answer of answers) {
    if (answer.right) {
      streak++;
      if (streak === 2) {
        level = Math.min(LEVELS.length - 1, level + 1);
        streak = 0;
      }
    } else {
      level = Math.max(0, level - 1);
      streak = 0;
    }
  }
  return level;
}

/** The next question, or null when the check is over. */
export function nextItem(answers: readonly CheckAnswer[], random: () => number): CheckItem | null {
  if (answers.length >= CHECK_LENGTH) return null;
  const used = new Set(answers.map((a) => a.id));
  const wanted = nextLevel(answers);
  // The wanted level first, then its neighbours
  const order = [...LEVELS.keys()].sort((a, b) => Math.abs(a - wanted) - Math.abs(b - wanted));
  for (const level of order) {
    const open = CHECK_ITEMS.filter((item) => levelOf(item.id) === level && !used.has(item.id));
    if (open.length) return open[Math.floor(random() * open.length)] ?? null;
  }
  return null;
}

export interface CheckResult {
  level: Level;
  /** Topics answered wrong, easiest first: the ones to fix first. */
  weak: TopicId[];
  right: number;
  total: number;
}

/**
 * The highest level where at least 60 % of the answers were right, with at
 * least two answered. Finishing below that is A1.
 */
export function checkResult(answers: readonly CheckAnswer[]): CheckResult {
  let level = 0;
  for (const i of LEVELS.keys()) {
    const here = answers.filter((a) => levelOf(a.id) === i);
    const right = here.filter((a) => a.right).length;
    if (here.length >= 2 && right / here.length >= 0.6) level = i;
  }
  const wrong = answers.filter((a) => !a.right).sort((a, b) => levelOf(a.id) - levelOf(b.id));
  const topics = wrong
    .map((a) => CHECK_ITEMS.find((item) => item.id === a.id)?.topic)
    .filter((t): t is TopicId => t !== undefined && t !== "word-choice");
  return {
    level: LEVELS[level]!,
    weak: [...new Set(topics)],
    right: answers.filter((a) => a.right).length,
    total: answers.length,
  };
}
