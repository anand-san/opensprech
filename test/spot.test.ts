import { describe, expect, it } from "vite-plus/test";

import { isIn, spokenLanguage } from "@/shared/german/spot.ts";
import { LANGUAGE_CODES } from "@/shared/languages.ts";

const GERMAN =
  "Du hast zwei Brötchen bestellt und nach dem Preis gefragt. Ein anderes süßes Gebäck und die Bezahlung mit der Karte sind offen geblieben; stattdessen kam ein Gespräch über den gestrigen Besuch.";

describe("the language somebody speaks", () => {
  it("tells English from German, also in short or mixed lines", () => {
    for (const line of [
      "Cappuccino is fine. Croissants are all gone today, sorry.",
      "Okay, to stay. So, no croissant today, cinnamon roll or banana bread instead?",
      "Thanks! So, how are things going for you at the moment? Everything okay with the team?",
      "Hey, good timing. We've got five minutes before the client call.",
      "One cappuccino, please.",
      "Bar or card?",
      "Twice a day, after food.",
      "Awesome! Sounds like a plan. Shall we practise?",
      "Look, five minutes left. Client call starts soon.",
      "Fine, let's talk.",
      "Okay, I hear you. But what if something comes up in the Besprechung?",
    ])
      expect(spokenLanguage(line), line).toBe("en");
    for (const line of [
      "Klar, dann Deutsch. Croissants sind leider alle weg.",
      "Hallo! Was möchtest du?",
      "Ich möchte einen Coffee to go.",
      "Mit Karte, bitte.",
      "Kim.",
      "In Ordnung.",
      "In fünf Minuten!",
      "Okay, super, danke!",
      "Okay, zwei Tabletten.",
      "Alles klar, bis gleich im Meeting. Tschüss!",
      "Das Meeting ist um zehn, okay?",
      "",
    ])
      expect(spokenLanguage(line), line).not.toBe("en");
  });
});

describe("the language of an explanation", () => {
  it("notices German where another language was asked for", () => {
    for (const language of LANGUAGE_CODES.filter((code) => code !== "de")) {
      expect(isIn(GERMAN, language), language).toBe(false);
    }
    expect(isIn(GERMAN, "de")).toBe(true);
  });

  it("isn't fooled by quotes around it", () => {
    const text =
      "Nach 'weil' steht das Verb immer am Ende, also sagt man hier 'weil ich krank bin'.";
    for (const language of ["en", "tr", "uk", "zh"] as const) {
      expect(isIn(text, language), language).toBe(false);
    }
  });

  it("lets explanations quote German", () => {
    for (const [language, text] of [
      ["en", "'mit' takes the dative: 'der Bus' becomes 'dem Bus', so say 'mit dem Bus'."],
      ["en", "der Termin is masculine: einen Termin."],
      ["en", "With mit you need the dative: der Bus becomes dem Bus, so say mit dem Bus."],
      ["en", "Use der Termin with dem, not den, after mit here."],
      ["zh", "这是 Ausländerbehörde 发来的关于 Aufenthaltserlaubnis 和 Krankenversicherung 的信。"],
      ["zh", "这里要用 Akkusativ：Ich brauche einen Termin，而不是 ein Termin。"],
      ["it", "Dopo mit ci vuole il dativo: der Bus diventa dem Bus, quindi mit dem Bus."],
      ["ro", "După mit urmează dativul: der Bus devine dem Bus, deci spui mit dem Bus."],
      ["pt", "Depois de mit vem o dativo: der Bus vira dem Bus, então se diz mit dem Bus."],
      ["vi", "Sau mit là cách 3: der Bus thành dem Bus, nên bạn nói mit dem Bus."],
      ["en", "You ordered in the bar, was that hard? Die Bar is open in an hour, so ask again."],
      ["tr", "İki Brötchen sipariş ettin ve fiyatını sordun. Kartla ödemek için bir kez daha sor."],
      ["pl", "Czasownik 'bitten' łączy się z przyimkiem 'um': 'jemanden um etwas bitten'."],
      ["ar", "بعد 'mit' يأتي Dativ دائما، لذلك نقول 'mit dem Bus' وليس 'mit den Bus'."],
      ["hi", "जगह बताने के लिए 'in' के साथ Dativ आता है, इसलिए 'in der dritten Etage' सही है।"],
      ["zh", "介词 'mit' 后面用第三格，所以要说 'mit dem Bus'，不能说 'mit den Bus'。"],
      ["en", "Try asking: 'Haben Sie noch einen Termin für mich frei?'"],
      ["en", "Use dative here: 'Ich fahre mit dem Bus zur Arbeit.'"],
      ["en", "Don't say „ich habe Termin“, it's „Ich habe einen Termin um zehn beim Arzt“."],
      ["zh", "可以说：“Haben Sie noch einen Termin für mich frei, vielleicht am Montag?”"],
      ["fr", "Tu as réservé une table pour samedi. Il reste à donner ton nom et ton numéro."],
    ] as const) {
      expect(isIn(text, language), text).toBe(true);
    }
  });
});
