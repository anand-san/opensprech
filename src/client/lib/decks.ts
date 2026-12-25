/** Starter sets become cards. The sets themselves are big, so only pages that show them load them. */
import type { Deck, DeckEntry } from "@/shared/content/decks.ts";

import { api } from "./api.ts";

export const addEntries = ({ id }: Pick<Deck, "id">, entries: DeckEntry[]) =>
  api.addCards({
    source: `deck:${id}`,
    cards: entries.map((e) => ({
      front: e.de,
      back: e.en,
      example: e.example,
      kind: /^(der|die|das) \S+$|^\S+$/.test(e.de) ? "word" : "phrase",
    })),
  });

/** A whole set, for somebody who has no cards yet. */
export async function addDeck(id: string) {
  const { DECKS } = await import("@/shared/content/decks.ts");
  const deck = DECKS.find((d) => d.id === id)!;
  return addEntries(deck, deck.entries);
}
