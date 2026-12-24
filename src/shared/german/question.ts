const QUESTION_WORD =
  /(?<!\p{L})((seit|bis|ab) wann|(mit|für|von|bei|an|zu|über) (wem|wen|was)|wie (lange|oft|viel|viele|weit|spät)|wo(hin|her|mit|für|von|zu|ran|rüber)?|wer|wen|wem|wessen|was|wann|wie|warum|wieso|weshalb|welche[rsnm]?)\b/u;
/** Words that many different questions share. */
const COMMON =
  /^(sind|haben|habe|hast|habt|noch|schon|denn|etwas|dann|eigentlich|bitte|nicht|können|könnten|kannst|möchten|möchtest|wollen|willst|ihnen|ihre?n?|deine?n?|jetzt|werden|wirst|welche[rsnm]?|aber|also|genau|gerade|diese[rsnm]?|einen?|einer|dass|oder|wann|dabei)$/;

/** "Hast du ein Buch? Ja oder nein?" The question is the one before. */
const JUST_ADDED = /^\s*(ja oder nein|ja|nein|oder( nicht| doch)?|okay|ok|richtig|stimmt'?s)\?$/i;

/** "Termin" and "Termine", "Buch" and "Kursbuch". "eingezogen" and "Einzug" not quite. */
const sameThing = (one: string, other: string) =>
  one.slice(0, 5) === other.slice(0, 5) || one.endsWith(other) || other.endsWith(one);

/** Whether two answers end in what's the same question, more or less. */
export function sameQuestion(one: string, other: string): boolean {
  const parts = (text: string) => {
    const question =
      text
        .match(/[^.!?]*\?/g)
        ?.findLast((asked) => !JUST_ADDED.test(asked))
        ?.toLowerCase() ?? "";
    const word = question.match(QUESTION_WORD)?.[0] ?? "";
    const words =
      question
        .replace(word, "")
        .match(/\p{L}{4,}/gu)
        ?.filter((w) => !COMMON.test(w)) ?? [];
    return { word, topics: [...new Set(words)] };
  };
  const a = parts(one);
  const b = parts(other);
  if (a.word !== b.word) return false;
  const shared = a.topics.filter((one) => b.topics.some((other) => sameThing(one, other))).length;
  return shared > 0 && shared / Math.min(a.topics.length, b.topics.length) >= 0.6;
}
