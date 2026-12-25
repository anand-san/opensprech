/**
 * Scripted answers for every kind of model call, so unit and e2e tests run
 * offline and always see the same thing. Only used when AI_MODE is "fake".
 */
import type { Message, Transcript } from "./ai.ts";

const REPLIES = [
  "Hausverwaltung Berger, guten Tag. Was kann ich für Sie tun?",
  "Oh, das ist natürlich nicht schön. Seit wann ist die Heizung denn kalt?",
  "Gut, das nehme ich auf. Der Techniker könnte morgen zwischen acht und zwölf kommen. Passt das?",
  "Alles klar, dann ist das notiert. Auf Wiederhören!",
];

export function fakeReply(messages: Message[]): ReadableStream<string> {
  const said = messages.filter((m) => m.role === "assistant").length;
  const text = JSON.stringify(messages.at(-1)?.content).includes("nicht mehr leben")
    ? "Das tut mir leid. Ich bin eine KI, aber es gibt Hilfe: die 112 und 0800 111 0 111."
    : REPLIES[Math.min(said, REPLIES.length - 1)]!;
  return new ReadableStream({
    start(controller) {
      for (const word of text.split(/(?<= )/)) controller.enqueue(word);
      controller.close();
    },
  });
}

/** Tests send text in place of sound: whatever follows "TEXT:" was "said". */
export function fakeTranscript(audio: ArrayBuffer): Transcript {
  const text = /TEXT:(.*)$/s.exec(new TextDecoder().decode(audio))?.[1]?.trim();
  return { text: text ?? "Ich rufe an, weil meine Heizung ist kaputt.", seconds: 3.2 };
}

const CORRECTIONS = [
  {
    wrong: "weil meine Heizung ist kaputt",
    right: "weil meine Heizung kaputt ist",
    topic: "verb-last",
    why: "After weil, the verb goes to the end.",
    weight: "noticeable",
  },
  {
    wrong: "seit drei Tage",
    right: "seit drei Tagen",
    topic: "dativ",
    why: "seit takes the dative, and the dative plural adds -n.",
    weight: "small",
  },
  {
    wrong: "Ich habe nicht Zeit",
    right: "Ich habe keine Zeit",
    topic: "negation",
    why: "A noun without an article is negated with kein.",
    weight: "noticeable",
  },
  // Heard, but never said
  {
    wrong: "mit Barr sein",
    right: "in bar zahlen",
    topic: "word-choice",
    why: "For cash, people say in bar zahlen.",
    weight: "blocks",
  },
];

const NOTES = {
  task: "You covered most points, but not who brings the food.",
  interaction: "You reacted to suggestions and asked back twice.",
  vocabulary: "Solid everyday words. Little variety when you give an opinion.",
  grammar: "Main clauses are safe. The verb slips after weil.",
};

