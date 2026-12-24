import type { LanguageCode } from "../languages.ts";

const SCRIPTS: Partial<Record<LanguageCode, RegExp>> = {
  hi: /\p{Script=Devanagari}/gu,
  ar: /\p{Script=Arabic}/gu,
  fa: /\p{Script=Arabic}/gu,
  uk: /\p{Script=Cyrillic}/gu,
  ru: /\p{Script=Cyrillic}/gu,
  zh: /\p{Script=Han}/gu,
};

/** Small words that German is full of, and those the other languages can't do without. */
const small = (list: string) => new Set(list.split(" "));
const GERMAN = small(
  "und nicht ist sind war hast hat haben du dich dir dein deine deinen ihr ihre der die das dem ein eine einen einem einer mit auf für von zu zum zur bei nach aber auch noch über wurde wird sich dass weil wenn oder nur schon steht immer hier sagt kommt muss braucht deshalb im beim",
);
const OWN: Partial<Record<LanguageCode, Set<string>>> = {
  en: small("the to of you your is and for with not it that after when they goes takes this"),
  tr: small("bir ve bu için ile çok ama sen de da olarak sonra fiil daha gibi değil"),
  pl: small("w na nie i z się do to że jest po jak o czasownik dla więc"),
  ro: small("și de la un o ai să nu cu pentru pe este după verbul dar"),
  es: small("que de la el y en los para con por tu una se no es verbo después lo te"),
  fr: small("le la les et est tu que pour une ton ta tes dans avec pas après verbe un il on"),
  it: small("che di la il e con hai un una non è dopo verbo del si lo ti"),
  pt: small("que de o a para com você não um uma e do depois verbo se é os"),
  vi: small("bạn là và của không một đã cho với để có động từ sau thì này"),
};

const ENGLISH = small(
  "the to of you your is are and for with not it that this i a we can have has do what but be my on at sorry sure today just there here or one yes no how please thanks thank cash card bye me let like about after when then would could should want need know think speak good fine great nice really right well look soon left five day days food call",
);
const SPOKEN = small(
  "ich wir es ist was wie ja nein klar gut leider heute hier gern bitte danke mal doch möchte möchtest möchten nehme kein keine",
);

/** What somebody spoke. Many a line has both, and from "Okay, super!" nobody can tell: null. */
export function spokenLanguage(text: string): "en" | "de" | null {
  const words = text.toLowerCase().match(/[\p{L}]+/gu) ?? [];
  const count = (...sets: Set<string>[]) =>
    words.filter((word) => sets.some((set) => set.has(word))).length;
  const [english, german] = [count(ENGLISH), count(GERMAN, SPOKEN)];
  return english === german ? null : english > german ? "en" : "de";
}

const QUOTED =
  /„[^“”"]*[“”"]|“[^”"]*[”"]|"[^"]*"|»[^«]*«|«[^»]*»|(?<![\p{L}\d])['‘‚][^\n]*?['’‘](?!\p{L})/gu;

/**
 * Whether an explanation is in the learner's language. Now and then a model
 * answers in German because everything it read was German. Explanations quote a
 * lot of German, so what's in quotes doesn't count, and a few words prove nothing.
 */
export function isIn(text: string, language: LanguageCode): boolean {
  const script = SCRIPTS[language];
  if (script && (text.match(script)?.length ?? 0) >= 5) return true;
  const words =
    text
      .replace(QUOTED, " ")
      .toLowerCase()
      .match(/\p{L}+/gu) ?? [];
  if (language === "de" || words.length < 7) return true;
  if (script) return false;
  const share = (set: Set<string>) => words.filter((word) => set.has(word)).length / words.length;
  return share(GERMAN) < 0.25 || share(OWN[language]!) >= 0.04;
}
