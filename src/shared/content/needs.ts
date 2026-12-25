/**
 * What a learning plan is made of: what can be coming up for somebody, and the
 * scenes, the drill and the words that go with it. The rules are in
 * src/worker/lib/learning-plan.ts. A new scene belongs in one of these lists,
 * where it fits: they're picked from the front.
 */
import type { Goal, Level } from "../api.ts";
import type { TopicId } from "./topics.ts";

export const NEED_IDS = [
  "home",
  "health",
  "office",
  "people",
  "everyday",
  "colleagues",
  "calls",
  "interview",
  "partner",
  "dates",
  "family",
  "any",
  "exam",
] as const;
export type NeedId = (typeof NEED_IDS)[number];

/** What happens when somebody speaks German to them. */
export const EASE_IDS = ["fine", "freeze", "english"] as const;
export type Ease = (typeof EASE_IDS)[number];

interface Option {
  id: NeedId;
  title: string;
  text: string;
}

const ANYTHING: Option = { id: "any", title: "Nothing special", text: "A bit of everything." };
const EVERYDAY: Option = {
  id: "everyday",
  title: "Shops and getting around",
  text: "Ordering, paying, asking the way.",
};

/** The second question, for each answer to the first. */
export const COMING_UP: Record<Goal, { title: string; options: Option[] }> = {
  life: {
    title: "What's coming up?",
    options: [
      { id: "home", title: "My flat", text: "The landlord, repairs, the neighbours." },
      { id: "health", title: "The doctor", text: "An appointment, the pharmacy, calling in sick." },
      { id: "office", title: "An office or a bank", text: "Registering, papers, contracts." },
      { id: "people", title: "Meeting people", text: "Friends, other parents, parties." },
      EVERYDAY,
      ANYTHING,
    ],
  },
  work: {
    title: "What's coming up at work?",
    options: [
      {
        id: "colleagues",
        title: "Talking to colleagues",
        text: "The first days, the kitchen, a one-on-one.",
      },
      { id: "calls", title: "Calls and meetings", text: "Speaking while everybody listens." },
      { id: "interview", title: "A job interview", text: "Who you are and what you can do." },
      ANYTHING,
    ],
  },
  love: {
    title: "Who do you want to talk to?",
    options: [
      { id: "partner", title: "My partner", text: "Dinner, Saturdays, and making up again." },
      { id: "dates", title: "Somebody new", text: "The first date, and the second." },
      { id: "family", title: "Their family", text: "Coffee and cake with the parents." },
      ANYTHING,
    ],
  },
  fun: {
    title: "What sounds good?",
    options: [
      { id: "people", title: "Meeting people", text: "Friends, parties, the sports club." },
      EVERYDAY,
      { id: "any", title: "A bit of everything", text: "Whatever comes up." },
    ],
  },
  exam: {
    title: "Which exam?",
    options: [{ id: "exam", title: "An exam", text: "" }],
  },
};

const optionOf = (goal: Goal, need: NeedId) => COMING_UP[goal].options.find((o) => o.id === need);
export const needFits = (goal: Goal, need: NeedId) => optionOf(goal, need) !== undefined;
export const needTitle = (goal: Goal, need: NeedId) => optionOf(goal, need)?.title ?? "";

/** What's coming up for them, also when the goal has changed since they said so. */
export const needFor = (goal: Goal, need: NeedId): NeedId =>
  needFits(goal, need) ? need : goal === "exam" ? "exam" : "any";

export interface Need {
  /** "For {topic}. We'd start you at A2." */
  topic: string;
  scenes: Record<Level, string[]>;
  /** The drill in between, when nothing they got wrong is a better one. */
  focus: Record<Level, TopicId>;
  /** The starter set of words (decks.ts). */
  deck: string;
  /** Their own conversation, as a first draft. */
  own?: { text: string; mode: "in-person" | "outgoing-call" };
}

