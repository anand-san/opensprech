import { describe, expect, it } from "vitest";

import { overPause } from "@/shared/german/pause.ts";

/** What the line writes down, piece by piece. */
const say = (...pieces: string[]) => pieces.reduce(overPause, "");

describe("overPause", () => {
  // All from real calls
  it.each([
    [["Ich.", "War noch nie bei ihnen."], "Ich war noch nie bei ihnen."],
    [["Ich.", "Wohne in der Lindenstraße."], "Ich wohne in der Lindenstraße."],
    [["Ich hoffe, dass ein.", "Termin frei ist."], "Ich hoffe, dass ein Termin frei ist."],
    [["Ich komme nicht, weil kein.", "Bus kommt."], "Ich komme nicht, weil kein Bus kommt."],
    [["Das passt, weil morgen.", "Feiertag ist."], "Das passt, weil morgen Feiertag ist."],
    [
      ["Ich rufe an, weil meine Heizung.", "Kaputt ist."],
      "Ich rufe an, weil meine Heizung kaputt ist.",
    ],
    [["Ich möchte.", "Einen Termin machen."], "Ich möchte einen Termin machen."],
    [["Ich möchte.", "Einen Kaffee sofort, bitte."], "Ich möchte einen Kaffee sofort, bitte."],
    [["Ich möchte.", "Der Zug fährt um acht."], "Ich möchte. Der Zug fährt um acht."],
    [["Ich möchte.", "Mein Mann arbeitet hier."], "Ich möchte. Mein Mann arbeitet hier."],
    [
      ["Ich heiße.", "Ach, ich habe meinen Namen vergessen."],
      "Ich heiße. Ach, ich habe meinen Namen vergessen.",
    ],
    [["Guten Tag.", "Ich.", "Zahle mit Karte."], "Guten Tag. Ich zahle mit Karte."],
    [["Mit.", "Karte, bitte."], "Mit Karte, bitte."],
    [
      ["Guten Morgen, ich möchte.", "2.", "Franzbrötchen.", "Und.", "Ein café."],
      "Guten Morgen, ich möchte 2 Franzbrötchen. Und ein café.",
    ],
    [["Dann.", "3.", "Normale Brötchen, bitte."], "Dann. 3. Normale Brötchen, bitte."],
    [["Und.", "Das ist mit die alten Leute."], "Und das ist mit die alten Leute."],
    [["Ja, ich.", "Bin krank."], "Ja, ich bin krank."],
    [
      ["Ich rufe an, weil.", "Meine Heizung ist kaputt."],
      "Ich rufe an, weil meine Heizung ist kaputt.",
    ],
    [["Das.", "Ist mir zu teuer."], "Das ist mir zu teuer."],
    [["Das ist für.", "Sie."], "Das ist für Sie."],
    [
      ["Guten Morgen, ich möchte.", "2. Franzbrötchen."],
      "Guten Morgen, ich möchte 2 Franzbrötchen.",
    ],
    [["Wie?", "Oft muss ich das nehmen."], "Wie oft muss ich das nehmen."],
    [["Kann.", "Der Techniker am Samstag kommen."], "Kann der Techniker am Samstag kommen."],
    [["OK, dann nehme ich.", "Eine Zimtschnecke."], "OK, dann nehme ich eine Zimtschnecke."],
    [["Ich.", "Komme.", "Aus Indien.", "Und Sie?"], "Ich komme aus Indien. Und Sie?"],
    [
      ["Wir bestellen Pizza und ich.", "Ich bringe Getränke mit."],
      "Wir bestellen Pizza und ich bringe Getränke mit.",
    ],
    [
      ["Ich habe angerufen, weil das.", "Wasser ist kalt."],
      "Ich habe angerufen, weil das Wasser ist kalt.",
    ],
    [
      ["Ich möchte.", "2 Brötchen und.", "Ein.", "Croissant."],
      "Ich möchte 2 Brötchen und ein Croissant.",
    ],
    [["Ich.", "Zahle mit.", "Karte."], "Ich zahle mit Karte."],
    [["Ich gehe zum.", "Arzt."], "Ich gehe zum Arzt."],
    [
      ["Ich arbeite.", "In einem kleinen Hotel am Hafen."],
      "Ich arbeite in einem kleinen Hotel am Hafen.",
    ],
    [["Ich komme.", "Am Montag um acht."], "Ich komme am Montag um acht."],
    [["Ich möchte gerne.", "Einen Termin buchen."], "Ich möchte gerne einen Termin buchen."],
    [["Ich möchte.", "Morgen einen Termin haben."], "Ich möchte morgen einen Termin haben."],
    [["Ich hätte gern.", "Einen Kaffee bitte."], "Ich hätte gern einen Kaffee bitte."],
    [["Ich suche.", "Eine Wohnung, die ruhig ist."], "Ich suche eine Wohnung, die ruhig ist."],
    [
      ["Guten Tag, ich.", "Rufe an, weil meine Heizung.", "Kaputt ist."],
      "Guten Tag, ich rufe an, weil meine Heizung kaputt ist.",
    ],
    [
      ["Ich komme später, weil der Bus.", "Heute nicht fährt und kaputt ist."],
      "Ich komme später, weil der Bus heute nicht fährt und kaputt ist.",
    ],
    [["Ich bin.", "In Hamburg geboren."], "Ich bin in Hamburg geboren."],
    [["Ich wohne im.", "2. Stock."], "Ich wohne im 2. Stock."],
    [["Es geht um.", "Meinen Termin."], "Es geht um meinen Termin."],
    [["Ich komme nicht, weil ich.", "Krank bin."], "Ich komme nicht, weil ich krank bin."],
    [
      ["Ich wollte fragen, ob.", "Sie noch Termine haben."],
      "Ich wollte fragen, ob Sie noch Termine haben.",
    ],
    [["Ich möchte gern.", "Einen Termin."], "Ich möchte gern einen Termin."],
    [
      ["Guten Tag.", "Ich möchte ...", "2 Brötchen und ...", "Einen Kaffee.", "Bitte."],
      "Guten Tag. Ich möchte 2 Brötchen und einen Kaffee, bitte.",
    ],
    [["Ich brauche ...", "2 Brezeln."], "Ich brauche 2 Brezeln."],
    [["Ich brauche 2 ...", "Brezeln."], "Ich brauche 2 Brezeln."],
    [["Mein Sohn hat ...", "Fieber."], "Mein Sohn hat Fieber."],
    [["Kann ich auch einen Kaffee.", "Haben?"], "Kann ich auch einen Kaffee haben?"],
    [["Ich möchte einen Termin.", "Machen."], "Ich möchte einen Termin machen."],
    [["Ich hätte gern ein Ciabatta.", "Bitte?"], "Ich hätte gern ein Ciabatta, bitte."],
    [["Können Sie das wiederholen?", "Bitte."], "Können Sie das wiederholen, bitte?"],
    [
      ["Ich kann nicht am Montag.", "Weil ich muss arbeiten."],
      "Ich kann nicht am Montag, weil ich muss arbeiten.",
    ],
  ])("makes one sentence of %j", (pieces, sentence) => {
    expect(say(...pieces)).toBe(sentence);
  });

  it.each([
    [["Ich komme mit.", "Wann geht es los?"]],
    [["Ja, ich kann.", "Wann passt es Ihnen?"]],
    [["Ich.", "Danke schön."]],
    [["Dankeschön.", "Auf Wiedersehen."]],
    [["Das passt.", "Bis Donnerstag."]],
    [["Ich weiß das.", "Ist das ein Problem?"]],
    [["Ich möchte.", "Ich hätte gern einen Kaffee."]],
    [["Am 3.", "Mai habe ich Zeit."]],
    [["Der Termin ist am 12.", "Danach geht es nicht."]],
    [["Um 10.", "Oder um 11."]],
    [["Kommst du mit?", "Ich habe Zeit."]],
    [["Moment …", "Ich hab's."]],
    [["Ich möchte …", "Danke, das ist alles."]],
    [["Ich brauche …", "Wie heißt das auf Deutsch?"]],
    [["Ja …", "Brötchen."]],
    [["…", "Zwei Brötchen."]],
    [["Ja.", "Weil ich krank bin."]],
    [["Ich nehme das, bitte.", "Bitte."]],
    [["Ich habe einen Termin.", "Machen."]],
    [["Ich möchte zwei Brezeln.", "Brötchen."]],
    [["Wie bitte?", "Oft verstehe ich das nicht."]],
    [["Das nehme ich.", "Danke schön."]],
    [["Dann komme ich.", "Aus welchem Haus?"]],
    [["Hallo.", "Ich."]],
    [["Ich arbeite.", "Am Wochenende schlafe ich."]],
    [["Ich komme.", "Am Bahnhof ist Stau."]],
    [["Ich arbeite.", "In Berlin wohne ich."]],
    [["Ich komme.", "Am Montag kommt mein Bruder."]],
    [["Ich komme.", "In acht Wochen soll das Paket da sein."]],
    [["Das nehme ich.", "Das ist alles."]],
    [["Ich möchte gern.", "In acht Wochen bin ich wieder da."]],
    [["Ich möchte.", "Am Montag habe ich keine Zeit."]],
    [["Ich möchte.", "Morgen ist der Termin."]],
    [["Guten Morgen.", "Ich rufe an."]],
    [["Ich weiß nicht, ob Montag.", "Das ist mir zu früh."]],
    [["Ich komme, wenn Sie möchten.", "Morgen ist gut, wie es ist."]],
    [["Das hätte ich gern.", "Das war's."]],
    [["Ich brauche das.", "Morgen komme ich wieder."]],
    [["Ja, mit.", "Danke."]],
    [["Nein, ohne.", "Ich möchte nur fragen."]],
    [["Ich möchte 2.", "Können Sie das einpacken?"]],
    [["Ich.", "Kann ich bitte mit Herrn Müller sprechen?"]],
    [["Das.", "Ist das okay?"]],
    [["Wir.", "Haben Sie noch einen Tisch?"]],
    [["Wie?", "Heißt das, ich muss noch mal kommen?"]],
    [["Für eine.", "Haben Sie noch ein Zimmer?"]],
    [["Ja, ich komme.", "In Ordnung."]],
    [["Ja, ich möchte.", "Was kostet das?"]],
    [["Ich kaufe heute ein.", "Brot haben wir noch."]],
    [["Das nehme ich.", "Ich brauche auch Milch."]],
    [["Ich weiß das.", "Das ist kein Problem."]],
    [["Ich gehe mit.", "Mit wem denn sonst?"]],
    [["Ja, das ist gut.", "Ja, das ist gut."]],
    [["Das ist mein Auto.", "Mein Name ist Costa."]],
  ])("leaves %j as they are", (pieces) => {
    expect(say(...pieces)).toBe(pieces.join(" "));
  });
});
