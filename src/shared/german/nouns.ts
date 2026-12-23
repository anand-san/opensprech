import type { Gender, Noun } from "./decline.ts";

export type Theme =
  | "person"
  | "food"
  | "drink"
  | "clothing"
  | "furniture"
  | "vehicle"
  | "place"
  | "object"
  | "appliance"
  | "paper"
  | "abstract";

export interface LexNoun extends Noun {
  theme: Theme;
  otherPlurals: string[];
  level: "A1" | "A2" | "B1" | "B2";
}

/**
 * de | gender | plural | English | level | weak ending (n-declension).
 * "-" as the plural means the noun isn't used in one.
 */
const LEXICON: Record<Theme, string> = {
  person: `
Mann|m|Männer|man|A1
Frau|f|Frauen|woman|A1
Kind|n|Kinder|child|A1
Freund|m|Freunde|friend|A1
Freundin|f|Freundinnen|friend (female)|A1
Bruder|m|Brüder|brother|A1
Schwester|f|Schwestern|sister|A1
Vater|m|Väter|father|A1
Mutter|f|Mütter|mother|A1
Arzt|m|Ärzte|doctor|A1
Ärztin|f|Ärztinnen|doctor (female)|A1
Lehrerin|f|Lehrerinnen|teacher (female)|A1
Lehrer|m|Lehrer|teacher|A1
Chef|m|Chefs|boss|A1
Chefin|f|Chefinnen|boss (female)|A1
Nachbarin|f|Nachbarinnen|neighbour (female)|A1
Nachbar|m|Nachbarn|neighbour|A2|n
Kollege|m|Kollegen|colleague|A2|n
Kollegin|f|Kolleginnen|colleague (female)|A2
Kunde|m|Kunden|customer|A2|n
Kundin|f|Kundinnen|customer (female)|A2
Vermieter|m|Vermieter|landlord|A2
Techniker|m|Techniker|technician|A2
Student|m|Studenten|student|A2|en
Mitbewohnerin|f|Mitbewohnerinnen|flatmate (female)|A2
Verkäuferin|f|Verkäuferinnen|shop assistant (female)|A2
Patient|m|Patienten|patient|B1|en`,
  food: `
Brot|n|Brote|bread|A1
Brötchen|n|Brötchen|bread roll|A1
Apfel|m|Äpfel|apple|A1
Käse|m|-|cheese|A1
Suppe|f|Suppen|soup|A1
Salat|m|Salate|salad|A1
Kuchen|m|Kuchen|cake|A1
Pizza|f|Pizzen/Pizzas|pizza|A1
Ei|n|Eier|egg|A1
Kartoffel|f|Kartoffeln|potato|A1
Banane|f|Bananen|banana|A1
Fisch|m|Fische|fish|A1
Reis|m|-|rice|A1
Butter|f|-|butter|A1
Fleisch|n|-|meat|A1
Gemüse|n|-|vegetables|A1
Nachtisch|m|Nachtische|dessert|A2
Beilage|f|Beilagen|side dish|A2`,
  drink: `
Kaffee|m|Kaffees|coffee|A1
Tee|m|Tees|tea|A1
Wasser|n|-|water|A1
Bier|n|Biere|beer|A1
Saft|m|Säfte|juice|A1
Milch|f|-|milk|A1
Wein|m|Weine|wine|A1
Limonade|f|Limonaden|lemonade|A1`,
  clothing: `
Jacke|f|Jacken|jacket|A1
Hose|f|Hosen|trousers|A1
Hemd|n|Hemden|shirt|A1
Pullover|m|Pullover|jumper|A1
Kleid|n|Kleider|dress|A1
Schuh|m|Schuhe|shoe|A1
Mantel|m|Mäntel|coat|A1
Rock|m|Röcke|skirt|A2
Mütze|f|Mützen|woolly hat|A2
Schal|m|Schals|scarf|A2
T-Shirt|n|T-Shirts|T-shirt|A1`,
  furniture: `
Tisch|m|Tische|table|A1
Stuhl|m|Stühle|chair|A1
Bett|n|Betten|bed|A1
Schrank|m|Schränke|cupboard|A1
Sofa|n|Sofas|sofa|A1
Lampe|f|Lampen|lamp|A1
Regal|n|Regale|shelf|A2
Teppich|m|Teppiche|carpet|A2
Schreibtisch|m|Schreibtische|desk|A2
Kommode|f|Kommoden|chest of drawers|B1`,
  vehicle: `
Bus|m|Busse|bus|A1
Zug|m|Züge|train|A1
Auto|n|Autos|car|A1
Fahrrad|n|Fahrräder|bicycle|A1
U-Bahn|f|U-Bahnen|underground|A1
S-Bahn|f|S-Bahnen|suburban train|A1
Straßenbahn|f|Straßenbahnen|tram|A1
Taxi|n|Taxis|taxi|A1
Schiff|n|Schiffe|ship|A2
Fähre|f|Fähren|ferry|B1`,
  place: `
Bahnhof|m|Bahnhöfe|station|A1
Supermarkt|m|Supermärkte|supermarket|A1
Schule|f|Schulen|school|A1
Park|m|Parks|park|A1
Büro|n|Büros|office|A1
Kino|n|Kinos|cinema|A1
Stadt|f|Städte|city|A1
Restaurant|n|Restaurants|restaurant|A1
Apotheke|f|Apotheken|pharmacy|A1
Bäckerei|f|Bäckereien|bakery|A1
Bank|f|Banken|bank|A1
Krankenhaus|n|Krankenhäuser|hospital|A1
Schwimmbad|n|Schwimmbäder|swimming pool|A2
Rathaus|n|Rathäuser|town hall|A2
Bibliothek|f|Bibliotheken|library|A2
Flughafen|m|Flughäfen|airport|A2
Praxis|f|Praxen|doctor's practice|A2
Keller|m|Keller|cellar|A2`,
  object: `
Schlüssel|m|Schlüssel|key|A1
Handy|n|Handys|mobile phone|A1
Tasche|f|Taschen|bag|A1
Buch|n|Bücher|book|A1
Uhr|f|Uhren|clock, watch|A1
Brille|f|Brillen|glasses|A1
Koffer|m|Koffer|suitcase|A1
Regenschirm|m|Regenschirme|umbrella|A1
Geschenk|n|Geschenke|present|A1
Foto|n|Fotos|photo|A1
Kugelschreiber|m|Kugelschreiber|pen|A2
Rucksack|m|Rucksäcke|backpack|A2
Paket|n|Pakete|parcel|A2
Karte|f|Karten|card, ticket|A1
Tasse|f|Tassen|cup|A1
Teller|m|Teller|plate|A2
Messer|n|Messer|knife|A2
Gabel|f|Gabeln|fork|A2
Löffel|m|Löffel|spoon|A2`,
  appliance: `
Computer|m|Computer|computer|A1
Kühlschrank|m|Kühlschränke|fridge|A2
Waschmaschine|f|Waschmaschinen|washing machine|A2
Heizung|f|Heizungen|heating|A2
Fernseher|m|Fernseher|television|A1
Herd|m|Herde|cooker|A2`,
  paper: `
Vertrag|m|Verträge|contract|A2
Rechnung|f|Rechnungen|bill, invoice|A1
Formular|n|Formulare|form|A1
Ausweis|m|Ausweise|ID card|A1
Pass|m|Pässe|passport|A1
Brief|m|Briefe|letter|A1
Fahrkarte|f|Fahrkarten|ticket|A1
Quittung|f|Quittungen|receipt|A2
Rezept|n|Rezepte|prescription, recipe|A2
Antrag|m|Anträge|application|B1
Bescheinigung|f|Bescheinigungen|certificate|B1
Unterschrift|f|Unterschriften|signature|A2
Zeugnis|n|Zeugnisse|school report, certificate|B1
Kündigung|f|Kündigungen|notice (of termination)|B1
Mahnung|f|Mahnungen|payment reminder|B1`,
  abstract: `
Termin|m|Termine|appointment|A1
Frage|f|Fragen|question|A1
Problem|n|Probleme|problem|A1
Idee|f|Ideen|idea|A1
Woche|f|Wochen|week|A1
Monat|m|Monate|month|A1
Jahr|n|Jahre|year|A1
Tag|m|Tage|day|A1
Urlaub|m|Urlaube|holiday|A1
Arbeit|f|Arbeiten|work|A1
Sprache|f|Sprachen|language|A1
Prüfung|f|Prüfungen|exam|A2
Gespräch|n|Gespräche|conversation|A2
Möglichkeit|f|Möglichkeiten|possibility|A2
Unterschied|m|Unterschiede|difference|B1
Erfahrung|f|Erfahrungen|experience|B1
Ergebnis|n|Ergebnisse|result|B1
Vorschlag|m|Vorschläge|suggestion|B1
Entscheidung|f|Entscheidungen|decision|B1
Voraussetzung|f|Voraussetzungen|requirement|B1
Verantwortung|f|-|responsibility|B2
Entwicklung|f|Entwicklungen|development|B2
Verhältnis|n|Verhältnisse|relationship, ratio|B2
Eindruck|m|Eindrücke|impression|B2
Wachstum|n|-|growth|B2
Reichtum|m|Reichtümer|wealth|B2
Gesellschaft|f|Gesellschaften|society|B1
Verspätung|f|Verspätungen|delay|A2
Gebühr|f|Gebühren|fee|B1
Frist|f|Fristen|deadline|B1`,
};

