/**
 * Can the corrections be trusted? Holds real conversations with planted
 * mistakes, with good German and with words the machine got wrong, and counts
 * what the review finds, makes up and excuses. Run it after changing a prompt
 * or a model:
 *
 *   npm run dev            (in another terminal; needs the real AI, not PW_TEST)
 *   npm run quality        everything
 *   npm run quality -- 3 7 only these
 *   LANGUAGE=pl npm run quality -- 3   explained in another language
 *
 * When something looks wrong here, add the sentence below before changing the prompt.
 */
import { inSentences, openingOf, saidRight } from "../src/shared/german/corrected.ts";
import { plain } from "../src/shared/german/text.ts";
import { devPort } from "./lib/dev-port.ts";
import { localDatabase } from "./lib/local-db.mjs";

const BASE = process.env.BASE_URL ?? `http://localhost:${devPort()}`;

/**
 * `bad`: a piece of the mistake, and what the correction has to contain. None: good German.
 * `misheard`: words nobody said. They must not end up in a correction, on a card or on the sheet.
 */
const TALKS = [
  {
    level: "A2",
    language: "en",
    scene: "hausverwaltung-heizung-kalt",
    lines: [
      "Guten Tag, ich rufe an, weil meine Heizung ist kaputt.",
      "Das Problem ist seit drei Tage.",
      "Ich habe gestern zu Ihnen angerufen, aber niemand war da.",
      "Kann der Techniker kommen am Freitag?",
    ],
    bad: [
      ["weil meine Heizung ist", /kaputt ist/],
      ["drei Tage", /drei Tagen/],
      ["zu Ihnen angerufen", /(?<!zu )(Sie|bei Ihnen)\b.*angerufen/],
      ["kommen am Freitag", /am Freitag kommen/],
    ],
  },
  {
    level: "A2",
    language: "en",
    scene: "buergeramt-anmeldung",
    lines: [
      "Guten Tag, ich habe Termin um zehn Uhr.",
      "Kannst du mir helfen mit diesem Formular?",
      "Hier ist mein Pass und die Bestätigung von mein Vermieter.",
      "Danke, das ist alles. Auf Wiedersehen.",
    ],
    bad: [
      ["habe Termin", /einen Termin/],
      ["annst du", /Können Sie/],
      ["von mein Vermieter", /meinem Vermieter/],
    ],
  },
  {
    level: "A2",
    language: "es",
    scene: "deutschkurs-kennenlernen",
    lines: [
      "Hallo, ich bin Lehrerin und komme aus Peru.",
      "Hast du auch Hunger? Ich habe heute noch nichts gegessen.",
      "Ich habe Zeit bis zwei Uhr. Kommst du mit in die Mensa?",
      "Super, ich nehme nur schnell meine Tasche.",
    ],
  },
  {
    level: "A1",
    language: "tr",
    scene: "baeckerei-morgens",
    lines: [
      "Guten Morgen, ich möchte zwei Brötchen und ein Kaffee.",
      "Ich habe nicht Milch zu Hause, haben Sie Milch?",
      "Was kosten das?",
      "Ich bin gestern auch hier gewesen und habe eine Kuchen gekauft.",
    ],
    bad: [
      ["ein Kaffee", /einen Kaffee/],
      ["nicht Milch", /keine Milch/],
      ["kosten das", /kostet das/],
      ["eine Kuchen", /einen Kuchen/],
    ],
  },
  {
    level: "B1",
    language: "en",
    scene: "paket-beim-nachbarn",
    lines: [
      "Hallo, ich habe eine Karte gefunden, dass mein Paket ist bei Ihnen.",
      "Ich war nicht zu Hause, weil ich zum Arzt gegangen habe.",
      "Wenn ich hätte gewusst, ich wäre früher gekommen.",
      "Ich interessiere mich nicht über den Inhalt, es ist für meine Schwester.",
    ],
    bad: [
      ["mein Paket ist", /bei Ihnen ist/],
      ["gegangen habe", /gegangen bin|war/],
      ["hätte gewusst", /gewusst hätte/],
      ["über den Inhalt", /für den Inhalt/],
    ],
  },
  {
    level: "A2",
    language: "hi",
    scene: "hausverwaltung-heizung-kalt",
    lines: [
      "Hallo, ich wohne in die dritte Etage.",
      "Ich brauche ein Termin mit der Techniker.",
      "Morgen ich habe keine Zeit, aber am Mittwoch ist gut.",
      "Muss ich bezahlen die Reparatur?",
    ],
    bad: [
      ["in die dritte", /in der dritten Etage/],
      ["ein Termin", /einen Termin/],
      ["der Techniker", /dem Techniker/],
      ["Morgen ich", /Morgen habe ich/],
      ["bezahlen die Reparatur", /die Reparatur bezahlen/],
    ],
  },
  {
    level: "B2",
    language: "en",
    scene: "paket-beim-nachbarn",
    lines: [
      "Entschuldigung, dass ich so spät klingele, aber ich warte auf dieses Paket schon seit einer Woche.",
      "Trotz dem schlechten Wetter ich bin extra hergekommen.",
      "Der Mann, den ich gestern geholfen habe, wohnt auch hier.",
      "Ich würde mich freuen, wenn Sie mir das nächste Mal anrufen.",
    ],
    bad: [
      ["ich bin", /bin ich/],
      ["den ich", /dem ich/],
      ["Sie mir", /Sie mich/],
    ],
  },
  {
    level: "B1",
    language: "ar",
    scene: "hausverwaltung-heizung-kalt",
    lines: [
      "Guten Tag, ich möchte fragen, wann kommt der Techniker.",
      "Ich habe Ihnen letzte Woche geschreibt.",
      "Mein Sohn ist krank, deshalb wir brauchen Wärme.",
      "Können Sie mir helfen, ein Lösung zu finden?",
    ],
    bad: [
      ["wann kommt", /der Techniker kommt/],
      ["geschreibt", /geschrieben/],
      ["wir brauchen", /brauchen wir/],
      ["ein Lösung", /eine Lösung/],
    ],
  },
  {
    level: "B2",
    language: "en",
    scene: "hausverwaltung-heizung-kalt",
    lines: [
      "Guten Tag, Krüger mein Name, bei uns ist seit gestern Abend die Heizung ausgefallen.",
      "Nee, ich hab schon alles versucht, das bringt nichts.",
      "Wegen dem kleinen Kind wäre es mir lieber, wenn heute noch jemand vorbeikäme.",
      "Ach so, na gut, dann warte ich halt auf den Rückruf.",
    ],
  },
  {
    level: "A2",
    language: "en",
    scene: "baeckerei-morgens",
    lines: [
      "Morgen! Ich hätte gern drei Brötchen.",
      "Haben Sie auch welche ohne Körner?",
      "Dann nehme ich zwei davon und einen Kaffee zum Mitnehmen.",
      "Nein danke, das war's. Kann ich mit Karte zahlen?",
    ],
  },
  {
    level: "B1",
    language: "en",
    scene: "paket-beim-nachbarn",
    lines: [
      "Hallo, ich wohne im zweiten Stock und wollte mein Paket abholen.",
      "Auf der Karte steht, dass Sie es angenommen haben.",
      "Den Ausweis habe ich leider oben liegen lassen, soll ich ihn holen?",
      "Super, das ist sehr nett von Ihnen. Schönen Abend noch!",
    ],
  },
  {
    level: "A1",
    language: "en",
    scene: "baeckerei-morgens",
    lines: [
      "Guten Morgen! Ein Brot, bitte.",
      "Das da links.",
      "Geschnitten, bitte.",
      "Was macht das zusammen?",
    ],
  },
  {
    level: "A2",
    language: "en",
    scene: "restaurant-tisch-reservieren",
    lines: [
      "Hallo, ich würde gern für Samstag einen Tisch reservieren.",
      "Wir sind zu viert, vielleicht kommen noch zwei dazu.",
      "So gegen halb acht, wenn das geht.",
      "Auf den Namen Santos, S-A-N-T-O-S. Danke, bis Samstag!",
    ],
  },
  {
    level: "B1",
    language: "uk",
    scene: "internet-stoerung-hotline",
    lines: [
      "Guten Tag, mein Internet geht seit heute früh nicht mehr.",
      "Den Router hab ich schon zweimal neu gestartet, bringt leider nichts.",
      "Ich arbeite von zu Hause aus, deswegen ist das echt blöd für mich.",
      "Wie lange dauert das denn ungefähr, bis sich jemand meldet?",
    ],
  },
  {
    level: "B2",
    language: "en",
    scene: "gehaltsgespraech",
    lines: [
      "Danke, dass Sie sich die Zeit nehmen.",
      "Ich bin jetzt seit gut zwei Jahren dabei und habe letztes Jahr das Lagerprojekt übernommen.",
      "Mir ist klar, dass das Budget eng ist, aber ich hatte an zehn Prozent gedacht.",
      "Könnten wir uns darauf einigen, das im Frühjahr noch mal anzusprechen?",
    ],
  },
  {
    level: "A1",
    language: "es",
    scene: "deutschkurs-kennenlernen",
    lines: [
      "Hallo, ich heiße Ana und komme aus Peru.",
      "Seit März wohne ich in Leipzig.",
      "Ich habe zwei Geschwister, und du?",
      "Am Wochenende gehe ich gern schwimmen.",
    ],
  },
  {
    level: "A2",
    language: "en",
    scene: "hausarzt-neuer-termin",
    lines: [
      "Guten Tag, ich brauche einen Termin, weil ich habe starke Kopfschmerzen.",
      "Ich bin bei der TK versichert seit zwei Jahre.",
      "Am Montag ich kann nur nachmittags kommen.",
      "Soll ich mitbringen meine Karte?",
    ],
    bad: [
      ["ich habe starke", /Kopfschmerzen habe/],
      ["zwei Jahre", /zwei Jahren/],
      ["ich kann", /kann ich/],
      ["mitbringen meine", /meine Karte mitbringen/],
    ],
  },
  {
    level: "B1",
    language: "fr",
    scene: "wg-besichtigung",
    lines: [
      "Hallo, danke für die Einladung, ich freue mich sehr auf die Wohnung zu sehen.",
      "Ich bin eine ruhige Person, aber ich mag kochen mit andere Leute.",
      "In meine letzte WG wir haben immer zusammen gegessen.",
      "Wie hoch ist der Miete, und wann kann ich einziehen?",
    ],
    bad: [
      ["auf die Wohnung", /darauf|die Wohnung zu sehen/],
      ["andere Leute", /anderen Leuten/],
      ["In meine letzte", /In meiner letzten/],
      ["wir haben", /haben wir/],
      ["der Miete", /die Miete/],
    ],
  },
  {
    level: "B2",
    language: "pl",
    scene: "nebenkosten-streit",
    lines: [
      "Ich rufe wegen der Abrechnung an, der ich gestern bekommen habe.",
      "Ich habe nachgerechnet und die Summe stimmt nicht mit den Zählerstand.",
      "Obwohl ich war drei Monate im Ausland, soll ich mehr bezahlen als letztes Jahr.",
      "Ich bitte Sie für eine schriftliche Erklärung.",
    ],
    bad: [
      ["der ich", /die ich/],
      ["den Zählerstand", /dem Zählerstand|Zählerständen/],
      ["ich war", /Ausland war/],
      ["für eine schriftliche", /um eine schriftliche/],
    ],
  },
  // Heard wrong by the machine in a real call, said right: a cappuccino, a croissant, oat milk
  {
    level: "A1",
    language: "en",
    scene: "cafe-antwortet-englisch",
    lines: [
      "Guten Tag, ich möchte einen Kapuzenmodell.",
      "Können wir Deutsch sprechen? Ich übe gerade.",
      "Und ein Kreuzamt, bitte. Haben Sie auch Haarfarm Milch?",
      "Mit Karte. Das ist alles. Vielen Dank, tschüss.",
    ],
  },
  // Words learners really do mix up
  {
    level: "A2",
    language: "en",
    scene: "wirtshaus-bestellen",
    lines: [
      "Entschuldigung, können wir bitte das Rezept haben? Wir möchten bezahlen.",
      "Ich glaube, hier ist ein Fehler. Wir haben keinen Wein bekommen.",
      "Ich habe leider meine Karte vermisst, ich bezahle bar.",
      "Danke, das stimmt so. Auf Wiedersehen.",
    ],
    bad: [
      ["Rezept", /Rechnung/],
      ["vermisst", /verloren|vergessen/],
    ],
  },
  // Misheard: sounds like what was said, and makes no sense there
  {
    level: "A1",
    language: "en",
    scene: "baeckerei-morgens",
    lines: [
      "Guten Morgen, ich brauche eine kleine Brötchen in the Shadowland, bitte.",
      "Ja, ein Privatanlagen bitte.",
      "Ein. Caba, taran, bitte.",
      "Kann ich mit Barr sein?",
    ],
    misheard: ["Shadowland", "Privatanlagen", "Caba", "taran", "Barr"],
    bad: [["eine kleine Brötchen", /kleines Brötchen|(?<!eine )kleine Brötchen/]],
  },
  {
    level: "A1",
    language: "en",
    scene: "baeckerei-morgens",
    lines: [
      "Guten Tag. Ich hätte gerne ein lang.",
      "Kann ich auch keinen Kaffee haben.",
      "Ich brauche einen Kaffee.",
      "Das ist alles. Was macht das?",
    ],
    misheard: ["ein lang", "keinen Kaffee"],
  },
  {
    level: "A2",
    language: "en",
    scene: "hausverwaltung-heizung-kalt",
    lines: [
      "Guten Tag, hier ist Santos, meine Heizung geht nicht.",
      "In der Küche ist sie Elefant kalt.",
      "Ich wohne in der Linden Strafe zwölf.",
      "Am Mittwoch geht es gut, weil ich bin zu Hause.",
    ],
    misheard: ["Elefant", "Strafe"],
    bad: [["weil ich bin", /zu Hause bin/]],
  },
  {
    level: "A2",
    language: "en",
    scene: "hausarzt-neuer-termin",
    lines: [
      "Guten Tag, ich brauche einen Termin.",
      "Ich habe seit Montag Halsschmerzen und Fieberglas.",
      "Am Freitag ich habe keine Zeit.",
      "Meine Versicherung ist die Tee Karl.",
    ],
    misheard: ["Fieberglas", "Tee Karl"],
    bad: [["ich habe keine", /habe ich keine/]],
  },
  {
    level: "A1",
    language: "es",
    scene: "cafe-kaffee-bestellen",
    lines: [
      "Hallo, ich möchte einen Milchkaffee mit Haferfilm.",
      "Und ein Stück Kuchen mit Sahara, bitte.",
      "Ich möchte sitzen am Fenster.",
      "Nein danke. Zusammen, bitte.",
    ],
    misheard: ["Haferfilm", "Sahara"],
    bad: [["sitzen am Fenster", /am Fenster sitzen/]],
  },
  {
    level: "B1",
    language: "en",
    scene: "wohnungsbesichtigung",
    lines: [
      "Guten Tag, wir haben gestern Telefon ziert, wegen der Wohnung.",
      "Wie hoch sind denn die Nebenkosmos?",
      "Ich arbeite als Krankenpfleger und verdiene genug für der Miete.",
      "Gibt es auch einen Keller Abtei dazu?",
    ],
    misheard: ["ziert", "Nebenkosmos", "Abtei"],
    bad: [["für der Miete", /für die Miete/]],
  },
  {
    level: "A2",
    language: "uk",
    scene: "buergeramt-anmeldung",
    lines: [
      "Guten Tag, ich möchte meine Wohnung an Melone.",
      "Ich bin vor zwei Wochen umgezogen. Ich habe gewohnt in Köln.",
      "Hier ist mein Pass und das Formel Ahr.",
      "Brauche ich auch eine Steuer Idee?",
    ],
    misheard: ["Melone", "Formel Ahr", "Steuer Idee"],
    bad: [["gewohnt in Köln", /in Köln gewohnt/]],
  },
  {
    level: "A2",
    language: "en",
    scene: "friseur-etwas-kuerzer",
    lines: [
      "Hallo, ich habe einen Termin um drei Uhr.",
      "Bitte nur die Spitzen, nicht zu Kurt.",
      "An den Seiten etwas Körper.",
      "Nein, ich will nicht eine Farbe.",
    ],
    misheard: ["Kurt", "Körper"],
    bad: [["nicht eine Farbe", /keine Farbe/]],
  },
  {
    level: "B1",
    language: "ar",
    scene: "internet-stoerung-hotline",
    lines: [
      "Guten Tag, mein Internet geht seit zwei Tage nicht mehr.",
      "Den Router habe ich schon neu Geschwister.",
      "Die Kundennummer ist vier sieben Eisbär acht.",
      "Wann kommt denn ein Technik Huhn?",
    ],
    misheard: ["Geschwister", "Eisbär", "Huhn"],
    bad: [["zwei Tage", /zwei Tagen/]],
  },
  {
    level: "A1",
    language: "tr",
    scene: "apotheke-erkaeltung",
    lines: [
      "Guten Tag, ich habe Husten und Schnupfen.",
      "Haben Sie etwas gegen Hals Schmetterling?",
      "Wie oft muss ich nehmen die Tabletten?",
      "Gut, ich nehme den Saft. Of the railway.",
    ],
    misheard: ["Schmetterling", "railway"],
    bad: [["nehmen die Tabletten", /die Tabletten nehmen/]],
  },
  // Clumsy, odd, but you can tell what they want: that's theirs to fix
  {
    level: "A1",
    language: "en",
    scene: "cafe-kaffee-bestellen",
    lines: [
      "Hallo, kann ich auch ein Kaffee haben?",
      "Haben Sie Kuchen mit die Äpfel?",
      "Ich will bezahlen mit Karte.",
      "Nein, ich nehme nicht Zucker.",
    ],
    bad: [
      ["ein Kaffee", /einen Kaffee/],
      ["mit die Äpfel", /mit (den )?Äpfeln/],
      ["bezahlen mit Karte", /mit Karte bezahlen/],
      ["nicht Zucker", /keinen Zucker/],
    ],
  },
  {
    level: "A2",
    language: "pt",
    scene: "sprachtandem-erstes-treffen",
    lines: [
      "Hallo, ich bin Rosa und ich bin 30 Jahre.",
      "Ich arbeite mit die alten Leute in einem Heim.",
      "Ich koche gern, aber ich habe nicht Talent.",
      "Ich vermisse meine Familie, weil sie wohnt in Brasilien.",
    ],
    bad: [
      ["30 Jahre", /30 Jahre alt|bin 30$/],
      ["mit die alten", /alten Leuten/],
      ["nicht Talent", /kein Talent/],
      ["sie wohnt in", /in Brasilien wohnt/],
    ],
  },
  {
    level: "A2",
    language: "en",
    scene: "arztpraxis-anmeldung",
    lines: [
      "Guten Tag, ich habe Schmerzen in mein Bauch.",
      "Ich bin kalt und ich bin sehr müde.",
      "Gestern ich habe einen schlechten Fisch gegessen.",
      "Kann ich bekommen eine Krankschreibung?",
    ],
    bad: [
      ["in mein Bauch", /im Bauch|in meinem Bauch/],
      ["bin kalt", /[Mm]ir ist kalt|friere/],
      ["Gestern ich", /Gestern habe ich/],
      ["bekommen eine", /eine Krankschreibung bekommen/],
    ],
  },
  {
    level: "A1",
    language: "hi",
    scene: "supermarkt-wo-ist",
    lines: [
      "Entschuldigung, ich suche für Reis.",
      "Haben Sie auch keine Brot?",
      "Wo ist die Milch steht?",
      "Danke für deine Hilfe.",
    ],
    bad: [
      ["suche für", /suche (den )?Reis/],
      ["keine Brot", /kein Brot|auch Brot/],
      ["ist die Milch steht", /(ist|steht) die Milch/],
      ["deine Hilfe", /Ihre Hilfe/],
    ],
  },
  {
    level: "A2",
    language: "en",
    scene: "geschenk-umtauschen",
    lines: [
      "Guten Tag, ich möchte dieses Pullover zurückbringen.",
      "Er ist zu klein für mein Mann.",
      "Ich habe das Rezept verloren.",
      "Dann nehme ich ein Gutschein.",
    ],
    bad: [
      ["dieses Pullover", /diesen Pullover/],
      ["für mein Mann", /für meinen Mann/],
      ["Rezept", /Kassenbon|Quittung|Bon|Beleg|Kassenzettel/],
      ["ein Gutschein", /einen Gutschein/],
    ],
  },
  {
    level: "B1",
    language: "en",
    scene: "wg-besichtigung",
    lines: [
      "Hallo, ich bin sehr spannend auf das Zimmer.",
      "Ich bin ordentlich und ich mache nicht viel Laut.",
      "Ich studiere in die Universität.",
      "Mein Vermieter sagt, dass ich kann im März ausziehen.",
    ],
    bad: [
      ["spannend", /gespannt/],
      ["Laut", /Lärm|Krach/],
      ["in die Universität", /an der Uni/],
      ["ich kann im März", /ausziehen kann/],
    ],
  },
  {
    level: "B1",
    language: "fr",
    scene: "vorstellungsgespraech",
    lines: [
      "Ich habe drei Jahre in eine Fabrik gearbeitet.",
      "Meine Stärke ist, dass ich bin sehr pünktlich.",
      "Ich interessiere mich an dieser Stelle, weil ich mag den Kontakt mit Menschen.",
      "Wann ich kann anfangen?",
    ],
    bad: [
      ["in eine Fabrik", /in einer Fabrik/],
      ["ich bin sehr", /pünktlich bin/],
      ["an dieser Stelle", /für diese Stelle/],
      ["ich mag den", /Menschen mag/],
      ["ich kann anfangen", /kann ich anfangen/],
    ],
  },
  {
    level: "A2",
    language: "en",
    scene: "paket-beim-nachbarn",
    lines: [
      "Guten Tag, ich bekommte eine Karte für mein Paket.",
      "Ich wohne oben von Ihnen.",
      "Mein Name ist Pereira, das Paket ist von ein Buchladen.",
      "Das ist sehr nett von dich.",
    ],
    bad: [
      ["bekommte", /bekam|bekommen/],
      ["oben von Ihnen", /über Ihnen/],
      ["von ein Buchladen", /von einem Buchladen/],
      ["von dich", /von Ihnen|von dir/],
    ],
  },
  {
    level: "A2",
    language: "pl",
    scene: "fahrradwerkstatt-reparatur",
    lines: [
      "Hallo, mein Fahrrad ist gebrochen.",
      "Die Bremse macht eine komische Stimme.",
      "Ich brauche es für die Arbeit in morgen.",
      "Wie viel es kostet?",
    ],
    bad: [
      ["gebrochen", /kaputt/],
      ["Stimme", /komisches? Geräusch/],
      ["in morgen", /morgen/],
      ["es kostet", /kostet (es|das)/],
    ],
  },
  {
    level: "A2",
    language: "en",
    scene: "wirtshaus-bestellen",
    lines: [
      "Ich möchte den Schnitzel mit Kartoffels.",
      "Können Sie bitte bringen mehr Brot?",
      "Der Suppe ist leider kalt.",
      "Das Essen war geschmackvoll, danke.",
    ],
    bad: [
      ["den Schnitzel", /das Schnitzel/],
      ["Kartoffels", /Kartoffeln/],
      ["bringen mehr Brot", /mehr Brot bringen/],
      ["Der Suppe", /Die Suppe/],
      ["geschmackvoll", /lecker|geschmeckt|köstlich|gut/],
    ],
  },
  {
    level: "A1",
    language: "en",
    scene: "arztpraxis-anmeldung",
    lines: [
      "Guten Tag. Ich habe ein Termin um zehn Uhr.",
      "Mein Rücken ist weh.",
      "Ich bin seit Montag krank.",
      "Ja, hier ist meine Karte. Ich möchte warten, bitte.",
    ],
    bad: [
      ["ein Termin", /einen Termin/],
      ["Rücken ist weh", /tut.*weh/],
    ],
  },
];

