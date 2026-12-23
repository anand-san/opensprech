import { describe, expect, it } from "vite-plus/test";

import { readCards } from "@/client/lib/importCards.ts";

const card = (front: string, back = "", example = "") => ({ front, back, example });

describe("bringing your own words", () => {
  it("reads tabs, semicolons, commas and dashes", () => {
    expect(readCards("der Tisch\ttable\tDer Tisch ist rot.")).toEqual([
      card("der Tisch", "table", "Der Tisch ist rot."),
    ]);
    expect(readCards("die Tür; door")).toEqual([card("die Tür", "door")]);
    expect(readCards("das Fenster, window")).toEqual([card("das Fenster", "window")]);
    expect(readCards("Bescheid geben - to let someone know")).toEqual([
      card("Bescheid geben", "to let someone know"),
    ]);
  });

  it("reads quoted cells and Anki's markup, and skips headers and doubles", () => {
    const anki =
      '#separator:tab\n"der ""Chef"""\t<b>boss</b>\nDeutsch\tEnglisch\nDER "CHEF"\tagain';
    expect(readCards(anki)).toEqual([card('der "Chef"', "boss")]);
  });

  it("reads the words of the first Moin", () => {
    expect(
      readCards(
        JSON.stringify({
          version: 2,
          words: [{ word: "die Miete", meaning: "rent", status: "new" }, { id: 1 }],
        }),
      ),
    ).toEqual([card("die Miete", "rent")]);
    expect(readCards("{}")).toEqual([]);
    expect(readCards("")).toEqual([]);
  });
});