/** The level of a focus isn't above the one it's for, and every scene is listed under its own. */
export const NEEDS: Record<NeedId, Need> = {
  home: {
    topic: "your flat and the people around it",
    scenes: {
      A1: ["neu-im-haus"],
      A2: [
        "paket-beim-nachbarn",
        "rauchmelder-wartung-anruf",
        "elektriker-kommt-spaeter",
        "schluessel-nachmachen",
      ],
      B1: [
        "hausverwaltung-heizung-kalt",
        "handwerker-wasserhahn",
        "treppenhaus-nachbar-fahrrad",
        "wohnungsbesichtigung",
        "laermbeschwerde-nachbar",
        "muelltrennung-hausmeister",
        "wg-besichtigung",
      ],
      B2: ["nebenkosten-streit", "vermieter-eigenbedarf", "wasserschaden-versicherung"],
    },
    focus: { A1: "modal", A2: "verb-last", B1: "indirect-questions", B2: "connectors" },
    deck: "wohnung",
    own: {
      text: "I have to call my landlord. Something in my flat is broken, and I want a date for the repair.",
      mode: "outgoing-call",
    },
  },
  health: {
    topic: "the doctor and the pharmacy",
    scenes: {
      A1: ["arztpraxis-anmeldung"],
      A2: [
        "hausarzt-neuer-termin",
        "apotheke-erkaeltung",
        "zahnarzt-termin-verschieben",
        "zahnarzt-anmeldung-zahnreinigung",
        "physiotherapie-termine",
      ],
      B1: [
        "hausarzt-krankschreibung",
        "kinderarzt-fieber",
        "praxis-ruft-blutwerte",
        "krankenkasse-ruft-an",
        "krankmeldung-beim-teamleiter",
      ],
      B2: ["facharzt-knie-op"],
    },
    focus: { A1: "present", A2: "time-prepositions", B1: "indirect-questions", B2: "passive" },
    deck: "arzt",
    own: {
      text: "I have a doctor's appointment. I want to say what's wrong and ask what I should do.",
      mode: "in-person",
    },
  },
  office: {
    topic: "offices, papers and contracts",
    scenes: {
      A1: ["arztpraxis-anmeldung"],
      A2: ["post-paket-ausland", "vhs-kurs-anmelden"],
      B1: [
        "buergeramt-anmeldung",
        "auslaenderbehoerde-verlaengerung",
        "bank-girokonto-eroeffnen",
        "steuer-id-nicht-angekommen",
        "krankenkasse-ruft-an",
        "handyvertrag-kuendigen",
      ],
      B2: ["anerkennung-beratung", "wasserschaden-versicherung", "nebenkosten-streit"],
    },
    focus: { A1: "modal", A2: "perfekt", B1: "indirect-questions", B2: "n-declension" },
    deck: "amt",
    own: {
      text: "I have an appointment at an office. I want to hand in my papers and ask what's still missing.",
      mode: "in-person",
    },
  },
  everyday: {
    topic: "shops, cafés and getting around",
    scenes: {
      A1: [
        "cafe-kaffee-bestellen",
        "baeckerei-morgens",
        "nach-dem-weg-fragen",
        "supermarkt-wo-ist",
        "wochenmarkt-obst",
        "kleidung-anprobieren",
        "pizza-telefon",
      ],
      A2: [
        "spaeti-kartenzahlung",
        "wirtshaus-bestellen",
        "supermarkt-kasse-angebot",
        "restaurant-tisch-reservieren",
        "friseur-etwas-kuerzer",
        "geschenk-umtauschen",
        "pfandautomat-voll",
        "taxi-umleitung",
      ],
      B1: [
        "fundbuero-rucksack",
        "db-reisezentrum-zugausfall",
        "internet-stoerung-hotline",
        "fahrkartenkontrolle-deutschlandticket",
        "handyvertrag-kuendigen",
      ],
      B2: ["wasserschaden-versicherung", "nebenkosten-streit"],
    },
    focus: { A1: "akkusativ", A2: "dativ", B1: "konjunktiv", B2: "connectors" },
    deck: "einkaufen",
    own: {
      text: "I want to take back something I bought. It's broken, and I can't find the receipt.",
      mode: "in-person",
    },
  },
  people: {
    topic: "getting to know people",
    scenes: {
      A1: ["deutschkurs-kennenlernen", "verabredung-kino", "spielplatz-schaufel", "neu-im-haus"],
      A2: [
        "sportverein-probetraining",
        "kneipe-fussball",
        "sprachtandem-erstes-treffen",
        "gym-leg-press",
      ],
      B1: [
        "hausparty-verwechslung",
        "zug-stillstand-mitreisender",
        "kita-elterngespraech",
        "treppenhaus-nachbar-fahrrad",
        "wg-besichtigung",
      ],
      B2: ["stammtisch-diskussion", "elternabend-klassenfahrt"],
    },
    focus: { A1: "verb-second", A2: "perfekt", B1: "relative", B2: "connectors" },
    deck: "smalltalk",
    own: {
      text: "I'm invited to a party where everybody speaks German. I only know one person there.",
      mode: "in-person",
    },
  },
  colleagues: {
    topic: "the people you work with",
    scenes: {
      A1: ["arbeit-erster-tag", "arbeit-schicht-tauschen"],
      A2: ["kaffeekueche-kaffeekasse", "kollegen-geburtstag-sammeln"],
      B1: [
        "besprechungsraum-doppelt-gebucht",
        "krankmeldung-beim-teamleiter",
        "kollege-ruft-aus-dem-zug",
        "firmenfest-du-angebot",
        "personalabteilung-ruft-an",
        "it-helpdesk-gesperrt",
      ],
      B2: ["feedbackgespraech-konflikt", "gehaltsgespraech", "kunde-lieferung-verspaetet"],
    },
    focus: { A1: "verb-second", A2: "verb-last", B1: "konjunktiv", B2: "passive" },
    deck: "arbeit",
    own: {
      text: "I have a one-on-one with my manager. I want to say that I have too much on my plate.",
      mode: "in-person",
    },
  },
  calls: {
    topic: "calls and meetings",
    scenes: {
      A1: ["pizza-telefon", "arbeit-schicht-tauschen"],
      A2: ["restaurant-tisch-reservieren", "kollegen-geburtstag-sammeln"],
      B1: [
        "kollege-ruft-aus-dem-zug",
        "it-helpdesk-gesperrt",
        "personalabteilung-ruft-an",
        "krankmeldung-beim-teamleiter",
        "besprechungsraum-doppelt-gebucht",
      ],
      B2: ["kunde-lieferung-verspaetet", "feedbackgespraech-konflikt"],
    },
    focus: { A1: "modal", A2: "verb-last", B1: "indirect-questions", B2: "n-declension" },
    deck: "telefon",
    own: {
      text: "I have to give a short update in a meeting in German. Something is late, and I want to say why.",
      mode: "in-person",
    },
  },
  interview: {
    topic: "your job interview",
    scenes: {
      A1: ["arbeit-erster-tag", "deutschkurs-kennenlernen"],
      A2: ["sportverein-probetraining", "kaffeekueche-kaffeekasse"],
      B1: ["wg-besichtigung", "personalabteilung-ruft-an", "firmenfest-du-angebot"],
      B2: ["vorstellungsgespraech", "gehaltsgespraech"],
    },
    focus: { A1: "present", A2: "perfekt", B1: "konjunktiv", B2: "connectors" },
    deck: "arbeit",
    own: {
      text: "I have a job interview. I want to say who I am, what I can do, and why I want the job.",
      mode: "in-person",
    },
  },
  partner: {
    topic: "the two of you",
    scenes: {
      A1: ["paar-was-essen-wir", "paar-samstag", "paar-restaurant-zu-zweit"],
      A2: [
        "paar-abwasch",
        "paar-urlaub-planen",
        "paar-regen-im-urlaub",
        "paar-jahrestag-vergessen",
      ],
      B1: [
        "paar-zusammenziehen",
        "paar-immer-am-handy",
        "paar-nach-dem-streit",
        "paar-hotel-einzelbetten",
      ],
      B2: ["paar-jobangebot-andere-stadt", "paar-ohne-zu-fragen"],
    },
    focus: { A1: "modal", A2: "verb-last", B1: "konjunktiv", B2: "connectors" },
    deck: "smalltalk",
    own: {
      text: "I want to tell my partner in German that I'd like us to spend more evenings together.",
      mode: "in-person",
    },
  },
  dates: {
    topic: "a date",
    scenes: {
      A1: ["date-erstes-treffen", "verabredung-kino", "cafe-kaffee-bestellen"],
      A2: ["date-zweites-treffen", "restaurant-tisch-reservieren", "kneipe-fussball"],
      B1: ["hausparty-verwechslung", "zug-stillstand-mitreisender"],
      B2: ["stammtisch-diskussion"],
    },
    focus: { A1: "verb-second", A2: "perfekt", B1: "relative", B2: "connectors" },
    deck: "smalltalk",
    own: {
      text: "I have a first date. I want to say something about myself and ask good questions.",
      mode: "in-person",
    },
  },
  family: {
    topic: "your partner's family",
    scenes: {
      A1: ["neu-im-haus", "deutschkurs-kennenlernen"],
      A2: ["wirtshaus-bestellen", "kneipe-fussball", "sportverein-probetraining"],
      B1: ["paar-bei-den-eltern", "treppenhaus-nachbar-fahrrad"],
      B2: ["stammtisch-diskussion", "elternabend-klassenfahrt"],
    },
    focus: { A1: "present", A2: "perfekt", B1: "verb-preposition", B2: "connectors" },
    deck: "smalltalk",
    own: {
      text: "I'm meeting my partner's parents for the first time. They only speak German.",
      mode: "in-person",
    },
  },
  any: {
    topic: "a bit of everything",
    scenes: {
      A1: [
        "cafe-kaffee-bestellen",
        "neu-im-haus",
        "baeckerei-morgens",
        "nach-dem-weg-fragen",
        "deutschkurs-kennenlernen",
      ],
      A2: [
        "paket-beim-nachbarn",
        "spaeti-kartenzahlung",
        "hausarzt-neuer-termin",
        "sportverein-probetraining",
        "friseur-etwas-kuerzer",
      ],
      B1: [
        "zug-stillstand-mitreisender",
        "hausverwaltung-heizung-kalt",
        "fundbuero-rucksack",
        "hausparty-verwechslung",
      ],
      B2: ["stammtisch-diskussion", "nebenkosten-streit", "elternabend-klassenfahrt"],
    },
    focus: { A1: "verb-second", A2: "perfekt", B1: "konjunktiv", B2: "connectors" },
    deck: "ankommen",
  },
  exam: {
    topic: "your exam",
    scenes: {
      A1: ["deutschkurs-kennenlernen", "verabredung-kino", "wochenmarkt-obst"],
      A2: [
        "sportverein-probetraining",
        "vhs-kurs-anmelden",
        "kollegen-geburtstag-sammeln",
        "restaurant-tisch-reservieren",
      ],
      B1: [
        "besprechungsraum-doppelt-gebucht",
        "zug-stillstand-mitreisender",
        "hausparty-verwechslung",
        "kita-elterngespraech",
      ],
      B2: ["stammtisch-diskussion", "elternabend-klassenfahrt", "feedbackgespraech-konflikt"],
    },
    focus: { A1: "modal", A2: "verb-last", B1: "konjunktiv", B2: "connectors" },
    deck: "pruefung",
  },
};

