import { describe, expect, it } from "vite-plus/test";

import { SCENES } from "@/worker/lib/scenes.ts";
import { sameQuestion } from "@/shared/german/question.ts";
import { farewell, reminder } from "@/worker/lib/talk-prompt.ts";

const partner = (text: string) => ({ role: "partner" as const, text });
const learner = (text: string) => ({ role: "learner" as const, text });

describe("reminding the character", () => {
  it("knows a question it has asked before", () => {
    expect(
      sameQuestion(
        "Sind Sie schon bei uns Patient?",
        "Das klingt unangenehm. Sind Sie denn schon Patient bei uns?",
      ),
    ).toBe(true);
    expect(
      sameQuestion("Haben Sie auch Fieber?", "Haben Sie eine Allergie gegen Medikamente?"),
    ).toBe(false);
    expect(sameQuestion("Hast du schon ein Buch? Ja oder nein?", "Hast du ein Buch?")).toBe(true);
    expect(sameQuestion("Hast du ein Buch dabei?", "Hast du schon ein Kursbuch?")).toBe(true);
    expect(sameQuestion("Haben Sie ein Konto?", "Haben Sie ein Rezept?")).toBe(false);
    expect(sameQuestion("Haben Sie das Wort, wo?", "Wo haben Sie das Wort?")).toBe(true);
    expect(sameQuestion("Essen Sie heute?", "Haben Sie vergessen?")).toBe(false);
    expect(sameQuestion("Ja oder nein?", "Kommst du mit? Ja oder nein?")).toBe(false);
    expect(sameQuestion("Möchten Sie noch etwas?", "Möchten Sie noch ein Brot?")).toBe(false);
    expect(sameQuestion("Gut, dann bis morgen.", "Gut, dann bis morgen.")).toBe(false);
    expect(sameQuestion("Wo wohnst du?", "Mit wem wohnst du?")).toBe(false);
    expect(sameQuestion("Wo wohnst du?", "Wie lange wohnst du hier?")).toBe(false);
    expect(
      sameQuestion("Seit wann ist die Heizung kalt?", "Und seit wann ist die Heizung schon kalt?"),
    ).toBe(true);
    expect(sameQuestion("Seit wann ist die Heizung kalt?", "Warum ist die Heizung kalt?")).toBe(
      false,
    );
    expect(sameQuestion("Mit wem sprechen Sie?", "Über wen sprechen Sie?")).toBe(false);
  });

  it("speaks up only when it matters", () => {
    const asked = [
      partner("Sind Sie gegen etwas allergisch?"),
      learner("Wie oft nehme ich den Saft?"),
      partner("Dreimal am Tag. Sind Sie allergisch?"),
      learner("Was kostet das?"),
    ];
    expect(reminder(asked)).toContain("zweimal");
    expect(reminder(asked)).toContain("nächsten Stichpunkt");
    expect(reminder(asked)).not.toContain("nimm an");
    expect(reminder(asked, { scene: true })).toContain("nimm an");
    expect(reminder(asked.slice(0, 2))).toBeNull();
    expect(reminder([learner("Guten Tag, hier spricht Kim Weber.")])).toContain("Anrede");
    expect(reminder([learner("Ich bin krank.")])).toBeNull();
    expect(reminder([])).toBeNull();
    const first = [partner("Was kann ich für Sie tun?"), learner("Etwas gegen Husten, bitte.")];
    expect(reminder(first)).toBeNull();
    expect(reminder(first, { strangers: true })).toContain("zum ersten Mal");
    const later = [...first, partner("Gern."), learner("Danke."), partner("Bitte.")];
    expect(reminder(later, { strangers: true })).toBeNull();
  });

  it("makes it easier for a beginner who didn't understand, step by step", () => {
    const beginner = { scene: true, beginner: true };
    const asked = partner("Die Hefe steht im Kühlregal. Brauchen Sie frische Hefe?");
    const once = [
      partner("Kann ich helfen?"),
      learner("Wo ist die Hefe?"),
      asked,
      learner("Wie bitte?"),
    ];
    expect(reminder(once, beginner)).toContain("erklär das schwere Wort");
    expect(reminder(once, { scene: true })).toBeNull();
    const twice = [
      ...once,
      partner("Bei der Butter. Brauchen Sie frische Hefe?"),
      learner("Ich verstehe das nicht."),
    ];
    expect(reminder(twice, beginner)).toContain("Ja oder Nein");
    // Not "you've asked that twice, move on"
    expect(reminder(twice, beginner)).not.toContain("schon zweimal gestellt");
    const fine = [...twice, partner("Möchten Sie Hefe?"), learner("Ja, bitte.")];
    expect(reminder(fine, beginner) ?? "").not.toContain("verstanden");
    for (const text of [
      "Was heißt das?",
      "Langsamer, bitte.",
      "Das habe ich nicht verstanden.",
      "Wie bitte",
      "Ich verstehe kein Wort.",
      "Können Sie das wiederholen?",
      "Bitte etwas langsamer.",
      "Das ist mir zu schnell.",
      "Was bedeutet Kühlregal?",
      "Noch einmal, bitte.",
    ])
      expect(reminder([asked, learner(text)], beginner), text).toContain("zwei ganz kurzen Sätzen");
    for (const text of [
      "Ich verstehe Sie gut.",
      "Ich möchte noch einen Kaffee, bitte.",
      "Bitte nicht so viel.",
      "Ein einfacher Kaffee, bitte.",
      "Mit der Bahn ist es einfacher.",
      "Wir verstehen uns nicht.",
      "Ich verstehe nicht, warum du nie fragst.",
      "Du hast mich nicht verstanden.",
      "Was heißt das für uns?",
      "Zwei Brötchen und noch mal bitte ein Croissant.",
    ])
      expect(reminder([asked, learner(text)], beginner), text).toBeNull();
  });

  it("lets nothing come up while a beginner is still lost", () => {
    const talk = [
      partner("Hallo!"),
      learner("Guten Tag."),
      partner("Was möchten Sie?"),
      learner("Einen Kaffee, bitte."),
      partner("Zum Mitnehmen?"),
      learner("Wie bitte?"),
    ];
    const beginner = { scene: true, beginner: true };
    expect(reminder(talk, beginner)).not.toContain("dazwischen");
    const clear = [...talk, partner("Trinken Sie ihn hier?"), learner("Ja, hier.")];
    expect(reminder(clear, beginner)).toContain("dazwischen");
  });

  it("remembers at the counter what was ordered", () => {
    const talk = [
      partner("Guten Tag!"),
      learner("Einen Kaffee und Käsekuchen, bitte."),
      partner("Käsekuchen haben wir heute nicht. Apfelkuchen?"),
      learner("Ja, gern."),
    ];
    const note = reminder(talk, { scene: true, shop: true })!;
    expect(note).toContain("„Einen Kaffee und Käsekuchen, bitte.“");
    // They've only just heard that
    expect(note).not.toContain("Ja, gern.");
    expect(reminder(talk.slice(0, 2), { scene: true, shop: true })).toBeNull();
    expect(reminder(talk, { scene: true })).toBeNull();
  });

  it("recognises introductions with a capitalised name", () => {
    for (const intro of [
      "Ich heiße Kim Müller.",
      "Hier spricht Kim Müller.",
      "Mein Name ist Kim Müller.",
      "Ich bin Kim.",
    ]) {
      expect(reminder([learner(intro)])).toContain("Anrede");
      expect(reminder([learner(intro.replace("Kim", "kim"))])).toBeNull();
    }
  });

  it("counts a greeting and nudges as one exchange once the learner answers", () => {
    const waiting = [partner("Hallo."), partner("Noch da?"), partner("Hören Sie mich?")];
    expect(reminder(waiting, { scene: true, strangers: true })).toBeNull();
    const first = [...waiting, learner("Ja."), learner("Die Heizung ist kalt.")];
    expect(reminder(first, { scene: true, strangers: true })).toContain("zum ersten Mal");
    expect(reminder(first, { scene: true })).toBeNull();
    const next = [
      ...first,
      partner("Seit wann?"),
      learner("Gestern."),
      partner("Hallo?"),
      partner("Und heute?"),
      learner("Auch."),
    ];
    expect(reminder(next, { scene: true })).toContain("dazwischen");
  });

  it("keeps to English until the learner brings them back", () => {
    const english = SCENES.find((s) => s.id === "cafe-antwortet-englisch")!.english!;
    expect(reminder([], { english })).toContain("auf Deutsch");
    expect(reminder([], { english: { ...english, starts: true } })).toContain("auf Englisch");
    const order = [partner("Hallo! Was möchtest du?"), learner("Einen Cappuccino, bitte.")];
    expect(reminder(order, { english })).toContain("Antworte auf Englisch");
    const answered = [...order, partner("Sure, one cappuccino. Anything to eat with that?")];
    const asked = [...answered, learner("Können wir Deutsch sprechen?")];
    expect(reminder(asked, { english })).toContain("nur noch auf Deutsch");
    expect(reminder(asked, { english: { ...english, until: "wenn es passt" } })).toContain(
      "Nur wenn es passt",
    );
    // Also when they ask before it has come to that
    const early = [partner("Hallo!"), learner("Ich möchte Deutsch sprechen, bitte.")];
    expect(reminder(early, { english })).toContain("nur noch auf Deutsch");
    expect(
      reminder([partner("Hi!"), learner("Ich kann nicht viel Deutsch.")], { english }),
    ).toContain("Antworte auf Englisch");
    const says = (line: string, before = answered) =>
      reminder([...before, learner(line)], { english });
    for (const line of [
      "Können wir nicht Deutsch sprechen?",
      "Bitte nicht Englisch, ich möchte Deutsch sprechen!",
      "Kein Problem, lass uns Deutsch sprechen.",
      "Mein Deutsch ist nicht gut, aber ich möchte üben.",
      "Ich lerne gerade Deutsch.",
      "Can we speak German?",
      "Can't we speak German?",
      "I don't want to speak English, German please!",
      "I want to practice German because I don't speak it well yet.",
      "Ich will Deutsch üben und nicht Englisch sprechen.",
      "Bitte auf Deutsch nicht auf Englisch!",
      "Can we please not speak English and use German instead?",
      "Können wir Deutsch statt Englisch sprechen?",
      "Können wir nicht auf Deutsch statt auf Englisch sprechen?",
      "Can't we speak German instead of English?",
      "Can't we switch from English to German?",
      "Please no more English, I want to practise German.",
      "Bitte nicht nur Englisch, ich möchte Deutsch üben.",
      "Please don't switch to English, I want to practise German.",
      "Can we please speak German, because I don't want to practice English anymore?",
      "Please answer in German even if I speak English.",
      "Ich möchte bitte Englisch nicht sprechen, sondern Deutsch.",
    ])
      expect(says(line), line).toContain("nur noch auf Deutsch");
    for (const line of [
      "Ich spreche kein Deutsch, sorry.",
      "My German isn't very good.",
      "Ich möchte bitte nicht auf Deutsch sprechen.",
      "I don't want to speak German.",
      "Sorry, please not in German.",
      "Ich spreche nicht gern Deutsch, lieber Englisch.",
      "I'm not good at German, please speak English.",
      "Can't we speak English instead of German?",
      "Can we not speak German?",
      "Ich möchte nicht auf Deutsch, können wir nicht Englisch sprechen?",
    ])
      expect(says(line), line).toContain("Antworte auf Englisch");
    // Said before they've changed to English, it's no request yet, and later it doesn't become one
    const told = [partner("Hallo!"), learner("Einen Tee. Ich lerne gerade Deutsch.")];
    expect(reminder(told, { english })).toContain("Antworte auf Englisch");
    const then = [...told, partner("Sure, one tea. Anything to eat?")];
    expect(says("Nein, danke.", then)).toContain("Antworte auf Englisch");
    const back = [...asked, partner("Klar, dann Deutsch. Möchtest du etwas essen?")];
    expect(reminder([...back, learner("Ein Croissant.")], { english })).toContain("Bleib dabei");
    expect(says("Ein Croissant.", [...back, learner("Ja."), partner("Okay, super!")])).toContain(
      "Bleib dabei",
    );
    // Whoever simply carries on in German gets there too
    const stubborn = Array.from({ length: 3 }, () => [
      learner("Ich nehme ein Croissant."),
      partner("Sorry, the croissants are gone."),
    ]).flat();
    const once = [...answered, ...stubborn];
    expect(reminder([...once, learner("Dann Kuchen.")], { english })).toContain("Gib nach");
    expect(reminder([...once, learner("Then I take the cake.")], { english })).not.toContain(
      "Gib nach",
    );
  });

  it("gets a scene to its snag, and later to an end", () => {
    const after = (answers: number) =>
      Array.from({ length: answers }, (_, i) => [partner(`Satz ${i}.`), learner("Gut.")]).flat();
    expect(reminder(after(2), { scene: true })).toBeNull();
    expect(reminder(after(3), { scene: true })).toContain("dazwischen");
    expect(reminder(after(5), { scene: true })).toBeNull();
    expect(reminder(after(8), { scene: true })).toContain("Ergebnis");
    // An exam has its own order
    expect(reminder(after(8))).toBeNull();
  });
});

