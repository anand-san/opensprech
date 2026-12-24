import type { Gender } from "./decline.ts";
import { NOUNS } from "./nouns.ts";

const GENDERS = new Map<string, Gender>(NOUNS.map(({ de, g }) => [de, g]));

/** The genders of the nouns we know, in the order they come. At most five. */
export function gendersIn(sentence: string): Gender[] {
  return (sentence.match(/\p{Lu}[\p{L}-]+/gu) ?? [])
    .map((word) => GENDERS.get(word))
    .filter((gender) => gender != null)
    .slice(0, 5);
}