/** Whoever needs German at work or at home gets that, also with nothing special coming up. */
export const listFor = (goal: Goal, need: NeedId): Need =>
  NEEDS[
    need !== "any" ? need : goal === "work" ? "colleagues" : goal === "love" ? "partner" : "any"
  ];

/** Everybody's first cards at A1 are the same. `title`: what the set is about, without loading it. */
export const DECK_TITLES: Record<string, string> = {
  ankommen: "Your first week",
  einkaufen: "Shops and restaurants",
  wohnung: "Finding and keeping a flat",
  amt: "Offices and paperwork",
  arzt: "Feeling ill",
  telefon: "Phrases that save a call",
  arbeit: "Meetings, colleagues, bosses",
  smalltalk: "Sounding like a person",
  pruefung: "Phrases that carry an oral exam",
};
export const deckFor = (goal: Goal, need: NeedId, level: Level) =>
  level === "A1" ? "ankommen" : listFor(goal, need).deck;

/** They speak English, and you bring them back to German. */
export const ENGLISH: Partial<Record<Goal, Partial<Record<Level, string>>>> & {
  life: Partial<Record<Level, string>>;
} = {
  life: {
    A1: "cafe-antwortet-englisch",
    A2: "apotheke-antwortet-englisch",
    B1: "party-will-englisch-ueben",
  },
  love: { A2: "paar-ab-heute-deutsch" },
  work: { B1: "mittagspause-auf-englisch", B2: "meeting-auf-englisch" },
};
export const englishScene = (goal: Goal, level: Level) =>
  ENGLISH[goal]?.[level] ?? ENGLISH.life[level];

/** What a conversation they've had was about, so nobody asks again. `goal` first, if they've named one. */
export function playedFor(sceneId: string, goal?: Goal): { goal: Goal; need: NeedId } | null {
  const [id = ""] = sceneId.split("/");
  const goals: Goal[] = [...(goal ? [goal] : []), "life", "work", "love"];
  for (const g of goals) {
    for (const { id: need } of COMING_UP[g].options) {
      if (need === "any" || need === "exam") continue;
      if (Object.values(NEEDS[need].scenes).some((scenes) => scenes.includes(id))) {
        return { goal: g, need };
      }
    }
  }
  return null;
}
