/**
 * Did somebody use this word? "der Termin" counts in "zwei Termine", and
 * "anrufen" in "ich rufe Sie morgen an". It's strict where it can't be sure.
 */
import { PERSONS, present } from "./conjugate.ts";
import { plain } from "./text.ts";
import { DECK_VERBS, VERBS } from "./verbs.ts";

/** Words of an entry that say nothing by themselves: "sich um etwas kümmern" is about "kümmern". */
const LITTLE = new Set(
  "der die das den dem des ein eine einen einem einer sich etwas etw jemand jemanden jemandem jdn jdm zu an auf in im am um von vom mit bei für über aus nach vor und oder".split(
    " ",
  ),
);
// "sich" changes with the speaker. "mir" in "Mir ist schlecht" is part of the phrase.
const PRONOUNS = new Set("mich mir dich dir uns euch ihn ihm ihr es".split(" "));
const PREFIXES =
  "zurück zusammen weiter vorbei herein heraus hinein hinaus teil statt fest frei weg her hin los mit nach vor ab an auf aus bei ein um zu".split(
    " ",
  );
/** What may follow a noun or adjective: Termine, Kindern, Zeugnisse, freundlichen. */
const ENDINGS = new Set(["", "e", "en", "n", "s", "es", "er", "ern", "se", "sen", "nen", "em"]);

const fold = (word: string) =>
  word.replace(/ä/g, "a").replace(/ö/g, "o").replace(/ü/g, "u").replace(/ß/g, "ss");
const verbs = new Map([...VERBS, ...DECK_VERBS].map((verb) => [verb.inf, verb]));

/** Any form of a verb in one piece. For "anrufen" that's "anrufe", not "rufe". */
function hasForm(infinitive: string, token: string): boolean {
  if (token === infinitive) return true;
  const known = verbs.get(infinitive);
  if (known) {
    if (token === known.pp) return true;
    if (PERSONS.some((person) => (known.sep ?? "") + present(known, person).form === token)) {
      return true;
    }
  }
  const stem = fold(infinitive.replace(/e?n$/, ""));
  // Too short to be sure: "tun" would find "tut", but also "Tunnel"
  if (stem.length < 3) return false;
  const bare = fold(token).replace(/^ge/, "");
  return [fold(token), bare].some(
    (form) =>
      form.startsWith(stem) &&
      /^(e|st|t|en|est|et|te|test|ten|tet|ete|eten|end)?$/.test(form.slice(stem.length)),
  );
}

function hasVerb(infinitive: string, tokens: string[]): boolean {
  if (tokens.some((token) => hasForm(infinitive, token))) return true;
  const known = verbs.get(infinitive);
  const prefix = known
    ? known.sep
    : PREFIXES.find((p) => infinitive.startsWith(p) && infinitive.length > p.length + 3);
  if (!prefix) return false;
  const rest = infinitive.slice(prefix.length);
  // Together again, as in "angerufen", "anzurufen", "wenn er anruft"
  const joined = tokens
    .filter((token) => token.startsWith(prefix))
    .map((token) => token.slice(prefix.length).replace(/^zu(?=.{4})/, ""));
  if (joined.some((token) => hasForm(rest, token))) return true;
  // In two pieces, with the prefix further on
  const forms = known ? PERSONS.map((person) => present(known, person).form) : [];
  return tokens.some(
    (token, i) =>
      (forms.includes(token) || hasForm(rest, token)) && tokens.slice(i + 1).includes(prefix),
  );
}

export function usesEntry(entry: string, said: string): boolean {
  const parts = entry
    .replace(/\([^)]*\)|…|\.{3}/g, " ")
    .split(/\s+/)
    .map((part) => plain(part))
    .filter(Boolean);
  const telling = parts.filter((part) => !LITTLE.has(part));
  const wanted = telling.length ? telling : parts;
  if (!wanted.length) return false;
  // One sentence at a time, or "an" from the next one would complete "rufe"
  return said.split(/[.!?]+/).some((sentence) => {
    const tokens = plain(sentence).split(" ");
    return wanted.every((word) => {
      if (PRONOUNS.has(word)) return tokens.includes(word);
      const stem = fold(word);
      return (
        tokens.some((token) => {
          const form = fold(token);
          return form.startsWith(stem) && ENDINGS.has(form.slice(stem.length));
        }) ||
        (/e?n$/.test(word) && hasVerb(word, tokens))
      );
    });
  });
}
