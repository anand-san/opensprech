/**
 * The grammar topics: what the rule is, and exercises written by hand.
 * Topics with a generator (src/shared/training/generate.ts) never run out;
 * the others draw on these lists.
 *
 * Ids are stored with mistakes and progress, so never rename one.
 */
import type { Exercise } from "../exercise.ts";

export type Block =
  | { p: string }
  | { tip: string }
  | { examples: [de: string, en: string][] }
  | { table: { head: string[]; rows: string[][] } };

export interface Topic {
  id: TopicId;
  level: "A1" | "A2" | "B1" | "B2";
  title: string;
  /** The German name, as courses and exams use it. */
  de: string;
  /** The rule in one breath. */
  rule: string;
  blocks: Block[];
  exercises: Exercise[];
}

export const TOPIC_IDS = [
  "gender",
  "present",
  "akkusativ",
  "negation",
  "verb-second",
  "modal",
  "separable",
  "plural",
  "perfekt",
  "dativ",
  "two-way",
  "possessive",
  "verb-last",
  "reflexive",
  "comparison",
  "praeteritum",
  "adjectives",
  "relative",
  "konjunktiv",
  "zu-infinitive",
  "verb-preposition",
  "passive",
  "genitive",
  "indirect-questions",
  "connectors",
  "n-declension",
] as const;
export type TopicId = (typeof TOPIC_IDS)[number];

export function isTopicId(value: string): value is TopicId {
  return (TOPIC_IDS as readonly string[]).includes(value);
}

/* Short forms, so the lists below read like a workbook. */
type Extra = { why?: string; en?: string };

const list = (topic: TopicId, items: ((topic: TopicId) => Exercise)[]) =>
  items.map((make) => make(topic));

const choose =
  (sentence: string, answer: string, others: string[], extra: Extra = {}) =>
  (topic: TopicId): Exercise => ({
    type: "choice",
    topic,
    sentence,
    answer,
    options: [answer, ...others],
    ...extra,
  });

/** Answers per gap; alternatives inside one gap are separated by "|". */
const gap =
  (sentence: string, answers: string[], extra: Extra & { hint?: string } = {}) =>
  (topic: TopicId): Exercise => ({
    type: "gap",
    topic,
    sentence,
    answers: answers.map((a) => a.split("|")),
    ...extra,
  });

const order =
  (answer: string, en: string, extra: { why?: string; also?: string[] } = {}) =>
  (topic: TopicId): Exercise => ({ type: "order", topic, answer, en, ...extra });

const fix =
  (wrong: string, answers: string[], why: string) =>
  (topic: TopicId): Exercise => ({ type: "fix", topic, wrong, answers, why });

const say =
  (prompt: string, answers: string[], why?: string) =>
  (topic: TopicId): Exercise => ({
    type: "translate",
    topic,
    prompt,
    answers,
    ...(why && { why }),
  });

