import { describe, expect, it } from "vite-plus/test";

import { farewell, reminder, sameQuestion } from "@/worker/lib/talk-prompt.ts";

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
