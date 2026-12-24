const QUESTION_WORD =
  /(?<!\p{L})((seit|bis|ab) wann|(mit|für|von|bei|an|zu|über) (wem|wen|was)|wie (lange|oft|viel|viele|weit|spät)|wo(hin|her|mit|für|von|zu|ran|rüber)?|wer|wen|wem|wessen|was|wann|wie|warum|wieso|weshalb|welche[rsnm]?)\b/u;
/** Words that many different questions share. */
const COMMON =
  /^(sind|haben|habe|hast|habt|noch|schon|denn|etwas|dann|eigentlich|bitte|nicht|können|könnten|kannst|möchten|möchtest|wollen|willst|ihnen|ihre?n?|deine?n?|jetzt|werden|wirst|welche[rsnm]?|aber|also|genau|gerade|diese[rsnm]?|einen?|einer|dass|oder|wann|dabei)$/;

/** "Hast du ein Buch? Ja oder nein?" The question is the one before. */
const JUST_ADDED = /^\s*(ja oder nein|ja|nein|oder( nicht| doch)?|okay|ok|richtig|stimmt'?s)\?$/i;

/** "Termin" and "Termine", "Buch" and "Kursbuch". "eingezogen" and "Einzug" not quite. */
const sameThing = (one: string, other: string) => {
  const [a, b] = [one.toLowerCase(), other.toLowerCase()];
  if (a.slice(0, 5) === b.slice(0, 5)) return true;
  // Only nouns: "essen" isn't in "vergessen"
  return /^\p{Lu}/u.test(one) && /^\p{Lu}/u.test(other) && (a.endsWith(b) || b.endsWith(a));
};

/** Whether two answers end in what's the same question, more or less. */
export function sameQuestion(one: string, other: string): boolean {
  const parts = (text: string) => {
    const question = text.match(/[^.!?]*\?/g)?.findLast((asked) => !JUST_ADDED.test(asked)) ?? "";
    const found = question.toLowerCase().match(QUESTION_WORD);
    const word = found?.[0] ?? "";
    const at = found?.index ?? 0;
    const words =
      `${question.slice(0, at)} ${question.slice(at + word.length)}`
        .match(/\p{L}{4,}/gu)
        ?.filter((w) => !COMMON.test(w.toLowerCase())) ?? [];
    return { word, topics: [...new Set(words)] };
  };
  const a = parts(one);
  const b = parts(other);
  if (a.word !== b.word) return false;
  const shared = a.topics.filter((one) => b.topics.some((other) => sameThing(one, other))).length;
  return shared > 0 && shared / Math.min(a.topics.length, b.topics.length) >= 0.6;
}

/** "Ich verstehe Sie" isn't one, neither is "Wie bitte kommt man zum Bahnhof?", and "Ein einfacher Kaffee, bitte" least of all. */
const LOST = new RegExp(
  [
    "\\bwie bitte\\s*([?.!,]|$)",
    // Not "Wir verstehen uns nicht" or "Ich verstehe nicht, warum du nicht fragst"
    "\\bversteh(e|en)?( (dich|sie|das|es|den|die|wort|satz|frage|leider|noch|immer|gar|auch|ganz|wirklich|so|gut|alles))* (nicht(?!,? (warum|wieso|weshalb|dass|nur))|nichts|kein wort)\\b",
    "(?<!\\b(mich|uns) )\\b(nicht|nichts) verstanden",
    "\\bwas (heißt|bedeutet)(?! das für)",
    "\\bnoch ?(ein)?mal,? bitte\\s*([.?!]|$)",
    "\\bbitte noch ?(ein)?mal\\s*([.?!]|$)",
    "^noch ?(ein)?mal[.?!]*$",
    "\\b(können|könnten|kannst|könntest) (sie|du) [^.?!]*(wiederholen|noch ?(ein)?mal sagen)",
    "\\b(langsamer|einfacher),? (bitte|sagen|sprechen|reden|erklären)",
    "\\bbitte (etwas |ein bisschen )?(langsamer|einfacher)",
    "^(etwas )?(langsamer|einfacher)[.?!]*$",
    "^((das|es) (ist|war|geht) )?((mir|ein bisschen|etwas|viel) )*zu schnell",
    "\\b(don|didn)['’]?t understand",
    "\\bwhat does .+ mean",
  ].join("|"),
  "i",
);
export const isLost = (text: string) => LOST.test(text);