export const TOPICS: Topic[] = [
  {
    id: "gender",
    level: "A1",
    title: "der, die or das",
    de: "Artikel",
    rule: "Every noun has a gender. Learn the article as part of the word.",
    blocks: [
      {
        p: "The gender rarely follows from the meaning, but the **ending** often gives it away. These clues cover a large share of German nouns.",
      },
      {
        table: {
          head: ["die", "das", "der"],
          rows: [
            ["-ung: die Wohnung", "-chen: das Brötchen", "-er (people, tools): der Lehrer"],
            ["-heit, -keit: die Möglichkeit", "-lein: das Fräulein", "-ling: der Frühling"],
            ["-schaft: die Freundschaft", "-ment: das Dokument", "-ismus: der Tourismus"],
            ["-ion, -tät: die Situation", "-um: das Museum", "-or: der Motor"],
            ["-ei: die Bäckerei", "verbs as nouns: das Essen", "days, months: der Montag"],
          ],
        },
      },
      {
        tip: "In a compound, the **last** word decides: der Tisch, so der Schreib**tisch**. Die Karte, so die Fahr**karte**.",
      },
    ],
    exercises: list("gender", [
      choose("___ Wohnung ist hell.", "Die", ["Der", "Das"], { why: "Nouns in -ung are die." }),
      choose("___ Mädchen spielt im Hof.", "Das", ["Die", "Der"], {
        why: "Everything in -chen is das, even a girl.",
      }),
      choose("___ Haustür ist zu.", "Die", ["Der", "Das"], {
        why: "The last part decides: die Tür, so die Haustür.",
      }),
      choose("___ Essen schmeckt gut.", "Das", ["Der", "Die"], {
        why: "A verb used as a noun is das: essen, das Essen.",
      }),
      choose("___ Dienstag passt mir gut.", "Der", ["Die", "Das"], {
        why: "Days, months and seasons are der.",
      }),
    ]),
  },
  {
    id: "present",
    level: "A1",
    title: "Verb endings",
    de: "Präsens",
    rule: "ich -e, du -st, er/sie/es -t, wir -en, ihr -t, sie/Sie -en.",
    blocks: [
      {
        table: {
          head: ["", "machen", "fahren", "sprechen", "arbeiten"],
          rows: [
            ["ich", "mache", "fahre", "spreche", "arbeite"],
            ["du", "machst", "**fährst**", "**sprichst**", "arbeit**e**st"],
            ["er/sie/es", "macht", "**fährt**", "**spricht**", "arbeit**e**t"],
            ["wir", "machen", "fahren", "sprechen", "arbeiten"],
            ["ihr", "macht", "fahrt", "sprecht", "arbeit**e**t"],
            ["sie/Sie", "machen", "fahren", "sprechen", "arbeiten"],
          ],
        },
      },
      {
        p: "Some verbs change their vowel, but only with **du** and **er/sie/es**: a → ä (fahren, schlafen), e → i (essen, helfen), e → ie (lesen, sehen).",
      },
      { tip: "After -t or -d, an extra **e** makes the ending audible: du arbeitest, er findet." },
    ],
    exercises: list("present", [
      gap("Wo ___ du?", ["wohnst"], { hint: "wohnen", en: "Where do you live?" }),
      gap("Meine Schwester ___ gern Krimis.", ["liest"], {
        hint: "lesen",
        why: "lesen changes e to ie with er/sie/es.",
      }),
      gap("___ ihr heute Abend Zeit?", ["Habt"], { hint: "haben", why: "ihr habt." }),
      gap("Er ___ jeden Tag acht Stunden.", ["arbeitet"], {
        hint: "arbeiten",
        why: "The stem ends in -t, so an e goes in between.",
      }),
      fix(
        "Du sprecht sehr gut Deutsch.",
        ["Du sprichst sehr gut Deutsch."],
        "sprechen changes e to i with du: du sprichst.",
      ),
    ]),
  },
  {
    id: "akkusativ",
    level: "A1",
    title: "The object: den, einen",
    de: "Akkusativ",
    rule: "Only der changes: der → den, ein → einen. die and das stay as they are.",
    blocks: [
      {
        p: "The thing the action happens to stands in the accusative. Ask **wen oder was?** Ich kaufe – was? – **einen** Tisch.",
      },
      {
        table: {
          head: ["", "der", "die", "das", "plural"],
          rows: [
            ["Nominativ", "der / ein", "die / eine", "das / ein", "die / –"],
            ["Akkusativ", "**den / einen**", "die / eine", "das / ein", "die / –"],
          ],
        },
      },
      { p: "These prepositions always take the accusative: **durch, für, gegen, ohne, um**." },
      { tip: "**es gibt** takes the accusative too: Gibt es hier **einen** Supermarkt?" },
    ],
    exercises: list("akkusativ", [
      choose("Gibt es hier ___ Geldautomaten?", "einen", ["ein", "einem"], {
        why: "es gibt takes the accusative: der Automat, einen Automaten.",
      }),
      choose("Das Geschenk ist für ___ Chef.", "den", ["der", "dem"], {
        why: "für always takes the accusative.",
      }),
      choose("Ohne ___ Ausweis geht es nicht.", "den", ["der", "dem"], {
        why: "ohne always takes the accusative.",
      }),
      fix(
        "Ich brauche ein Termin.",
        ["Ich brauche einen Termin."],
        "der Termin is the object, so ein becomes einen.",
      ),
      fix(
        "Ich habe der Schlüssel verloren.",
        ["Ich habe den Schlüssel verloren."],
        "der Schlüssel is the object, so der becomes den.",
      ),
      say(
        "I'd like a coffee.",
        [
          "Ich möchte einen Kaffee.",
          "Ich hätte gern einen Kaffee.",
          "Ich hätte gerne einen Kaffee.",
          "Einen Kaffee, bitte.",
        ],
        "der Kaffee is what you want, so: einen Kaffee.",
      ),
    ]),
  },
  {
    id: "negation",
    level: "A1",
    title: "nicht or kein",
    de: "Negation",
    rule: "kein replaces ein or no article. Everything else takes nicht.",
    blocks: [
      {
        examples: [
          ["Ich habe **ein** Auto. → Ich habe **kein** Auto.", "I don't have a car."],
          ["Ich trinke Kaffee. → Ich trinke **keinen** Kaffee.", "I don't drink coffee."],
          ["Das ist **mein** Auto. → Das ist **nicht** mein Auto.", "That's not my car."],
          ["Ich komme heute **nicht**.", "I'm not coming today."],
        ],
      },
      {
        p: "**nicht** goes to the end of a simple sentence, but before an adjective, a place, or the second verb: Das ist **nicht** teuer. Ich fahre **nicht** nach Köln. Ich kann **nicht** kommen.",
      },
      {
        tip: "kein takes the same endings as ein: kein Termin, **keinen** Termin, mit **keinem** Termin.",
      },
    ],
    exercises: list("negation", [
      choose("Ich habe heute ___ Zeit.", "keine", ["nicht", "kein"], {
        why: "die Zeit has no article here, so it takes keine.",
      }),
      choose("Das ist ___ mein Koffer.", "nicht", ["kein", "keinen"], {
        why: "mein stays, so the sentence takes nicht.",
      }),
      choose("Wir haben leider ___ Tisch mehr frei.", "keinen", ["kein", "nicht"], {
        why: "der Tisch is the object: keinen Tisch.",
      }),
      choose("Das Essen ist ___ scharf.", "nicht", ["kein", "keins"], {
        why: "Adjectives take nicht.",
      }),
      choose("Ich esse ___ Fleisch.", "kein", ["nicht", "keinen"], {
        why: "das Fleisch without an article: kein Fleisch.",
      }),
      choose("Er kommt heute ___.", "nicht", ["kein", "keiner"], {
        why: "The verb is what's denied, so nicht.",
      }),
      order("Ich kann morgen nicht kommen.", "I can't come tomorrow.", {
        why: "nicht stands before the second verb.",
        also: ["Morgen kann ich nicht kommen."],
      }),
      fix("Ich habe nicht ein Auto.", ["Ich habe kein Auto."], "nicht ein is always kein."),
      fix(
        "Ich verstehe kein.",
        ["Ich verstehe nicht.", "Ich verstehe das nicht."],
        "kein needs a noun. The verb alone takes nicht.",
      ),
      say("I don't have a question.", ["Ich habe keine Frage."], "die Frage, so keine."),
      say("That is not correct.", [
        "Das ist nicht richtig.",
        "Das stimmt nicht.",
        "Das ist nicht korrekt.",
      ]),
    ]),
  },
  {
    id: "verb-second",
    level: "A1",
    title: "The verb comes second",
    de: "Verbposition",
    rule: "Whatever opens the sentence, the verb is the second element.",
    blocks: [
      {
        examples: [
          ["Ich **muss** am Donnerstag arbeiten.", "I have to work on Thursday."],
          ["Am Donnerstag **muss** ich arbeiten.", "On Thursday I have to work."],
          ["Deshalb **komme** ich später.", "That's why I'm coming later."],
        ],
      },
      {
        p: "Start with a time, a place or a word like **dann** or **deshalb**, and the subject moves behind the verb. An element can be several words long: **Am nächsten Donnerstag um acht** muss ich arbeiten.",
      },
      {
        tip: "**und, aber, oder, denn, sondern** don't count. After them the order starts fresh: …, aber ich **komme** später.",
      },
    ],
    exercises: list("verb-second", [
      order("Am Donnerstag muss ich arbeiten.", "On Thursday I have to work.", {
        also: ["Ich muss am Donnerstag arbeiten."],
      }),
      order("Morgen fahre ich nach Hamburg.", "Tomorrow I'm going to Hamburg.", {
        also: ["Ich fahre morgen nach Hamburg."],
      }),
      order("Heute Abend gehen wir ins Kino.", "We're going to the cinema tonight.", {
        also: ["Wir gehen heute Abend ins Kino."],
      }),
      order("Dann warte ich auf den Techniker.", "Then I'll wait for the technician.", {
        also: ["Ich warte dann auf den Techniker."],
      }),
      order("Leider habe ich am Montag keine Zeit.", "Unfortunately I have no time on Monday.", {
        also: [
          "Am Montag habe ich leider keine Zeit.",
          "Ich habe am Montag leider keine Zeit.",
          "Ich habe leider am Montag keine Zeit.",
        ],
      }),
      order("Nächste Woche habe ich eine Prüfung.", "I have an exam next week.", {
        also: ["Ich habe nächste Woche eine Prüfung."],
      }),
      fix(
        "Heute ich habe keine Zeit.",
        ["Heute habe ich keine Zeit.", "Ich habe heute keine Zeit."],
        "heute takes the first place, so the verb follows at once.",
      ),
      fix(
        "Deshalb ich lerne Deutsch.",
        ["Deshalb lerne ich Deutsch."],
        "deshalb takes the first place. The verb comes next.",
      ),
      fix(
        "In meiner Stadt es gibt einen Hafen.",
        ["In meiner Stadt gibt es einen Hafen."],
        "The place is the first element, then the verb: gibt es.",
      ),
      fix(
        "Manchmal ich koche Reis.",
        ["Manchmal koche ich Reis.", "Ich koche manchmal Reis."],
        "manchmal comes first, so the verb is next.",
      ),
      choose("Ich bin müde, aber ___ noch.", "ich arbeite", ["arbeite ich", "arbeiten ich"], {
        why: "aber doesn't count as an element, so the subject may come first.",
      }),
      say("Tomorrow I'm not working.", ["Morgen arbeite ich nicht.", "Ich arbeite morgen nicht."]),
    ]),
  },
  {
    id: "modal",
    level: "A1",
    title: "können, müssen, wollen",
    de: "Modalverben",
    rule: "The modal verb stands second, the other verb waits at the end, without zu.",
    blocks: [
      {
        table: {
          head: ["", "können", "müssen", "wollen", "dürfen", "sollen"],
          rows: [
            ["ich / er", "kann", "muss", "will", "darf", "soll"],
            ["du", "kannst", "musst", "willst", "darfst", "sollst"],
            ["wir / sie", "können", "müssen", "wollen", "dürfen", "sollen"],
            ["ihr", "könnt", "müsst", "wollt", "dürft", "sollt"],
          ],
        },
      },
      {
        examples: [
          ["Ich **kann** heute nicht **kommen**.", "I can't come today."],
          ["**Darf** ich hier **parken**?", "May I park here?"],
        ],
      },
      {
        tip: "**Du musst nicht** means you don't have to. **Du darfst nicht** means you mustn't. Mixing them up causes real trouble.",
      },
    ],
    exercises: list("modal", [
      choose("Hier ___ man nicht rauchen. Es ist verboten.", "darf", ["muss", "will"], {
        why: "Forbidden: nicht dürfen.",
      }),
      choose("Du ___ nicht kommen, wenn du krank bist.", "musst", ["darfst", "willst"], {
        why: "Not necessary: nicht müssen.",
      }),
      gap("___ Sie mir bitte helfen?", ["Können|Könnten"], { hint: "können" }),
      gap("Ich ___ morgen früh aufstehen.", ["muss"], { hint: "müssen" }),
      gap("___ ihr mitkommen?", ["Wollt"], { hint: "wollen" }),
      order("Ich muss heute noch einkaufen.", "I still have to go shopping today.", {
        also: ["Heute muss ich noch einkaufen."],
      }),
      order("Kann ich mit Karte bezahlen?", "Can I pay by card?"),
      fix(
        "Ich kann sprechen Deutsch.",
        ["Ich kann Deutsch sprechen."],
        "The second verb goes to the end.",
      ),
      fix("Ich muss zu arbeiten.", ["Ich muss arbeiten."], "After a modal verb there is no zu."),
      fix(
        "Er kannt gut kochen.",
        ["Er kann gut kochen."],
        "Modal verbs take no -t with er: er kann, er muss, er will.",
      ),
      say("May I open the window?", [
        "Darf ich das Fenster öffnen?",
        "Darf ich das Fenster aufmachen?",
        "Kann ich das Fenster öffnen?",
        "Kann ich das Fenster aufmachen?",
      ]),
    ]),
  },
  {
    id: "separable",
    level: "A1",
    title: "Verbs that split",
    de: "Trennbare Verben",
    rule: "The stressed prefix jumps to the end: ich stehe um sieben auf.",
    blocks: [
      {
        examples: [
          ["**an**rufen: Ich rufe dich morgen **an**.", "I'll call you tomorrow."],
          ["**auf**stehen: Wann stehst du **auf**?", "When do you get up?"],
          ["**ab**holen: Ich muss das Paket **abholen**.", "I have to pick up the parcel."],
          ["**ein**kaufen: Ich habe schon **eingekauft**.", "I've already been shopping."],
        ],
      },
      {
        p: "Prefixes like **ab, an, auf, aus, ein, mit, vor, zu, zurück** split. **be-, ge-, er-, ver-, zer-, ent-, emp-, miss-** never do.",
      },
      { tip: "Listen to the stress: **AN**rufen splits, ver**STEH**en doesn't." },
    ],
    exercises: list("separable", [
      order("Ich rufe Sie morgen zurück.", "I'll call you back tomorrow.", {
        also: ["Morgen rufe ich Sie zurück."],
      }),
      order("Der Zug kommt um acht Uhr an.", "The train arrives at eight.", {
        also: ["Um acht Uhr kommt der Zug an."],
      }),
      order("Wann fängt der Kurs an?", "When does the course start?"),
      order("Ich hole das Paket heute ab.", "I'm picking up the parcel today.", {
        also: ["Heute hole ich das Paket ab.", "Das Paket hole ich heute ab."],
      }),
      fix(
        "Ich aufstehe um sechs Uhr.",
        ["Ich stehe um sechs Uhr auf."],
        "aufstehen splits: stehe … auf.",
      ),
      fix(
        "Ich habe dich gestern geanruft.",
        ["Ich habe dich gestern angerufen."],
        "ge goes between the prefix and the verb: angerufen.",
      ),
      choose("Kommst du heute Abend ___?", "mit", ["zu mit", "gemit"], {
        why: "mitkommen: the prefix goes to the end.",
      }),
      choose("Ich ___ das nicht.", "verstehe", ["stehe ver", "verstehen"], {
        why: "ver- never splits off.",
      }),
      say("When do you get up? (du)", ["Wann stehst du auf?"]),
    ]),
  },
  {
    id: "plural",
    level: "A1",
    title: "More than one",
    de: "Plural",
    rule: "Five patterns, and the article is always die.",
    blocks: [
      {
        table: {
          head: ["Pattern", "Typical for", "Example"],
          rows: [
            ["-(e)n", "most die words", "die Frage, die Frage**n**"],
            ["-e, often with umlaut", "many der words", "der Zug, die Z**ü**g**e**"],
            ["-er with umlaut", "many short das words", "das Haus, die H**ä**us**er**"],
            ["no ending", "-er, -en, -el, -chen", "das Brötchen, die Brötchen"],
            ["-s", "words from other languages", "das Handy, die Handy**s**"],
          ],
        },
      },
      { tip: "In the dative plural, nouns add **-n**: mit den Kinder**n**. Not after -s or -n." },
    ],
    exercises: list("plural", [
      gap("Ich habe zwei ___.", ["Brüder"], { hint: "der Bruder" }),
      gap("Fünf ___, bitte.", ["Brötchen"], {
        hint: "das Brötchen",
        why: "-chen words don't change.",
      }),
      gap("Wir haben viele ___.", ["Fragen"], { hint: "die Frage" }),
      gap("Ich spiele mit den ___.", ["Kindern"], {
        hint: "das Kind",
        why: "Dative plural adds -n: den Kindern.",
      }),
      fix(
        "Ich habe drei Kinds.",
        ["Ich habe drei Kinder."],
        "das Kind, die Kinder. The plural in -s is for borrowed words.",
      ),
    ]),
  },
  {
    id: "perfekt",
    level: "A2",
    title: "Talking about the past",
    de: "Perfekt",
    rule: "haben or sein in second place, the participle at the end.",
    blocks: [
      {
        examples: [
          ["Ich **habe** gestern lange **gearbeitet**.", "I worked late yesterday."],
          ["Ich **bin** mit dem Bus **gefahren**.", "I took the bus."],
        ],
      },
      {
        p: "Most verbs take **haben**. Verbs of **moving from A to B** (gehen, fahren, fliegen, kommen) and of **changing state** (aufstehen, einschlafen, werden) take **sein**. So do **sein, bleiben** and **passieren**.",
      },
      {
        table: {
          head: ["Type", "Participle"],
          rows: [
            ["regular", "ge-mach-**t**, ge-arbeit-**et**"],
            ["irregular", "ge-gess-**en**, ge-fahr-**en**"],
            ["separable", "ein-**ge**-kauf-t, an-**ge**-ruf-en"],
            ["be-, ver-, er-, -ieren", "no ge-: besucht, verstanden, studiert"],
          ],
        },
      },
    ],
    exercises: list("perfekt", [
      choose("Ich ___ gestern zu Hause geblieben.", "bin", ["habe", "war"], {
        why: "bleiben takes sein.",
      }),
      choose("Wir ___ einen Film gesehen.", "haben", ["sind", "waren"], {
        why: "sehen has an object and takes haben.",
      }),
      choose("Was ___ passiert?", "ist", ["hat", "sind"], { why: "passieren takes sein." }),
      gap("Ich habe das nicht ___.", ["verstanden"], {
        hint: "verstehen",
        why: "ver- verbs take no ge-.",
      }),
      gap("Hast du schon ___?", ["gegessen"], { hint: "essen" }),
      order("Ich habe den Termin leider vergessen.", "I'm afraid I forgot the appointment.", {
        also: [
          "Den Termin habe ich leider vergessen.",
          "Leider habe ich den Termin vergessen.",
          "Ich habe leider den Termin vergessen.",
        ],
      }),
      fix(
        "Ich habe nach Hause gegangen.",
        ["Ich bin nach Hause gegangen."],
        "gehen is movement from A to B, so sein.",
      ),
      fix(
        "Ich habe gestern gearbeitet lange.",
        ["Ich habe gestern lange gearbeitet."],
        "The participle goes to the very end.",
      ),
      say(
        "I studied in India.",
        ["Ich habe in Indien studiert."],
        "-ieren verbs take no ge-: studiert.",
      ),
    ]),
  },
  {
    id: "dativ",
    level: "A2",
    title: "mit dem, bei der, zum",
    de: "Dativ",
    rule: "der and das become dem, die becomes der, plural die becomes den + n.",
    blocks: [
      {
        table: {
          head: ["", "der", "die", "das", "plural"],
          rows: [
            ["Nominativ", "der", "die", "das", "die"],
            ["Dativ", "**dem / einem**", "**der / einer**", "**dem / einem**", "**den** … -n"],
          ],
        },
      },
      {
        p: "Always dative after **aus, bei, mit, nach, seit, von, zu, gegenüber**. Some verbs take a dative person: **helfen, danken, gefallen, gehören, passen, antworten, schmecken**.",
      },
      {
        p: "With two objects, the person is usually dative and the thing accusative: Ich gebe **dem Kollegen** den Schlüssel.",
      },
      { tip: "zu + dem = **zum**, zu + der = **zur**, bei + dem = **beim**, von + dem = **vom**." },
    ],
    exercises: list("dativ", [
      choose("Ich gehe ___ Arzt.", "zum", ["zu den", "zur"], { why: "zu + dem Arzt = zum Arzt." }),
      choose("Kannst du ___ helfen?", "mir", ["mich", "ich"], {
        why: "helfen takes the dative: mir.",
      }),
      choose("Die Jacke gehört ___.", "ihm", ["ihn", "er"], {
        why: "gehören takes the dative: ihm.",
      }),
      gap("Ich wohne seit ___ Jahr hier.", ["einem"], {
        hint: "ein",
        why: "seit takes the dative: das Jahr, einem Jahr.",
      }),
      gap("Ich komme gerade von ___ Arbeit.", ["der"], { hint: "die Arbeit" }),
      fix(
        "Ich habe mit mein Nachbar gesprochen.",
        ["Ich habe mit meinem Nachbarn gesprochen."],
        "mit takes the dative: mein becomes meinem. Nachbar also adds -n.",
      ),
      fix(
        "Die Wohnung gefällt mich.",
        ["Die Wohnung gefällt mir."],
        "gefallen takes the dative: mir.",
      ),
      say(
        "Can I help you? (formal)",
        ["Kann ich Ihnen helfen?"],
        "helfen takes the dative: Ihnen.",
      ),
    ]),
  },
  {
    id: "two-way",
    level: "A2",
    title: "wo or wohin",
    de: "Wechselpräpositionen",
    rule: "Moving there: accusative. Being there: dative.",
    blocks: [
      {
        p: "Nine prepositions can take either case: **in, an, auf, über, unter, vor, hinter, neben, zwischen**.",
      },
      {
        table: {
          head: ["Wohin? Accusative", "Wo? Dative"],
          rows: [
            ["Ich gehe **in die** Küche.", "Ich bin **in der** Küche."],
            ["Ich lege es **auf den** Tisch.", "Es liegt **auf dem** Tisch."],
            ["Ich hänge es **an die** Wand.", "Es hängt **an der** Wand."],
          ],
        },
      },
      {
        tip: "The verb pairs help: **legen, stellen, setzen, hängen** move something. **liegen, stehen, sitzen, hängen** describe where it is.",
      },
    ],
    exercises: list("two-way", [
      choose("Ich gehe heute ins ___.", "Kino", ["Kinos", "Kine"], {
        why: "ins = in das: movement, accusative.",
      }),
      choose("Wir sitzen ___ Garten.", "im", ["in den", "ins"], {
        why: "Wo? In dem Garten = im Garten.",
      }),
      choose("Stell die Flasche bitte ___ Tisch.", "auf den", ["auf dem", "auf der"], {
        why: "Wohin? Accusative: auf den Tisch.",
      }),
      choose("Das Bild hängt ___ Wand.", "an der", ["an die", "auf die"], {
        why: "Wo? Dative: an der Wand.",
      }),
      fix(
        "Ich war gestern in die Stadt.",
        ["Ich war gestern in der Stadt."],
        "war is a position, so dative: in der Stadt.",
      ),
      fix(
        "Ich gehe in der Schule.",
        ["Ich gehe in die Schule.", "Ich gehe zur Schule."],
        "gehen is movement, so accusative: in die Schule.",
      ),
      say("The key is on the table.", [
        "Der Schlüssel liegt auf dem Tisch.",
        "Der Schlüssel ist auf dem Tisch.",
      ]),
    ]),
  },
  {
    id: "possessive",
    level: "A2",
    title: "mein, dein, sein, ihr",
    de: "Possessivartikel",
    rule: "The owner picks the word, the thing owned picks the ending.",
    blocks: [
      {
        table: {
          head: ["ich", "du", "er / es", "sie", "wir", "ihr", "sie", "Sie"],
          rows: [["mein", "dein", "sein", "ihr", "unser", "euer", "ihr", "Ihr"]],
        },
      },
      {
        p: "The endings are those of **ein**: mein Bruder, mein**e** Schwester, mit mein**em** Bruder.",
      },
      {
        examples: [
          ["Anna besucht **ihren** Bruder.", "Anna visits her brother."],
          ["Tom besucht **seine** Schwester.", "Tom visits his sister."],
        ],
      },
    ],
    exercises: list("possessive", [
      choose("Anna sucht ___ Handy. Es ist neu und gehört Anna.", "ihr", ["sein", "ihre"], {
        why: "Anna owns it: ihr. das Handy: no ending.",
      }),
      choose("Tom ist verliebt. Er wartet auf ___ Freundin.", "seine", ["ihre", "sein"], {
        why: "Tom owns: sein. die Freundin: -e.",
      }),
      gap("Ist das ___ Tasche, Herr Weber?", ["Ihre"], {
        hint: "Sie",
        why: "Formal Sie: Ihr, always with a capital.",
      }),
      gap("Wo habt ihr ___ Auto geparkt?", ["euer"], { hint: "ihr" }),
      fix(
        "Meine Bruder wohnt in Pune.",
        ["Mein Bruder wohnt in Pune."],
        "der Bruder: mein without an ending.",
      ),
      say("This is my sister.", ["Das ist meine Schwester."]),
    ]),
  },
  {
    id: "verb-last",
    level: "A2",
    title: "weil, dass, wenn",
    de: "Nebensatz",
    rule: "After weil, dass, wenn, ob, als or obwohl, the verb goes to the very end.",
    blocks: [
      {
        examples: [
          ["Ich bleibe zu Hause, **weil** ich krank **bin**.", "I'm staying home because I'm ill."],
          ["Ich hoffe, **dass** du kommen **kannst**.", "I hope that you can come."],
          ["**Wenn** ich Zeit **habe**, rufe ich an.", "When I have time, I'll call."],
        ],
      },
      {
        p: "With two verbs, the conjugated one comes last: …, weil ich arbeiten **muss**. …, weil ich gearbeitet **habe**. Separable verbs join up again: …, wenn der Zug **ankommt**.",
      },
      {
        tip: "If the clause comes first, it fills the first place, so the main verb follows the comma: Wenn ich Zeit habe, **rufe** ich an.",
      },
    ],
    exercises: list("verb-last", [
      order(
        "Ich rufe an, weil meine Heizung kaputt ist.",
        "I'm calling because my heating is broken.",
      ),
      order(
        "Ich lerne Deutsch, weil ich in Deutschland arbeite.",
        "I'm learning German because I work in Germany.",
      ),
      order("Ich glaube, dass er heute nicht kommt.", "I think he isn't coming today."),
      order("Wenn es regnet, bleiben wir zu Hause.", "If it rains, we'll stay at home.", {
        also: ["Wir bleiben zu Hause, wenn es regnet."],
      }),
      order(
        "Ich komme später, weil ich noch arbeiten muss.",
        "I'll come later because I still have to work.",
      ),
      fix(
        "Ich bin müde, weil ich habe schlecht geschlafen.",
        ["Ich bin müde, weil ich schlecht geschlafen habe."],
        "After weil the conjugated verb goes last: geschlafen habe.",
      ),
      fix(
        "Ich hoffe, dass du hast Zeit.",
        ["Ich hoffe, dass du Zeit hast."],
        "dass sends the verb to the end.",
      ),
      fix(
        "Wenn ich fertig bin, ich komme.",
        ["Wenn ich fertig bin, komme ich."],
        "The clause fills the first place, so the verb follows the comma.",
      ),
      choose("Er sagt, dass er morgen ___.", "anruft", ["ruft an", "an ruft"], {
        why: "At the end, separable verbs join up again.",
      }),
      choose("Ich weiß nicht, ___ sie Zeit hat.", "ob", ["wenn", "dass"], {
        why: "ob means whether. wenn means if or when.",
      }),
      say("I'm staying at home because I'm sick.", [
        "Ich bleibe zu Hause, weil ich krank bin.",
        "Ich bleibe zuhause, weil ich krank bin.",
      ]),
    ]),
  },
  {
    id: "reflexive",
    level: "A2",
    title: "Verbs with sich",
    de: "Reflexive Verben",
    rule: "The pronoun matches the subject: ich freue mich, du freust dich, er freut sich.",
    blocks: [
      {
        table: {
          head: ["ich", "du", "er / sie / es", "wir", "ihr", "sie / Sie"],
          rows: [["mich", "dich", "sich", "uns", "euch", "sich"]],
        },
      },
      {
        p: "With a second object, it turns dative: Ich wasche **mir** die Hände. Only ich and du show the difference: mir, dir.",
      },
      {
        examples: [
          ["Ich **interessiere mich** für Musik.", "I'm interested in music."],
          ["**Beeil dich**!", "Hurry up!"],
        ],
      },
    ],
    exercises: list("reflexive", [
      choose("Ich freue ___ auf das Wochenende.", "mich", ["mir", "sich"]),
      choose("Wir treffen ___ um acht.", "uns", ["sich", "euch"]),
      choose("Ich putze ___ die Zähne.", "mir", ["mich", "sich"], {
        why: "There is a second object (die Zähne), so mir.",
      }),
      choose("Er hat ___ für die Stelle beworben.", "sich", ["ihn", "ihm"]),
      choose("Interessierst du ___ für Fußball?", "dich", ["dir", "sich"]),
      gap("Haben Sie ___ schon angemeldet?", ["sich"], { hint: "sich anmelden" }),
      gap("Beeilt ___!", ["euch"], { hint: "ihr", en: "Hurry up, you lot!" }),
      order("Ich habe mich gestern sehr geärgert.", "I was very annoyed yesterday.", {
        also: ["Gestern habe ich mich sehr geärgert."],
      }),
      fix(
        "Ich fühle nicht gut.",
        ["Ich fühle mich nicht gut."],
        "sich fühlen always needs the pronoun.",
      ),
      fix(
        "Ich freue mir auf den Urlaub.",
        ["Ich freue mich auf den Urlaub."],
        "No second object, so accusative: mich.",
      ),
      say("I don't feel well.", ["Ich fühle mich nicht gut.", "Ich fühle mich nicht wohl."]),
    ]),
  },
  {
    id: "comparison",
    level: "A2",
    title: "Better, bigger, the best",
    de: "Komparativ und Superlativ",
    rule: "Add -er and compare with als. For the most: am …-sten.",
    blocks: [
      {
        table: {
          head: ["", "more", "most"],
          rows: [
            ["billig", "billig**er**", "am billig**sten**"],
            ["groß", "gr**ö**ß**er**", "am gr**ö**ß**ten**"],
            ["gut", "**besser**", "am **besten**"],
            ["viel", "**mehr**", "am **meisten**"],
            ["gern", "**lieber**", "am **liebsten**"],
            ["hoch", "**höher**", "am **höchsten**"],
          ],
        },
      },
      { p: "Different: größer **als**. The same: so groß **wie**. German never says mehr billig." },
    ],
    exercises: list("comparison", [
      gap("Der Zug ist ___ als der Bus.", ["schneller"], { hint: "schnell" }),
      gap("Heute ist es ___ als gestern.", ["wärmer"], { hint: "warm" }),
      gap("Dein Deutsch ist ___ als meins.", ["besser"], { hint: "gut" }),
      gap("Ich trinke ___ Tee als Kaffee.", ["lieber"], {
        hint: "gern",
        en: "I prefer tea to coffee.",
      }),
      gap("Im Januar ist es am ___.", ["kältesten"], { hint: "kalt" }),
      choose("Hamburg ist größer ___ Bremen.", "als", ["wie", "dann"], { why: "Different: als." }),
      choose("Sie ist so alt ___ ich.", "wie", ["als", "dass"], { why: "The same: so … wie." }),
      fix("Das ist mehr billig.", ["Das ist billiger."], "The ending does the work: billiger."),
      fix(
        "Ich bin älter wie mein Bruder.",
        ["Ich bin älter als mein Bruder."],
        "Different ages, so als. You'll hear wie in the street, but it costs points in an exam.",
      ),
      say("That is more expensive.", ["Das ist teurer."], "teuer loses an e: teurer."),
      say("What do you like to eat best? (du)", ["Was isst du am liebsten?"]),
    ]),
  },
  {
    id: "praeteritum",
    level: "A2",
    title: "war, hatte, konnte",
    de: "Präteritum",
    rule: "For sein, haben and modal verbs, speech uses the simple past.",
    blocks: [
      {
        table: {
          head: ["", "sein", "haben", "können", "müssen", "wollen"],
          rows: [
            ["ich / er", "war", "hatte", "konnte", "musste", "wollte"],
            ["du", "warst", "hattest", "konntest", "musstest", "wolltest"],
            ["wir / sie", "waren", "hatten", "konnten", "mussten", "wollten"],
            ["ihr", "wart", "hattet", "konntet", "musstet", "wolltet"],
          ],
        },
      },
      {
        p: "Other verbs use the Perfekt when you speak (ich habe gemacht) and the Präteritum in reports, news and stories (er machte, er ging).",
      },
      {
        tip: "The umlaut disappears: k**ö**nnen, k**o**nnte. With the umlaut, könnte, it means could or would be able to.",
      },
    ],
    exercises: list("praeteritum", [
      gap("Gestern ___ ich krank.", ["war"], { hint: "sein" }),
      gap("Wir ___ leider keine Zeit.", ["hatten"], { hint: "haben" }),
      gap("Als Kind ___ ich nicht schwimmen.", ["konnte"], { hint: "können" }),
      gap("Ich ___ gestern lange arbeiten.", ["musste"], { hint: "müssen" }),
      gap("Wo ___ ihr am Wochenende?", ["wart"], { hint: "sein" }),
      gap("Er ___ eigentlich anrufen.", ["wollte"], { hint: "wollen" }),
      choose("Als Kind ___ ich nicht so lange aufbleiben.", "durfte", ["dürfte", "darf"], {
        why: "Past of dürfen, without the umlaut.",
      }),
      fix(
        "Ich konnte nicht gekommen.",
        ["Ich konnte nicht kommen."],
        "After a modal verb: the infinitive.",
      ),
      fix(
        "Gestern ich war müde.",
        ["Gestern war ich müde.", "Ich war gestern müde."],
        "The verb still comes second.",
      ),
      say("I had no time yesterday.", [
        "Ich hatte gestern keine Zeit.",
        "Gestern hatte ich keine Zeit.",
      ]),
      say("Were you at the doctor's? (du)", ["Warst du beim Arzt?"]),
    ]),
  },
  {
    id: "adjectives",
    level: "B1",
    title: "Adjective endings",
    de: "Adjektivdeklination",
    rule: "Somebody has to show the gender. If the article doesn't, the adjective does.",
    blocks: [
      {
        p: "After **der, die, das**, the article already shows the case, so the adjective relaxes: **-e** or **-en**. After **ein** or with no article, the adjective takes over the signal: ein rot**er** Rock, ein neu**es** Handy, kalt**es** Wasser.",
      },
      {
        table: {
          head: ["", "der", "die", "das", "plural"],
          rows: [
            [
              "Nom.",
              "der alt**e** / ein alt**er**",
              "die / eine alt**e**",
              "das alt**e** / ein alt**es**",
              "die alt**en** / alt**e**",
            ],
            [
              "Akk.",
              "den / einen alt**en**",
              "die / eine alt**e**",
              "das alt**e** / ein alt**es**",
              "die alt**en** / alt**e**",
            ],
            [
              "Dat.",
              "dem / einem alt**en**",
              "der / einer alt**en**",
              "dem / einem alt**en**",
              "den alt**en**",
            ],
          ],
        },
      },
      {
        tip: "After any article, dative and genitive are always **-en**. That alone settles half of all cases.",
      },
      { p: "After **sein, werden, bleiben** there is no ending at all: Der Rock ist **rot**." },
    ],
    exercises: list("adjectives", [
      gap("Ich hätte gern ein ___ Wasser.", ["kaltes"], {
        hint: "kalt",
        why: "ein shows no gender, so the adjective does: das Wasser, kaltes.",
      }),
      gap("Wir suchen eine ___ Wohnung.", ["größere|große"], { hint: "groß" }),
      gap("Mit ___ Grüßen", ["freundlichen"], {
        hint: "freundlich",
        why: "Dative plural without an article: -en.",
      }),
      fix("Das ist ein guter Idee.", ["Das ist eine gute Idee."], "die Idee: eine gute Idee."),
      fix(
        "Der Kaffee ist kalter.",
        ["Der Kaffee ist kalt."],
        "After sein the adjective takes no ending.",
      ),
      say("I have a new job.", [
        "Ich habe einen neuen Job.",
        "Ich habe eine neue Arbeit.",
        "Ich habe eine neue Stelle.",
      ]),
    ]),
  },
  {
    id: "relative",
    level: "B1",
    title: "The man who, the flat that",
    de: "Relativsatz",
    rule: "The pronoun takes its gender from the noun and its case from its own clause.",
    blocks: [
      {
        examples: [
          [
            "Der Mann, **der** dort steht, ist mein Chef.",
            "The man who is standing there is my boss.",
          ],
          ["Der Mann, **den** ich gesehen habe, …", "The man (whom) I saw …"],
          ["Der Mann, **dem** ich geholfen habe, …", "The man (whom) I helped …"],
          ["Die Leute, mit **denen** ich arbeite, …", "The people I work with …"],
        ],
      },
      {
        p: "The forms are those of der, die, das, except **denen** (dative plural) and **dessen / deren** (whose). The verb goes to the end. Commas are not optional.",
      },
      {
        tip: "English can drop the word: the film I saw. German never can: der Film, **den** ich gesehen habe.",
      },
    ],
    exercises: list("relative", [
      choose("Das ist der Kollege, ___ mir geholfen hat.", "der", ["den", "dem"], {
        why: "He did the helping: nominative.",
      }),
      choose("Das ist der Film, ___ ich gestern gesehen habe.", "den", ["der", "dem"], {
        why: "I saw it: accusative.",
      }),
      choose("Die Frau, ___ neben mir wohnt, ist Ärztin.", "die", ["der", "das"]),
      choose("Das Kind, ___ ich den Ball gegeben habe, lacht.", "dem", ["das", "den"], {
        why: "I gave it to the child: dative.",
      }),
      choose("Die Freunde, mit ___ ich reise, kommen aus Köln.", "denen", ["den", "die"], {
        why: "mit takes the dative. In the plural that is denen.",
      }),
      choose("Die Wohnung, in ___ wir wohnen, ist klein.", "der", ["die", "den"], {
        why: "Wo? Dative feminine: in der.",
      }),
      choose("Das ist der Nachbar, ___ Hund immer bellt.", "dessen", ["dem", "deren"], {
        why: "whose, for der and das: dessen.",
      }),
      order("Das ist die Frau, die mir geholfen hat.", "That's the woman who helped me."),
      order(
        "Ich suche eine Wohnung, die einen Balkon hat.",
        "I'm looking for a flat that has a balcony.",
      ),
      fix(
        "Der Mann, wer dort steht, ist mein Chef.",
        ["Der Mann, der dort steht, ist mein Chef."],
        "Relative pronouns look like the article: der, not wer.",
      ),
      fix(
        "Das Buch, das ich habe gelesen, war gut.",
        ["Das Buch, das ich gelesen habe, war gut."],
        "The conjugated verb goes to the end of the clause.",
      ),
    ]),
  },
  {
    id: "konjunktiv",
    level: "B1",
    title: "Would, could, should",
    de: "Konjunktiv II",
    rule: "würde + infinitive, but wäre, hätte, könnte, müsste and sollte on their own.",
    blocks: [
      { p: "It turns an order into a request. In a German office, that makes a real difference." },
      {
        examples: [
          ["**Könnten** Sie mir helfen?", "Could you help me?"],
          ["Ich **hätte** gern einen Termin.", "I'd like an appointment."],
          ["**Wäre** es möglich, dass …?", "Would it be possible that …?"],
          ["Wenn ich Zeit **hätte**, **würde** ich kommen.", "If I had time, I would come."],
        ],
      },
      {
        p: "For the past: **hätte** or **wäre** + participle. Wenn ich das gewusst **hätte**, **wäre** ich früher gekommen.",
      },
    ],
    exercises: list("konjunktiv", [
      gap("Ich ___ gern einen Termin bei Frau Dr. Klein.", ["hätte"], { hint: "haben" }),
      gap("___ Sie das bitte wiederholen?", ["Könnten|Würden"], {
        hint: "können",
        en: "Could you repeat that, please?",
      }),
      gap("Wenn ich du wäre, ___ ich zum Arzt gehen.", ["würde"], { hint: "werden" }),
      gap("Das ___ sehr nett von Ihnen.", ["wäre"], {
        hint: "sein",
        en: "That would be very kind of you.",
      }),
      choose("Du ___ mehr schlafen. Du siehst müde aus.", "solltest", ["würdest", "wärst"], {
        why: "Advice: sollte.",
      }),
      choose("Wenn ich mehr Geld ___, würde ich reisen.", "hätte", ["habe", "würde"], {
        why: "Not real, so hätte.",
      }),
      order("Ich würde gern einen Termin vereinbaren.", "I'd like to make an appointment."),
      order("Wenn ich Zeit hätte, würde ich mitkommen.", "If I had time, I would come along.", {
        also: ["Ich würde mitkommen, wenn ich Zeit hätte."],
      }),
      fix(
        "Ich würde gern ein Termin haben.",
        ["Ich würde gern einen Termin haben.", "Ich hätte gern einen Termin."],
        "der Termin is the object: einen. Even better: Ich hätte gern …",
      ),
      fix(
        "Wenn ich Zeit habe, würde ich kommen.",
        ["Wenn ich Zeit hätte, würde ich kommen."],
        "Both halves are unreal, so both take the Konjunktiv: hätte, würde.",
      ),
      say("Could you help me? (formal)", [
        "Könnten Sie mir helfen?",
        "Könnten Sie mir bitte helfen?",
      ]),
    ]),
  },
  {
    id: "zu-infinitive",
    level: "B1",
    title: "zu, um zu, damit",
    de: "Infinitiv mit zu",
    rule: "zu stands right before the last verb. For a purpose: um … zu.",
    blocks: [
      {
        examples: [
          ["Ich habe vergessen, dich **anzurufen**.", "I forgot to call you."],
          ["Es ist schwer, eine Wohnung **zu finden**.", "It's hard to find a flat."],
          ["Ich lerne, **um** die Prüfung **zu bestehen**.", "I'm studying to pass the exam."],
          [
            "Ich spreche langsam, **damit** er mich versteht.",
            "I speak slowly so that he understands me.",
          ],
        ],
      },
      {
        p: "With separable verbs, zu goes in the middle: an**zu**rufen, auf**zu**stehen. No zu after modal verbs, **werden, lassen, sehen, hören, gehen**.",
      },
      { tip: "Same person in both halves: um … zu. Two different people: **damit**." },
    ],
    exercises: list("zu-infinitive", [
      choose("Ich habe keine Lust ___.", "zu kochen", ["kochen", "um zu kochen"]),
      choose("Vergiss nicht, das Licht ___.", "auszumachen", ["zu ausmachen", "ausmachen"], {
        why: "Separable: zu goes in the middle.",
      }),
      choose("Er spart, ___ ein Auto zu kaufen.", "um", ["damit", "für"], {
        why: "A purpose, same person: um … zu.",
      }),
      choose("Ich schreibe es auf, ___ du es nicht vergisst.", "damit", ["um", "dass"], {
        why: "Two different people: damit.",
      }),
      choose("Ich muss jetzt ___.", "gehen", ["zu gehen", "gegangen"], {
        why: "No zu after a modal verb.",
      }),
      order("Es ist wichtig, pünktlich zu sein.", "It's important to be on time."),
      order("Ich habe vor, nächstes Jahr umzuziehen.", "I plan to move next year."),
      fix(
        "Ich lerne Deutsch für arbeiten in Deutschland.",
        ["Ich lerne Deutsch, um in Deutschland zu arbeiten."],
        "A purpose with a verb: um … zu.",
      ),
      fix(
        "Ich versuche dich morgen zu anrufen.",
        ["Ich versuche, dich morgen anzurufen."],
        "Separable verb: anzurufen, in one word.",
      ),
      say("I'm trying to learn German.", ["Ich versuche, Deutsch zu lernen."]),
    ]),
  },
  {
    id: "verb-preposition",
    level: "B1",
    title: "warten auf, sich freuen über",
    de: "Verben mit Präposition",
    rule: "The preposition belongs to the verb. Learn them together, with the case.",
    blocks: [
      {
        table: {
          head: ["+ accusative", "+ dative"],
          rows: [
            ["warten **auf**", "teilnehmen **an**"],
            ["sich freuen **auf** (coming) / **über** (here)", "sprechen **mit**"],
            ["denken **an**", "Angst haben **vor**"],
            ["sich interessieren **für**", "träumen **von**"],
            ["sich kümmern **um**", "sich verabreden **mit**"],
            ["sich bewerben **um**", "arbeiten **bei**"],
          ],
        },
      },
      {
        p: "For things, not people, use **wo(r)-** and **da(r)-**: **Worauf** wartest du? Ich warte **darauf**. But: **Auf wen** wartest du?",
      },
    ],
    exercises: list("verb-preposition", [
      choose("Ich warte ___ den Bus.", "auf", ["für", "an"], {
        why: "warten auf + accusative. English for is misleading.",
      }),
      choose("Ich interessiere mich ___ Geschichte.", "für", ["in", "an"]),
      choose("Wir freuen uns ___ den Urlaub im Sommer.", "auf", ["über", "für"], {
        why: "Still to come: auf.",
      }),
      choose("Vielen Dank! Ich freue mich sehr ___ das Geschenk.", "über", ["auf", "für"], {
        why: "Already here: über.",
      }),
      choose("Ich habe Angst ___ der Prüfung.", "vor", ["von", "auf"]),
      choose("Denkst du bitte ___ die Fahrkarten?", "an", ["über", "auf"]),
      choose("Wer kümmert sich ___ die Kinder?", "um", ["für", "über"]),
      choose("___ wartest du? – Auf den Techniker.", "Auf wen", ["Worauf", "Für wen"], {
        why: "A person: auf wen. For things: worauf.",
      }),
      choose("___ interessierst du dich?", "Wofür", ["Für was", "Worin"], {
        why: "Things: wo + für.",
      }),
      gap("Ich nehme ___ einem Kurs teil.", ["an"], { hint: "teilnehmen" }),
      fix(
        "Ich warte für meine Freundin.",
        ["Ich warte auf meine Freundin."],
        "warten auf, never für.",
      ),
      say("I'm waiting for an answer.", ["Ich warte auf eine Antwort."]),
    ]),
  },
  {
    id: "passive",
    level: "B1",
    title: "What gets done",
    de: "Passiv",
    rule: "werden + participle at the end. Who does it doesn't matter.",
    blocks: [
      {
        examples: [
          ["Das Auto **wird repariert**.", "The car is being repaired."],
          ["Das Auto **wurde** gestern **repariert**.", "The car was repaired yesterday."],
          ["Das Auto **ist repariert worden**.", "The car has been repaired."],
          ["Das Formular **muss unterschrieben werden**.", "The form has to be signed."],
        ],
      },
      {
        p: "Letters from offices are full of it, because it hides who is acting. If you need to say who: **von** + dative.",
      },
    ],
    exercises: list("passive", [
      gap("Hier ___ ein neues Haus gebaut.", ["wird"], { hint: "werden, present" }),
      gap("Die Rechnung ___ gestern bezahlt.", ["wurde"], { hint: "werden, past" }),
      gap("Ihr Antrag wird zurzeit ___.", ["bearbeitet"], { hint: "bearbeiten" }),
      choose("Der Vertrag muss noch ___ werden.", "unterschrieben", [
        "unterschreiben",
        "unterschrieb",
      ]),
      choose("Ich ___ gestern vom Chef angerufen.", "wurde", ["war", "habe"]),
      choose("Das Paket ist schon abgeholt ___.", "worden", ["geworden", "wurde"], {
        why: "In the passive: worden, without ge-.",
      }),
      order("In Deutschland wird viel Brot gegessen.", "A lot of bread is eaten in Germany.", {
        also: ["Viel Brot wird in Deutschland gegessen."],
      }),
      order("Die Heizung wird morgen repariert.", "The heating is being repaired tomorrow.", {
        also: ["Morgen wird die Heizung repariert."],
      }),
      fix(
        "Der Brief ist gestern geschickt geworden.",
        ["Der Brief ist gestern geschickt worden."],
        "Passive: worden, without ge-.",
      ),
      say("The door is being opened.", ["Die Tür wird geöffnet.", "Die Tür wird aufgemacht."]),
    ]),
  },
  {
    id: "genitive",
    level: "B1",
    title: "wegen des Wetters",
    de: "Genitiv",
    rule: "des … -(e)s for der and das, der for die and plural.",
    blocks: [
      {
        examples: [
          ["das Büro **des Chefs**", "the boss's office"],
          ["die Adresse **der Praxis**", "the practice's address"],
          ["**wegen des** Streiks", "because of the strike"],
          ["**trotz der** Verspätung", "despite the delay"],
        ],
      },
      {
        p: "It follows **wegen, trotz, während, innerhalb, außerhalb, statt**. In everyday speech many people say **von** + dative, or wegen dem. In writing, use the genitive.",
      },
      {
        tip: "Short nouns usually add **-es** (des Jahres, des Mannes), longer ones **-s** (des Termins).",
      },
    ],
    exercises: list("genitive", [
      choose("Das ist das Auto ___ Nachbarin.", "der", ["die", "des"]),
      choose("Trotz ___ Regens gehen wir spazieren.", "des", ["dem", "der"]),
      choose("Während ___ Pause trinke ich Kaffee.", "der", ["die", "des"]),
      choose("Innerhalb ___ Woche bekommen Sie eine Antwort.", "einer", ["eine", "eines"]),
      gap("Am Ende des ___ bekomme ich mein Gehalt.", ["Monats"], { hint: "der Monat" }),
      gap("Die Farbe des ___ gefällt mir.", ["Kleides|Kleids"], { hint: "das Kleid" }),
      gap("Wegen ___ Streiks fährt heute kein Zug.", ["des"], { hint: "der Streik" }),
      fix(
        "Wegen das Wetter bleiben wir zu Hause.",
        ["Wegen des Wetters bleiben wir zu Hause."],
        "wegen + genitive: des Wetters.",
      ),
      say("the end of the week", ["das Ende der Woche"]),
    ]),
  },
  {
    id: "indirect-questions",
    level: "B1",
    title: "Asking politely",
    de: "Indirekte Fragen",
    rule: "After Können Sie mir sagen …, the question's verb goes to the end.",
    blocks: [
      {
        examples: [
          [
            "Wo **ist** der Bahnhof? → Können Sie mir sagen, wo der Bahnhof **ist**?",
            "Can you tell me where the station is?",
          ],
          ["**Kommt** er? → Weißt du, **ob** er **kommt**?", "Do you know whether he's coming?"],
        ],
      },
      {
        p: "Question words stay. A yes-or-no question gets **ob**. If the sentence starts with a statement (Ich weiß nicht, …), it ends with a full stop.",
      },
    ],
    exercises: list("indirect-questions", [
      order("Können Sie mir sagen, wo der Bahnhof ist?", "Can you tell me where the station is?"),
      order("Ich weiß nicht, wann der Zug kommt.", "I don't know when the train is coming."),
      order(
        "Wissen Sie, ob die Apotheke noch offen ist?",
        "Do you know whether the pharmacy is still open?",
      ),
      choose("Ich möchte wissen, ___ das kostet.", "wie viel", ["ob", "dass"]),
      choose("Weißt du, ___ er heute arbeitet?", "ob", ["dass", "wenn"]),
      choose("Können Sie mir sagen, wie ich zum Rathaus ___?", "komme", ["komme ich", "kommen"]),
      fix(
        "Können Sie mir sagen, wo ist die Post?",
        ["Können Sie mir sagen, wo die Post ist?"],
        "Inside another sentence, the verb goes to the end.",
      ),
      fix(
        "Ich weiß nicht, wenn er kommt.",
        ["Ich weiß nicht, ob er kommt.", "Ich weiß nicht, wann er kommt."],
        "whether: ob. at what time: wann. wenn doesn't fit here.",
      ),
      say("Do you know where he lives? (du)", ["Weißt du, wo er wohnt?"]),
    ]),
  },
  {
    id: "connectors",
    level: "B2",
    title: "obwohl, trotzdem, sowohl … als auch",
    de: "Konnektoren",
    rule: "Some send the verb to the end, some pull it forward, some do nothing.",
    blocks: [
      {
        table: {
          head: ["Verb at the end", "Verb right after", "No effect"],
          rows: [
            ["obwohl, während, sodass", "trotzdem, deshalb, außerdem", "und, aber, denn"],
            ["bevor, nachdem, sobald", "sonst, dennoch, allerdings*", "oder, sondern"],
          ],
        },
      },
      {
        examples: [
          ["**Obwohl** es regnet, gehen wir raus.", "Although it's raining, we're going out."],
          ["Es regnet. **Trotzdem** gehen wir raus.", "It's raining. We're going out anyway."],
          ["Sie spricht **sowohl** Hindi **als auch** Tamil.", "She speaks both Hindi and Tamil."],
          [
            "**Je** mehr ich übe, **desto** besser wird es.",
            "The more I practise, the better it gets.",
          ],
        ],
      },
      {
        tip: "In an oral exam, two or three of these used well show your level faster than rare vocabulary.",
      },
    ],
    exercises: list("connectors", [
      choose("___ er krank ist, geht er zur Arbeit.", "Obwohl", ["Trotzdem", "Weil"]),
      choose("Er ist krank. ___ geht er zur Arbeit.", "Trotzdem", ["Obwohl", "Denn"]),
      choose("Ich nehme weder Milch ___ Zucker.", "noch", ["oder", "und"]),
      choose("Je länger ich hier wohne, ___ besser verstehe ich die Leute.", "desto", [
        "als",
        "so",
      ]),
      choose("Beeil dich, ___ verpassen wir den Zug!", "sonst", ["trotzdem", "sondern"]),
      choose("Das ist nicht mein Fehler, ___ deiner.", "sondern", ["aber", "sonst"], {
        why: "Not A but B: sondern.",
      }),
      choose("Ruf mich an, ___ du angekommen bist.", "sobald", ["sodass", "trotzdem"]),
      order(
        "Obwohl die Wohnung teuer ist, nehme ich sie.",
        "Although the flat is expensive, I'm taking it.",
        { also: ["Ich nehme die Wohnung, obwohl sie teuer ist."] },
      ),
      order("Nachdem ich gegessen habe, gehe ich spazieren.", "After I've eaten, I go for a walk."),
      fix(
        "Es regnet, trotzdem wir gehen raus.",
        ["Es regnet, trotzdem gehen wir raus."],
        "trotzdem takes the first place, so the verb follows.",
      ),
      fix(
        "Obwohl ich bin müde, arbeite ich weiter.",
        ["Obwohl ich müde bin, arbeite ich weiter."],
        "obwohl sends the verb to the end.",
      ),
    ]),
  },
  {
    id: "n-declension",
    level: "B2",
    title: "dem Kunden, dem Kollegen",
    de: "n-Deklination",
    rule: "A small group of der nouns adds -(e)n everywhere except in the nominative.",
    blocks: [
      {
        table: {
          head: ["Nominativ", "Akkusativ", "Dativ", "Genitiv"],
          rows: [
            ["der Kunde", "den Kunde**n**", "dem Kunde**n**", "des Kunde**n**"],
            ["der Herr", "den Herr**n**", "dem Herr**n**", "des Herr**n**"],
            ["der Student", "den Student**en**", "dem Student**en**", "des Student**en**"],
          ],
        },
      },
      {
        p: "Mostly men and animals in **-e** (der Kollege, der Junge, der Löwe), words in **-ent, -ant, -ist, -at** (der Patient, der Polizist), and a few others: **Herr, Nachbar, Mensch, Name**.",
      },
    ],
    exercises: list("n-declension", [
      gap("Ich spreche mit einem ___.", ["Kollegen"], { hint: "der Kollege" }),
      gap("Kennen Sie Herrn Weber? Ja, ich kenne den ___.", ["Herrn"], { hint: "der Herr" }),
      gap("Wir müssen den ___ informieren.", ["Kunden"], { hint: "der Kunde" }),
      gap("Die Ärztin hilft dem ___.", ["Patienten"], { hint: "der Patient" }),
      gap("Wie ist die Schreibweise Ihres ___?", ["Namens"], {
        hint: "der Name",
        why: "Name adds -n and, in the genitive, -s as well.",
      }),
      choose("Ich habe einen netten ___.", "Nachbarn", ["Nachbar", "Nachbars"]),
      fix(
        "Ich habe den Polizist gefragt.",
        ["Ich habe den Polizisten gefragt."],
        "-ist words add -en: den Polizisten.",
      ),
      fix(
        "Guten Tag, ich möchte mit Herr Klein sprechen.",
        ["Guten Tag, ich möchte mit Herrn Klein sprechen."],
        "mit takes the dative: Herrn.",
      ),
    ]),
  },
];

export const TOPIC_BY_ID = new Map(TOPICS.map((topic) => [topic.id, topic]));

export function topicTitle(id: string): string {
  if (id === "word-choice") return "Word choice";
  return TOPIC_BY_ID.get(id as TopicId)?.title ?? "Other";
}
