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
  });

  it("speaks up only when it matters", () => {
    const asked = [
      partner("Sind Sie gegen etwas allergisch?"),
      learner("Wie oft nehme ich den Saft?"),
      partner("Dreimal am Tag. Sind Sie allergisch?"),
      learner("Was kostet das?"),
    ];
    expect(reminder(asked)).toContain("zweimal");
    expect(reminder(asked.slice(0, 2))).toBeNull();
    expect(reminder([learner("Guten Tag, hier spricht Kim Weber.")])).toContain("Anrede");
    expect(reminder([learner("Ich bin krank.")])).toBeNull();
    expect(reminder([])).toBeNull();
    const first = [partner("Was kann ich für Sie tun?"), learner("Etwas gegen Husten, bitte.")];
    expect(reminder(first)).toBeNull();
    expect(reminder(first, true)).toContain("zum ersten Mal");
    expect(reminder([...first, partner("Gern."), learner("Danke.")], true)).toBeNull();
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
});
