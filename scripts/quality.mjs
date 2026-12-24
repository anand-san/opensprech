/**
 * Can the corrections be trusted? Holds real conversations with planted
 * mistakes and with good German, and counts what the review finds and what it
 * makes up. Run it after changing a prompt or a model:
 *
 *   npm run dev            (in another terminal; needs the real AI, not PW_TEST)
 *   npm run quality        everything
 *   npm run quality -- 3 7 only these
 *   LANGUAGE=pl npm run quality -- 3   explained in another language
 *
 * When something looks wrong here, add the sentence below before changing the prompt.
 */
const BASE = process.env.BASE_URL ?? "http://localhost:5760";

/** `bad`: a piece of the mistake, and what the correction has to contain. None: good German. */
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
  await call("/api/auth/email-otp/send-verification-otp", send({ email, type: "sign-in" }));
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
const total = { planted: 0, found: 0, extra: 0, tips: 0, clean: 0, cleanTalks: 0 };
async function hold(item, index) {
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
  const started = Date.now();
  const { review } = await (await call(`/api/talks/${talk.id}/finish`, send({}))).json();
  if (!review) throw new Error(`Conversation ${index} got no review`);
  return { item, index, language, review, seconds: (Date.now() - started) / 1000 };
}

// All at once: waiting for each other would take ten minutes
const held = await Promise.all(
  TALKS.map((item, index) => ({ item, index }))
    .filter(({ index }) => !only.length || only.includes(index))
    .map(({ item, index }) => hold(item, index)),
);
for (const { item, index, language, review, seconds } of held) {
  const planted = item.bad ?? [];
  const expected = new Set();
  const missed = planted.filter(([piece, right]) => {
    const hits = review.corrections.filter((c) => c.wrong.includes(piece) && right.test(c.right));
    for (const hit of hits) expected.add(hit);
    return hits.length === 0;
  });
  const extra = review.corrections.filter((c) => !expected.has(c));
  total.planted += planted.length;
  total.found += planted.length - missed.length;
  total.extra += extra.length;
  total.tips += review.native.length;
  if (!planted.length) {
    total.cleanTalks++;
    if (!extra.length) total.clean++;
  }
  console.log(
    `\n${index}. ${item.level}, ${language}: ${planted.length ? `found ${planted.length - missed.length} of ${planted.length}` : "good German"}`,
  );
  for (const [piece] of missed) console.log(`   missed   ${piece}`);
  for (const c of expected)
    console.log(`   found    ${c.wrong} → ${c.right} [${c.topic}] ${c.why}`);
  for (const c of extra) console.log(`   CHECK    ${c.wrong} → ${c.right} [${c.topic}] ${c.why}`);
  for (const line of review.wentWell) {
    if (planted.some(([piece]) => line.includes(piece))) console.log(`   PRAISED  ${line}`);
  }
  for (const n of review.native) console.log(`   tip      ${n.said} → ${n.better}: ${n.why}`);
  console.log(`   ${review.outcome}: ${review.summary} (${seconds.toFixed(0)} s)`);
}
console.log(`
Planted mistakes found: ${total.found} of ${total.planted}
Good conversations left alone: ${total.clean} of ${total.cleanTalks}
Other corrections, to judge by hand: ${total.extra}. Tips: ${total.tips}.`);