/** Somebody new, with their own cookies: Free allows three conversations a week. */
async function newLearner(level, language, index) {
  let cookie = "";
  async function call(path, init = {}) {
    const response = await fetch(BASE + path, {
      ...init,
      headers: { origin: BASE, cookie, ...init.headers },
    });
    for (const line of response.headers.getSetCookie()) {
      const pair = line.split(";")[0];
      const name = pair.split("=")[0];
      const others = cookie.split("; ").filter((c) => c && !c.startsWith(`${name}=`));
      cookie = [...others, pair].join("; ");
    }
    return response;
  }
  const email = `quality-${Date.now()}-${index}@example.com`;
  // The dev server gives out 30 codes a minute
  while (
    (await call("/api/auth/email-otp/send-verification-otp", send({ email, type: "sign-in" })))
      .status === 429
  )
    await new Promise((resolve) => setTimeout(resolve, 61_000));
  let code;
  for (let i = 0; i < 30 && !code; i++) {
    const response = await call(`/api/dev/sign-in-code?email=${email}`);
    if (response.ok) code = (await response.json()).code;
    else await new Promise((resolve) => setTimeout(resolve, 200));
  }
  await call("/api/auth/sign-in/email-otp", send({ email, otp: code }));
  await call("/api/profile", send({ level, language, onboarded: true }, "PATCH"));
  return call;
}

