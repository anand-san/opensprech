import { describe, expect, it } from "vite-plus/test";

import { isIn } from "@/shared/german/spot.ts";

const GERMAN =
  "Du hast zwei Brötchen bestellt und nach dem Preis gefragt. Ein anderes süßes Gebäck und die Bezahlung mit der Karte sind offen geblieben; stattdessen kam ein Gespräch über den gestrigen Besuch.";

describe("the language of an explanation", () => {
  it("notices German where another language was asked for", () => {
    for (const language of ["tr", "en", "fr", "pl", "uk", "ar", "hi", "zh"] as const) {
      expect(isIn(GERMAN, language), language).toBe(false);
    }
    expect(isIn(GERMAN, "de")).toBe(true);
  });

  it("lets explanations quote German", () => {
    for (const [language, text] of [
      ["en", "'mit' takes the dative: 'der Bus' becomes 'dem Bus', so say 'mit dem Bus'."],
      ["en", "der Termin is masculine: einen Termin."],
      ["en", "You ordered in the bar, was that hard? Die Bar is open in an hour, so ask again."],
      ["tr", "İki Brötchen sipariş ettin ve fiyatını sordun. Kartla ödemek için bir kez daha sor."],
      ["pl", "Czasownik 'bitten' łączy się z przyimkiem 'um': 'jemanden um etwas bitten'."],
      ["ar", "بعد 'mit' يأتي Dativ دائما، لذلك نقول 'mit dem Bus' وليس 'mit den Bus'."],
      ["hi", "जगह बताने के लिए 'in' के साथ Dativ आता है, इसलिए 'in der dritten Etage' सही है।"],
      ["zh", "介词 'mit' 后面用第三格，所以要说 'mit dem Bus'，不能说 'mit den Bus'。"],
      ["fr", "Tu as réservé une table pour samedi. Il reste à donner ton nom et ton numéro."],
    ] as const) {
      expect(isIn(text, language), text).toBe(true);
    }
  });
});
