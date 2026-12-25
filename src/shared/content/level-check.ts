/**
 * One round per level: three right pass it, two wrong don't. The check is over when
 * a level is passed and the one above it isn't, because more questions wouldn't
 * change the answer.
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
word-choice | Woher kommst du? – Ich komme ___ Indien. | aus | in | zu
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
perfekt | Wir ___ gestern spät nach Hause gekommen. | sind | haben | hatten
dativ | Ich fahre immer mit ___ Fahrrad zur Arbeit. | dem | das | den
verb-last | Ich bleibe im Bett, weil ich krank ___. | bin | ist | sein
two-way | Ich hänge das Bild an ___ Wand. | die | der | den
comparison | Mein Bruder ist älter ___ ich. | als | wie | dann
reflexive | Wir müssen ___ beeilen. | uns | sich | wir
praeteritum | Als Kind ___ ich nicht schwimmen. | konnte | kann | könnte
personal-pronouns | Kannst du ___ bitte helfen? | mir | mich | ich`,
  ),
  ...items(
    "B1",
    `
relative | Das ist die Kollegin, mit ___ ich zusammenarbeite. | der | die | den
konjunktiv | Wenn ich mehr Zeit ___, würde ich öfter lesen. | hätte | habe | würde
adjectives | Sie trägt einen ___ Mantel. | roten | roter | rote
passive | Das Haus ___ 1920 gebaut. | wurde | wurden | hat
verb-preposition | Ich freue mich schon ___ das Wochenende. | auf | an | zu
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

export interface CheckAnswer {
  id: string;
  right: boolean;
}

export interface CheckStart {
  level: Level;
  /** Levels it may try. */
  rounds: number;
}
/** For whoever doesn't know their level: the middle is the shortest way to all four. */
export const NOT_SURE: CheckStart = { level: "A2", rounds: 3 };
/** For whoever has an idea: only whether it's right. */
export const startAt = (level: Level): CheckStart => ({ level, rounds: 2 });

const PASS = 3;
const FAIL = 2;
/** A round is over after four questions at most. */
const ROUND = PASS + FAIL - 1;
export const checkLength = ({ rounds }: CheckStart) => rounds * ROUND;

export type CheckState =
  /** `asked` only ever grows, for the progress bar. */
  { done: false; level: Level; asked: number } | { done: true; level: Level };

/** Where somebody is, from what they've answered so far. */
export function checkState(answers: readonly { right: boolean }[], start: CheckStart): CheckState {
  let level = LEVELS.indexOf(start.level);
  let passed = -1;
  let failed: number = LEVELS.length;
  let i = 0;
  for (let round = 0; round < start.rounds; round++) {
    let right = 0;
    let wrong = 0;
    while (right < PASS && wrong < FAIL) {
      const answer = answers[i++];
      if (!answer) {
        return { done: false, level: LEVELS[level]!, asked: round * ROUND + right + wrong };
      }
      if (answer.right) right++;
      else wrong++;
    }
    if (right === PASS) passed = level;
    else failed = level;
    const next = right === PASS ? level + 1 : level - 1;
    if (!LEVELS[next] || next === passed || next === failed) break;
    level = next;
  }
  return { done: true, level: LEVELS[passed >= 0 ? passed : Math.max(0, failed - 1)]! };
}

/** The next question, or null when the check is over. */
export function nextItem(
  answers: readonly CheckAnswer[],
  start: CheckStart,
  random: () => number,
): CheckItem | null {
  const state = checkState(answers, start);
  if (state.done) return null;
  const used = new Set(answers.map((a) => a.id));
  const open = CHECK_ITEMS.filter((item) => item.level === state.level && !used.has(item.id));
  return open[Math.floor(random() * open.length)] ?? null;
}

export interface CheckResult {
  level: Level;
  /** Topics answered wrong, easiest first: the ones to fix first. */
  weak: TopicId[];
  right: number;
  total: number;
}

const ITEM_BY_ID = new Map(CHECK_ITEMS.map((item) => [item.id, item]));

/** What went wrong, easiest level first. Words have no topic to drill. */
export function weakTopics(answers: readonly CheckAnswer[]): TopicId[] {
  const topics = answers
    .flatMap(({ id, right }) => (right ? [] : (ITEM_BY_ID.get(id) ?? [])))
    .sort((a, b) => LEVELS.indexOf(a.level) - LEVELS.indexOf(b.level))
    .map((item) => item.topic)
    .filter((topic) => topic !== "word-choice");
  return [...new Set(topics)];
}

export function checkResult(answers: readonly CheckAnswer[], start: CheckStart): CheckResult {
  return {
    level: checkState(answers, start).level,
    weak: weakTopics(answers),
    right: answers.filter((a) => a.right).length,
    total: answers.length,
  };
}