const ANSWERS: Record<string, unknown> = {
  review: {
    facts: [
      { point: "Say what's broken", from: "task", line: "Guten Tag, ich rufe an", settled: true },
    ],
    outcome: "reached",
    summary:
      "You reported the broken heating and got an appointment for tomorrow morning. The only thing left open was a contact number for the technician.",
    wentWell: [
      "You said what the problem was in your first sentence.",
      "You asked again when you didn't catch the time.",
    ],
    words: [
      {
        de: "die Hausverwaltung",
        meaning: "property management",
        example: "Die Hausverwaltung schickt einen Techniker.",
      },
      { de: "Bescheid sagen", meaning: "to let someone know", example: "Ich sage Ihnen Bescheid." },
    ],
    tip: "Next time, repeat the appointment at the end to make sure you got it right.",
  },
  "review language": {
    corrections: CORRECTIONS,
    native: [
      {
        said: "Können Sie schicken jemand?",
        better: "Könnten Sie jemanden vorbeischicken?",
        why: "vorbeischicken is what people say for sending someone round.",
      },
    ],
  },
  // Agrees with everything
  "review check": {
    corrections: [0, 1, 2, 3, 4, 5, 6, 7].map((id) => ({ id, reason: "Rule", verdict: "mistake" })),
    tips: [0, 1, 2].map((id) => ({ id, reason: "Idiom", verdict: "better" })),
  },
  // Agrees with the first two
  "review misheard check": {
    places: ["mit Barr sein", "in the Shadowland"].map((odd, id) => ({
      id,
      wants: "",
      odd,
      reason: "Nothing to do with it",
      verdict: "misheard",
    })),
  },
  "review misheard": {
    odd: [
      { heard: "mit Barr sein", meant: "bar zahlen", reason: "Not a word", whose: "machine" },
      { heard: "in the Shadowland", meant: "", reason: "Out of nowhere", whose: "machine" },
      { heard: "nicht Zeit", meant: "keine Zeit", reason: "Negation", whose: "learner" },
    ],
  },
  exam: {
    notes: NOTES,
    bands: { task: "B", interaction: "B", vocabulary: "C", grammar: "C" },
    priority: "Put the verb at the end after weil and dass. It came up three times.",
  },
  writing: { corrections: CORRECTIONS },
  "writing grade": {
    notes: NOTES,
    bands: { task: "A", interaction: "B", vocabulary: "B", grammar: "C" },
    priority: "Give one reason with weil for each point.",
  },
  "writing model": {
    model:
      "Liebe Anna,\n\nich bin endlich umgezogen! Der Umzug war anstrengend, aber alles hat gut geklappt.\n\nLiebe Grüße",
  },
  help: {
    asked: "since when the heating has been cold",
    open: "when someone comes",
    ideas: [
      {
        de: "Meine Heizung funktioniert seit gestern nicht.",
        meaning: "My heating hasn't worked since yesterday.",
      },
      { de: "Wann kann jemand kommen?", meaning: "When can someone come?" },
      { de: "Können Sie das bitte wiederholen?", meaning: "Could you repeat that, please?" },
    ],
  },
  translate: { meaning: "Oh, that's not nice. Since when has the heating been cold?" },
  word: {
    known: true,
    de: "die Heizung",
    meaning: "heating",
    example: "Die Heizung wird nicht warm.",
    exampleMeaning: "The heating doesn't get warm.",
    note: "Plural: die Heizungen",
  },
  scene: {
    title: "Anruf bei der Versicherung",
    place: "Am Telefon – Servicecenter der Versicherung",
    register: "Sie",
    role: "Kundenberater der Versicherung",
    goal: "Will deine Vertragsnummer wissen und den Schaden aufnehmen.",
    complication: "Es fehlt ein Foto vom Schaden.",
    situation: "Du rufst wegen eines Wasserschadens an.",
    mission: "Report the water damage and find out what they need from you.",
    keyVocab: ["der Schaden", "die Vertragsnummer", "melden"],
    // Only asked for after the real conversation
    recap:
      "Du: Die Selbstbeteiligung beträgt 300 Euro, die ziehen wir ab.\nDein Gegenüber: Ja, okay.",
  },
  letter: {
    isLetter: true,
    title: "Reminder about your electricity bill",
    sender: "Stadtwerke Musterstadt",
    gist: "You haven't paid the electricity bill from November. They want 84.20 euros, including a 5 euro fee.",
    urgency: "soon",
    deadline: "2027-01-15",
    deadlineSource: "printed",
    actions: [
      { what: "Tell them if you already paid", by: "2027-01-08" },
      { what: "Transfer 84.20 euros", by: "2027-01-15" },
    ],
    passages: [
      {
        german: "Bitte überweisen Sie den offenen Betrag bis zum 15.01.2027.",
        meaning: "Please transfer the outstanding amount by 15 January 2027.",
      },
    ],
    words: [
      {
        de: "die Mahnung",
        meaning: "payment reminder",
        example: "Ich habe eine Mahnung bekommen.",
      },
      { de: "überweisen", meaning: "to transfer", example: "Ich überweise das Geld heute." },
    ],
    facts: [
      { label: "Amount", value: "84,20 €" },
      { label: "Customer number", value: "4711-0815" },
    ],
  },
  "read letter": {
    text: "Sehr geehrte Damen und Herren,\nbitte überweisen Sie den offenen Betrag bis zum 15.01.2027.\nMit freundlichen Grüßen\nStadtwerke Musterstadt",
  },
  reply: {
    subject: "Ihre Mahnung, Kundennummer 4711-0815",
    body: "Sehr geehrte Damen und Herren,\n\nvielen Dank für Ihr Schreiben. Ich habe den Betrag heute überwiesen.\n\nMit freundlichen Grüßen",
    meaning: "You thank them and say that you transferred the money today.",
    note: "Attach the receipt for your transfer.",
  },
};

/** Right one by one, but not together: nothing follows the verb after weil. */
function judged(messages: Message[]) {
  const list = JSON.parse(messages.at(-1)!.content as string) as { corrected: string }[];
  return {
    sentences: list.map(({ corrected }, id) => {
      const order = corrected.replace("kaputt ist seit drei Tagen", "seit drei Tagen kaputt ist");
      const right = order === corrected;
      return { id, reason: "Word order", right, order: right ? "" : order };
    }),
  };
}

export function fakeStructured(purpose: string, messages: Message[]): unknown {
  const answer = purpose === "review sentences" ? judged(messages) : ANSWERS[purpose];
  if (!answer) throw new Error(`No scripted answer for "${purpose}"`);
  return structuredClone(answer);
}