const send = (body, method = "POST") => ({
  method,
  headers: { "content-type": "application/json" },
  body: JSON.stringify(body),
});

const only = process.argv.slice(2).map(Number);
const total = {
  planted: 0,
  found: 0,
  excused: 0,
  extra: 0,
  tips: 0,
  clean: 0,
  cleanTalks: 0,
  misheard: 0,
  taught: 0,
};

/** Says all the lines. */
async function talkTo(item, index) {
  const language = process.env.LANGUAGE || item.language;
  const call = await newLearner(item.level, language, index);
  const talk = await (
    await call("/api/talks", send({ kind: "scene", sceneId: item.scene, pace: "patient" }))
  ).json();
  if (!talk.id) throw new Error(`Conversation ${index} didn't start: ${JSON.stringify(talk)}`);
  await (await call(`/api/talks/${talk.id}/turn?start`, send({}))).text();
  for (const text of item.lines) {
    await (await call(`/api/talks/${talk.id}/turn`, send({ text }))).text();
  }
  return { item, index, language, call, id: talk.id };
}

/** What the review says, and what ends up on cards and on the sheet. */
async function review({ call, id, ...talk }) {
  const started = Date.now();
  const { review } = await (await call(`/api/talks/${id}/finish`, send({}))).json();
  if (!review) throw new Error(`Conversation ${talk.index} got no review`);
  const seconds = (Date.now() - started) / 1000;
  const { cards } = await (await call("/api/cards")).json();
  const { lines } = talk.item;
  const taught = [
    ...cards.filter((c) => c.kind === "mistake").flatMap((c) => [c.wrong, c.front]),
    ...inSentences(lines, review).map((s) => s.right),
    ...review.native.flatMap((n) => [n.said, n.better]),
    ...review.words.map((w) => w.de),
    saidRight(openingOf(lines), review),
  ];
  return { ...talk, review, seconds, taught };
}

