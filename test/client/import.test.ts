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

  it("reads what Excel and Anki really export", () => {
    const excel =
      '\uFEFFGerman,Meaning,Example\r\nder Termin,appointment - urgent,"Ich habe\r\neinen Termin."\r\nja; doch,yes';
    expect(readCards(excel)).toEqual([
      card("der Termin", "appointment - urgent", "Ich habe einen Termin."),
      card("ja; doch", "yes"),
    ]);
    expect(readCards("\uFEFF#separator:tab\nder Flur\thall<br>way &amp; corridor")).toEqual([
      card("der Flur", "hall way & corridor"),
    ]);
    // ü as u and two dots, as in files from a Mac
    expect(readCards("die Tu\u0308r; door")).toEqual([card("die Tür", "door")]);
    expect(readCards('5" Rohr; pipe\nder Hahn; tap')).toEqual([
      card('5" Rohr', "pipe"),
      card("der Hahn", "tap"),
    ]);
  });

  it("survives odd JSON", () => {
    expect(readCards("null")).toEqual([]);
    expect(readCards('[null, {"de": "der Weg"}, 3]')).toEqual([card("der Weg")]);
  });

  it("reads the words of the first version", () => {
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