describe("the answer to a goodbye", () => {
  const call = { register: "Sie", mode: "outgoing-call" } as const;

  it("holds nobody back", () => {
    expect(farewell("Einen Moment, Ihre Karte. Sind Sie allergisch?", call)).toBe(
      "Auf Wiederhören!",
    );
    expect(farewell("Der Termin steht. Haben Sie noch Fragen?", call)).toBe(
      "Der Termin steht. Auf Wiederhören!",
    );
    expect(farewell("Na gut.", { register: "du", mode: "in-person" })).toBe("Na gut. Tschüss!");
  });

  it("leaves a good one as it is", () => {
    const good = "Die Kopien kommen am Montag. Auf Wiederhören.";
    expect(farewell(good, call)).toBe(good);
  });

  it("keeps an answer after a pause or before a tag question", () => {
    expect(farewell("Einen Moment, die Kopien kosten zwei Euro. Auf Wiedersehen!", call)).toBe(
      "Die Kopien kosten zwei Euro. Auf Wiedersehen!",
    );
    expect(farewell("Ja, am Freitag, okay? Tschüss!", call)).toBe("Ja, am Freitag. Tschüss!");
    expect(farewell("Warten Sie bitte kurz. Bleiben Sie dran! Der Termin steht, ja?", call)).toBe(
      "Der Termin steht. Auf Wiederhören!",
    );
    expect(farewell("Bleiben Sie gesund. Tschüss!", call)).toBe("Bleiben Sie gesund. Tschüss!");
    expect(farewell("Bleiben Sie bitte! Am Montag, passt das?", call)).toBe(
      "Am Montag. Auf Wiederhören!",
    );
  });
});
