/** What helps when a real conversation gets difficult. For the sheet people take along. */
import type { Briefing, Level } from "../api.ts";

type Purpose = "again" | "time" | "no" | "writing" | "goodbye";

export interface Phrase {
  purpose: Purpose;
  de: string;
  en: string;
  level: Level;
  /** Without one it fits both. */
  register?: Briefing["register"];
}

export const PURPOSES: Record<Purpose, string> = {
  again: "You didn't get it",
  time: "You need a moment",
  no: "It doesn't suit you",
  writing: "You want it in writing",
  goodbye: "How you end it",
};

const phrase = (
  purpose: Purpose,
  level: Level,
  de: string,
  en: string,
  register?: Briefing["register"],
): Phrase => ({ purpose, level, de, en, register });

/** From easy to hard within each purpose. */
export const PHRASES: Phrase[] = [
  phrase(
    "again",
    "A1",
    "Können Sie bitte langsamer sprechen?",
    "Could you speak more slowly, please?",
    "Sie",
  ),
  phrase(
    "again",
    "A1",
    "Kannst du bitte langsamer sprechen?",
    "Could you speak more slowly, please?",
    "du",
  ),
  phrase(
    "again",
    "A2",
    "Das habe ich nicht verstanden. Können Sie das bitte einfacher sagen?",
    "I didn't understand that. Could you say it more simply, please?",
    "Sie",
  ),
  phrase(
    "again",
    "A2",
    "Das habe ich nicht verstanden. Kannst du das bitte einfacher sagen?",
    "I didn't understand that. Can you say it more simply, please?",
    "du",
  ),
  phrase(
    "again",
    "B1",
    "Können Sie mir das bitte noch einmal genauer erklären?",
    "Could you explain that to me again in more detail?",
    "Sie",
  ),
  phrase(
    "again",
    "B1",
    "Kannst du mir das noch mal genauer erklären?",
    "Can you explain that to me again in more detail?",
    "du",
  ),
  phrase(
    "again",
    "B2",
    "Nur damit ich Sie richtig verstehe: Was genau brauchen Sie von mir?",
    "Just so I understand you correctly: what exactly do you need from me?",
    "Sie",
  ),
  phrase(
    "again",
    "B2",
    "Nur damit ich dich richtig verstehe: Was genau meinst du?",
    "Just so I understand you correctly: what exactly do you mean?",
    "du",
  ),

  phrase("time", "A1", "Einen Moment, bitte.", "One moment, please."),
  phrase("time", "A2", "Moment, ich muss kurz überlegen.", "One moment, I have to think."),
  phrase(
    "time",
    "B1",
    "Das weiß ich gerade nicht. Ich muss kurz nachsehen.",
    "I don't know that right now. I have to look it up.",
  ),
  phrase(
    "time",
    "B2",
    "Das möchte ich nicht sofort entscheiden. Ich melde mich morgen.",
    "I don't want to decide that right away. I'll get back to you tomorrow.",
  ),

  phrase("no", "A1", "Das geht leider nicht.", "That doesn't work, unfortunately."),
  phrase(
    "no",
    "A2",
    "Da kann ich leider nicht. Geht es auch später?",
    "I can't make it then. Would later work too?",
  ),
  phrase(
    "no",
    "B1",
    "Das passt mir leider nicht so gut. Haben Sie noch einen anderen Vorschlag?",
    "That doesn't really suit me. Do you have another suggestion?",
    "Sie",
  ),
  phrase(
    "no",
    "B1",
    "Das passt mir leider nicht so gut. Hast du noch einen anderen Vorschlag?",
    "That doesn't really suit me. Do you have another suggestion?",
    "du",
  ),
  phrase(
    "no",
    "B2",
    "Das passt für mich so nicht. Welche anderen Möglichkeiten gibt es?",
    "That doesn't work for me. What other options are there?",
  ),

  phrase(
    "writing",
    "A1",
    "Können Sie das bitte aufschreiben?",
    "Could you write that down, please?",
    "Sie",
  ),
  phrase(
    "writing",
    "A1",
    "Kannst du das bitte aufschreiben?",
    "Could you write that down, please?",
    "du",
  ),
  phrase(
    "writing",
    "A2",
    "Können Sie mir das bitte per E-Mail schicken?",
    "Could you send me that by email, please?",
    "Sie",
  ),
  phrase(
    "writing",
    "A2",
    "Kannst du mir das bitte kurz schreiben?",
    "Could you text me that, please?",
    "du",
  ),
  phrase(
    "writing",
    "B1",
    "Können Sie mir das bitte schriftlich bestätigen?",
    "Could you confirm that to me in writing, please?",
    "Sie",
  ),

  phrase("goodbye", "A1", "Danke dir! Tschüss, bis bald!", "Thank you! See you soon, bye!", "du"),
];

/** At home nobody gets back to you tomorrow, and nobody confirms anything in writing. */
const AT_HOME: Phrase[] = [
  phrase("time", "A1", "Einen Moment, bitte.", "One moment, please."),
  phrase("time", "A2", "Moment, ich muss kurz überlegen.", "One moment, I have to think."),
  phrase("time", "B1", "Darüber muss ich erst nachdenken.", "I have to think about that first."),
  phrase(
    "time",
    "B2",
    "Das möchte ich nicht sofort entscheiden. Reden wir morgen noch mal darüber?",
    "I don't want to decide that right away. Shall we talk about it again tomorrow?",
    "du",
  ),
  phrase("goodbye", "A1", "Das war schön. Bis bald!", "That was nice. See you soon!", "du"),
  phrase("goodbye", "B1", "Schön, dass wir geredet haben.", "I'm glad we talked.", "du"),
  phrase(
    "goodbye",
    "A1",
    "Vielen Dank für die Einladung! Auf Wiedersehen!",
    "Thank you for having me. Goodbye!",
    "Sie",
  ),
];

const ORDER: Level[] = ["A1", "A2", "B1", "B2"];

/** Three for when it gets difficult, and a goodbye: as hard as they can manage, no harder. */
export function phrasesFor({
  register,
  level,
  mode,
  atHome,
}: Pick<Briefing, "register" | "level" | "mode" | "atHome">): Phrase[] {
  const pick = (purpose: Purpose, from = PHRASES) =>
    from.findLast(
      (p) =>
        p.purpose === purpose &&
        (!p.register || p.register === register) &&
        ORDER.indexOf(p.level) <= ORDER.indexOf(level),
    )!;
  if (atHome) return [pick("again"), pick("time", AT_HOME), pick("no"), pick("goodbye", AT_HOME)];
  const goodbye: Phrase =
    register === "du"
      ? pick("goodbye")
      : phrase(
          "goodbye",
          "A1",
          // On the phone nobody sees anybody again
          `Vielen Dank für Ihre Hilfe. Auf ${mode === "in-person" ? "Wiedersehen" : "Wiederhören"}!`,
          "Thank you for your help. Goodbye!",
          "Sie",
        );
  return [pick("again"), pick(register === "du" ? "time" : "writing"), pick("no"), goodbye];
}

/** Three that get beginners through nearly everything, with "du" and with "Sie". The other person helps when they hear one. */
export const WHEN_STUCK: Pick<Phrase, "de" | "en">[] = [
  { de: "Wie bitte?", en: "Sorry?" },
  { de: "Langsamer, bitte.", en: "Slower, please." },
  { de: "Was heißt das?", en: "What does that mean?" },
];
