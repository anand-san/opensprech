/** Who the learner talks to: a name that fits the age, a mood, a face. */
import { type Random, pick } from "@/shared/random.ts";
import type { Person } from "@/shared/api.ts";

import type { Scene } from "./scenes.ts";

// First names by generation, so a 70-year-old isn't called Finn
const FIRST_NAMES = {
  male: {
    young:
      "Jonas Leon Lukas Finn Paul Elias Ben Felix Tim Niklas Moritz Emre Luca Max Julian Simon Can Milan",
    middle:
      "Thomas Michael Stefan Andreas Markus Christian Sebastian Daniel Tobias Florian Matthias Jan Sven Oliver Murat Marek",
    older:
      "Klaus Günter Wolfgang Dieter Horst Jürgen Manfred Helmut Gerhard Werner Rainer Peter Uwe Bernd Hans Mehmet",
  },
  female: {
    young:
      "Lena Laura Anna Lea Sophie Marie Hannah Julia Lisa Emma Clara Johanna Paula Elif Sarah Lina Aylin Nora",
    middle:
      "Sabine Claudia Nicole Stefanie Katrin Andrea Susanne Melanie Sandra Anja Christina Daniela Tanja Nadine Kerstin Agnieszka",
    older:
      "Ursula Monika Renate Gisela Brigitte Helga Karin Ingrid Petra Gabriele Elke Heike Erika Christa Marianne Barbara",
  },
};
const LAST_NAMES =
  "Müller Schmidt Schneider Fischer Weber Meyer Wagner Becker Schulz Hoffmann Koch Richter Klein Wolf Schröder Neumann Schwarz Braun Zimmermann Krüger Hartmann Lange Krause Lehmann Kaiser Fuchs Peters Vogel Jung Roth Yılmaz Kowalski Nowak Demir".split(
    " ",
  );

/** "Kollege" to "Kollegin". Scenes give every role in its masculine form. */
function feminineNoun(noun: string): string {
  if (/(gast|fan|kraft|person|hilfe|profi|in)$/i.test(noun)) return noun;
  // Made from adjectives and verbs: "Vorgesetzter" to "Vorgesetzte"
  if (
    /(ellt|annt|wandt|eamt|etzt|ftragt|rdnet|(sitz|reis|bild|ier)end|(ständ|will|hör)ig|dlich)er$/.test(
      noun,
    )
  ) {
    return noun.slice(0, -1);
  }
  if (noun.endsWith("mann")) return noun.replace(/mann$/, "frau");
  const stem = noun.replace(/e$/, "");
  return `${stem
    .replace(/^Arzt$/, "Ärzt")
    .replace(/arzt$/, "ärzt")
    .replace(/anwalt$/, "anwält")
    .replace(/^Koch$/, "Köch")
    .replace(/koch$/, "köch")}in`;
}

export function feminineRole(role: string): string {
  return (
    role
      .replace(/, der /, ", die ")
      .replace(/, die Chef /, ", die Chefin ")
      // "Älterer Nachbar", ", alter Freund"
      .replace(/^(\p{Lu}\p{Ll}+e)r (?=\p{Lu}\p{Ll}+)/u, "$1 ")
      .replace(
        /, (\p{Ll}+e)r (\p{Lu}\p{Ll}+)/u,
        (_, adjective: string, noun: string) => `, ${adjective} ${feminineNoun(noun)}`,
      )
      .replace(
        /^((?:\p{Lu}\p{Ll}+e (?=\p{Lu}))?)(\p{Lu}[\p{Lu}\p{Ll}-]+)/u,
        (_, before: string, noun: string) => before + feminineNoun(noun),
      )
      .replace(
        /^(\S+ und )(\p{Lu}[\p{Lu}\p{Ll}-]+)/u,
        (_, before: string, noun: string) => before + feminineNoun(noun),
      )
      .replace(/\bsein(em|er|en|e|)\b/, "ihr$1")
  );
}

/** The model was asked for "Erzieher", but "die Erzieherin" was in the description: then it's a woman. */
export const genderFor = (role: string, said: "male" | "female" | "any") =>
  said === "any" &&
  /^(\p{Lu}\p{Ll}+e )?(?!\p{L}*([Cc]ousin|[Aa]dmin)\b)\p{Lu}[\p{L}-]+(in|frau)\b/u.test(role)
    ? "female"
    : said;

export function makePerson(scene: Pick<Scene, "character" | "register">, random: Random): Person {
  const { character } = scene;
  const gender =
    character.gender === "any" ? pick(["male", "female"] as const, random) : character.gender;
  const [low, high] = character.ageRange;
  const age = low + Math.floor(random() * (high - low + 1));
  const generation = age < 35 ? "young" : age < 60 ? "middle" : "older";
  const first = pick(FIRST_NAMES[gender][generation].split(" "), random);
  return {
    name: scene.register === "Sie" ? `${first} ${pick(LAST_NAMES, random)}` : first,
    role: gender === "female" ? feminineRole(character.role) : character.role,
    gender,
    age,
    mood: pick(character.moods, random),
    seed: Math.floor(random() * 1_000_000),
  };
}