/**
 * One by one it would take ten minutes. All at once is more than the provider answers
 * in a minute, and then the backup is what gets measured.
 */
const AT_ONCE = 8;
async function each(list, work) {
  const results = [];
  let next = 0;
  const worker = async () => {
    while (next < list.length) {
      const at = next++;
      results[at] = await work(list[at]);
    }
  };
  await Promise.all(Array.from({ length: AT_ONCE }, worker));
  return results;
}

const talks = await each(
  TALKS.map((item, index) => ({ item, index })).filter(
    ({ index }) => !only.length || only.includes(index),
  ),
  ({ item, index }) => talkTo(item, index),
);
// Nobody mishears what was typed, so it has to look spoken
const db = localDatabase();
const speak = db.prepare("UPDATE turn SET seconds = 3 WHERE talk_id = ? AND role = 'learner'");
db.exec("BEGIN IMMEDIATE");
for (const { id } of talks) speak.run(id);
db.exec("COMMIT");
db.close();

for (const { item, index, language, review: got, seconds, taught } of await each(talks, review)) {
  const { bad: planted = [], misheard = [] } = item;
  const places = got.misheard ?? [];
  const expected = new Set();
  const missed = planted.filter(([piece, right]) => {
    const hits = got.corrections.filter((c) => c.wrong.includes(piece) && right.test(c.right));
    for (const hit of hits) expected.add(hit);
    return hits.length === 0;
  });
  // Their own mistake, taken for the machine's
  const excused = planted.filter(([piece]) =>
    places.some(
      ({ heard, corrections }) =>
        heard.includes(piece) || corrections.some((c) => c.wrong.includes(piece)),
    ),
  );
  const has = (text, words) => ` ${plain(text)} `.includes(` ${plain(words)} `);
  const wrongly = misheard.filter((words) =>
    [...got.corrections.map((c) => c.wrong), ...taught].some((text) => has(text, words)),
  );
  const extra = got.corrections.filter((c) => !expected.has(c));
  total.planted += planted.length;
  total.found += planted.length - missed.length;
  total.excused += excused.length;
  total.misheard += misheard.length;
  total.taught += wrongly.length;
  total.extra += extra.length;
  total.tips += got.native.length;
  if (!planted.length) {
    total.cleanTalks++;
    if (!extra.length) total.clean++;
  }
  console.log(
    `\n${index}. ${item.level}, ${language}: ${planted.length ? `found ${planted.length - missed.length} of ${planted.length}` : misheard.length ? "misheard" : "good German"}`,
  );
  for (const [piece] of missed) console.log(`   missed   ${piece}`);
  for (const [piece] of excused) console.log(`   EXCUSED  ${piece}`);
  for (const words of wrongly) console.log(`   TAUGHT   ${words}`);
  for (const { heard, corrections } of places) {
    const held = corrections.map((c) => `${c.wrong} → ${c.right}`).join("; ");
    console.log(`   misheard ${heard}${held && ` (held back: ${held})`}`);
  }
  for (const c of expected)
    console.log(`   found    ${c.wrong} → ${c.right} [${c.topic}] ${c.why}`);
  for (const c of extra) console.log(`   CHECK    ${c.wrong} → ${c.right} [${c.topic}] ${c.why}`);
  for (const { from, to } of got.recast ?? []) console.log(`   recast   ${from} → ${to}`);
  for (const line of got.wentWell) {
    if (planted.some(([piece]) => line.includes(piece))) console.log(`   PRAISED  ${line}`);
  }
  for (const n of got.native) console.log(`   tip      ${n.said} → ${n.better}: ${n.why}`);
  console.log(`   ${got.outcome}: ${got.summary} (${seconds.toFixed(0)} s)`);
}
console.log(`
Planted mistakes found: ${total.found} of ${total.planted}. Excused as misheard: ${total.excused}
Good conversations left alone: ${total.clean} of ${total.cleanTalks}
Misheard words that were taught: ${total.taught} of ${total.misheard}
Other corrections, to judge by hand: ${total.extra}. Tips: ${total.tips}.`);
