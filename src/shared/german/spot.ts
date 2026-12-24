import type { LanguageCode } from "../languages.ts";

const SCRIPTS: Partial<Record<LanguageCode, RegExp>> = {
  hi: /\p{Script=Devanagari}/gu,
  ar: /\p{Script=Arabic}/gu,
  fa: /\p{Script=Arabic}/gu,
  uk: /\p{Script=Cyrillic}/gu,
  ru: /\p{Script=Cyrillic}/gu,
  zh: /\p{Script=Han}/gu,
};

/** Small words every German sentence is full of, and that no other language here shares. */
const GERMAN = new Set(
  "und nicht ist sind war hast hat haben du dich dir dein deine deinen ihr ihre der das dem ein eine einen einem einer mit auf für von zu zum zur bei nach aber auch noch wurde wird sich dass weil wenn oder steht nur schon".split(
    " ",
  ),
);

/**
 * Whether an explanation is in the learner's language. Now and then a model
 * answers in German because everything it read was German. It may quote German,
 * so this only says no when the text as a whole is.
 */
export function isIn(text: string, language: LanguageCode): boolean {
  if (language === "de") return true;
  const own = text.replace(/(?<!\p{L})['"„“‚‘’«»][^'"“”‘’«»]*['"“”‘’«»](?!\p{L})/gu, " ");
  const letters = own.match(/\p{L}/gu)?.length ?? 0;
  const script = SCRIPTS[language];
  if (script) return letters < 30 || (own.match(script)?.length ?? 0) > letters * 0.2;
  const words = own.toLowerCase().match(/\p{L}+/gu) ?? [];
  return words.length < 10 || words.filter((w) => GERMAN.has(w)).length < words.length * 0.3;
}