export const NOUNS: LexNoun[] = (Object.entries(LEXICON) as [Theme, string][]).flatMap(
  ([theme, block]) =>
    block
      .trim()
      .split("\n")
      .map((line): LexNoun => {
        const [de, g, plurals, en, level, weak] = line.split("|") as [
          string,
          Gender,
          string,
          string,
          LexNoun["level"],
          ("n" | "en")?,
        ];
        const [pl, ...otherPlurals] = plurals.split("/");
        return {
          de,
          g,
          pl: pl === "-" ? null : pl!,
          otherPlurals,
          en,
          level,
          theme,
          ...(weak && { weak }),
        };
      }),
);

export function nounsOf(...themes: Theme[]): LexNoun[] {
  return NOUNS.filter((noun) => themes.includes(noun.theme));
}

/** Endings that give the gender away, with nouns in the lexicon to show them. */
export const GENDER_CLUES: { ending: RegExp; g: Gender; rule: string }[] = [
  {
    ending: /(ung|heit|keit|schaft|ion|tät)$/,
    g: "f",
    rule: "Nouns in -ung, -heit, -keit, -schaft, -ion and -tät are always die.",
  },
  { ending: /(ei|in)$/, g: "f", rule: "Nouns in -ei and female people in -in are die." },
  { ending: /(chen|lein)$/, g: "n", rule: "Small things in -chen and -lein are always das." },
  { ending: /(ment|um)$/, g: "n", rule: "Nouns in -ment and -um are nearly always das." },
  { ending: /(ling|ismus|or|ig)$/, g: "m", rule: "Nouns in -ling, -ismus, -or and -ig are der." },
  { ending: /e$/, g: "f", rule: "About nine in ten things ending in -e are die." },
];

export function genderClue(noun: Noun): string | null {
  const clue = GENDER_CLUES.find((c) => c.ending.test(noun.de));
  return clue && clue.g === noun.g ? clue.rule : null;
}
