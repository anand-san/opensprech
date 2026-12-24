/**
 * What people may well say in a scene, and what gets misheard without a hint: "Ciabatta",
 * "Wohnungsgeberbestätigung", the name of whoever they're talking to. A hint is no wish:
 * the list holds no pairs that sound alike, and no "kein".
 */
import type { Person } from "@/shared/api.ts";

import list from "../content/likely-words.json";
import type { Scene } from "./scenes.ts";

const WORDS: Record<string, string[] | undefined> = list;
/** Longer lists begin to pull other words towards them. */
const MOST = 40;

/** `practised`: words they kept, which this conversation is written around. */
export function likelyWords(
  scene: Scene,
  person: Pick<Person, "name">,
  practised: string[] = [],
): string[] {
  const own = [...practised, ...scene.keyVocab]
    .map((word) => word.replace(/^(der|die|das|sich) /, ""))
    .filter((word) => word.length <= 30 && !/\bkein/i.test(word));
  const usual = WORDS[scene.id] ?? WORDS[scene.after ?? ""] ?? [];
  return [...new Set([person.name, ...own, ...usual])].slice(0, MOST);
}
