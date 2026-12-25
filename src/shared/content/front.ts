/** The front page's words that are used in more than one place: on the page, and in what search engines read. */

export const FRONT_PAGE = {
  headline: "Say it wrong here. Get it right out there.",
  what: "Practise speaking German, A1 to B2,",
  how: "with an AI that plays the landlord, doctor or examiner. Then see what to fix in your own sentences.",
  question: "What do you have to say in German this week?",
  free: "Try one for free, no account. Speak or type.",
} as const;

/**
 * One mistake, from the first call to the next, as the front page tells it. The
 * review really finds this one again (test/client/front.test.ts).
 */
export const MISTAKE = {
  asks: "Der Techniker kann am Donnerstag zwischen sieben und zwölf.",
  said: ["Der Termin passt mir nicht, weil ich ", "arbeite", " bis fünf."],
  right: "Der Termin passt mir nicht, weil ich bis fünf arbeite.",
  fix: { wrong: "weil ich arbeite bis fünf", right: "weil ich bis fünf arbeite" },
  callsBack:
    "Neumann, Hausverwaltung. Sie arbeiten ja bis fünf, das weiß ich noch. Aber der Techniker kann jetzt nur am Freitag um zehn.",
  answers: [
    "Das geht leider nicht, ",
    "weil ich bis fünf arbeite",
    ". Kann der Hausmeister die Tür aufmachen?",
  ],
} as const;

/** All of them (src/worker/content/scenes.json). README.md and PRODUCT.md say it too. */
export const SCENE_COUNT = 114;

/** Scenes that go on with a second call (src/worker/content/sequels.ts). */
export const GO_ON = 21;

/** Conversations people dread. Tapping one starts its rehearsal. */
export const SITUATIONS = [
  "I have to tell my boss that I'm pregnant.",
  "I moved out six months ago and still don't have my deposit back.",
  "Parents' evening. My son doesn't talk in class.",
  "The Ausländerbehörde wants to see me and I don't know why.",
];

export const FAQ: { q: string; a: string }[] = [
  {
    q: "Am I talking to a real person?",
    a: "No. The people are played by an AI. On a live call they have a natural German voice, hear you while you talk and let you interrupt. That's the point: nobody is waiting, nobody judges, and you can say the same wrong sentence ten times.",
  },
  {
    q: "Why not just talk to ChatGPT?",
    a: "You can, and for a chat it's good. But you have to think of the situation, ask for corrections and keep track of them yourself. Here somebody picks up, and something always goes wrong, as it does in real life. Nobody interrupts you to correct you. Afterwards you see the three most important things to fix first, and they come back as cards and in drills.",
  },
  {
    q: "How do I know the corrections are right?",
    a: "Each one quotes what you said, and a second check removes corrections when your German was right. It can still be wrong, or mishear you. Then tap “I didn't say that”, and it's gone. We test it with conversations that have mistakes in them on purpose.",
  },
  {
    q: "What happens to my voice?",
    a: "It's turned into text while you talk. We don't keep any recordings, and no photos of your letters either. The text of your conversations stays in your account until you delete it.",
  },
  {
    q: "I freeze when I have to speak. Is this for me?",
    a: "Yes. Set people to patient and they use short sentences and wait. There's a button for ideas when nothing comes to mind, and one to hear it again, slower. You can also type.",
  },
  {
    q: "Do you score my pronunciation?",
    a: "No. We can't do that honestly yet, so we don't pretend to. What you say is turned into words, and it's the words and sentences that get corrected.",
  },
  {
    q: "Does it work on my phone?",
    a: "Yes, in the browser. There's nothing to install. It asks for your microphone when you start talking, not before. If you came here from another app and the microphone doesn't work, open this page in Safari or Chrome. On a train or in an office you can type instead.",
  },
  {
    q: "How good are the exam scores?",
    a: "They're estimates. An AI grades your task with the exam's criteria, and you see a range, never a single number. We haven't compared them with real results yet. OpenSprech has no connection to the Goethe-Institut, telc or BAMF.",
  },
  {
    q: "Which level do I need?",
    a: "From A1, your first weeks, up to B2. The level check takes two minutes and needs no account.",
  },
  {
    q: "What's free?",
    a: "Without an account you can try one conversation, one letter, one exam task and all the drills. With a free account you get seven conversations every week, 30 minutes a month as live calls (after that you take turns with your device's voice), two letters and five exam tasks a month, and every drill and card without a limit.",
  },
];

/** Only a question once there's something to buy. */
export const CANCEL = {
  q: "Can I cancel?",
  a: "Any time, in two clicks. You keep Plus until the end of the time you paid for, and everything you've collected stays yours on the free plan. You can also export all of it.",
};
