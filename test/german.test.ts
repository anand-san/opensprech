import { describe, expect, it } from "vitest";

import { TOPIC_IDS, TOPICS } from "@/shared/content/topics.ts";
import { fill, GAP, gapCount, grade, pieces, solution } from "@/shared/exercise.ts";
import { PERSONS, present, type Verb } from "@/shared/german/conjugate.ts";
import {
  adjective,
  definite,
  einWord,
  genitives,
  indefinite,
  type Noun,
  nounForm,
  theNoun,
} from "@/shared/german/decline.ts";
import { morph } from "@/shared/german/morph.ts";
import { genderClue, NOUNS } from "@/shared/german/nouns.ts";
import { check, genderOf, matchSpoken } from "@/shared/german/text.ts";
import { VERBS } from "@/shared/german/verbs.ts";
import { seeded } from "@/shared/random.ts";
import { GENERATORS } from "@/shared/training/generate.ts";
import { topicSession } from "@/shared/training/session.ts";

const noun = (de: string): Noun => {
  const found = NOUNS.find((n) => n.de === de);
  if (!found) throw new Error(`${de} is not in the lexicon`);
  return found;
};
const verb = (inf: string): Verb => {
  const found = VERBS.find((v) => v.inf === inf);
  if (!found) throw new Error(`${inf} is not in the list`);
  return found;
};

describe("declension", () => {
  it("declines articles", () => {
    expect(["nom", "akk", "dat", "gen"].map((k) => definite(k as "nom", "m"))).toEqual([
      "der",
      "den",
      "dem",
      "des",
    ]);
    expect(["nom", "akk", "dat", "gen"].map((k) => definite(k as "nom", "f"))).toEqual([
      "die",
      "die",
      "der",
      "der",
    ]);
    expect(indefinite("akk", "m")).toBe("einen");
    expect(indefinite("dat", "f")).toBe("einer");
    expect(einWord("kein", "dat", "p")).toBe("keinen");
    expect(einWord("euer", "akk", "m")).toBe("euren");
    expect(einWord("euer", "nom", "m")).toBe("euer");
    expect(einWord("unser", "dat", "n")).toBe("unserem");
  });

  it("declines nouns", () => {
    expect(theNoun(noun("Kind"), "dat", true)).toBe("den Kindern");
    expect(theNoun(noun("Auto"), "dat", true)).toBe("den Autos");
    expect(theNoun(noun("Frau"), "dat", true)).toBe("den Frauen");
    expect(theNoun(noun("Kollege"), "akk")).toBe("den Kollegen");
    expect(theNoun(noun("Student"), "dat")).toBe("dem Studenten");
    expect(theNoun(noun("Nachbar"), "gen")).toBe("des Nachbarn");
    expect(theNoun(noun("Frau"), "gen")).toBe("der Frau");
    expect(nounForm({ de: "Name", g: "m", pl: "Namen", en: "name", weak: "n" }, "gen")).toBe(
      "Namens",
    );
    expect(genitives(noun("Bus"))).toEqual(["Busses"]);
    expect(genitives(noun("Ergebnis"))).toEqual(["Ergebnisses"]);
    expect(genitives(noun("Mann"))).toContain("Mannes");
    expect(genitives(noun("Schlüssel"))).toEqual(["Schlüssels"]);
    expect(genitives(noun("T-Shirt"))).toEqual(["T-Shirts"]);
    expect(genitives(noun("Reis"))).toEqual(["Reises"]);
  });

  it("declines adjectives", () => {
    expect(adjective("alt", "definite", "nom", "m")).toBe("alte");
    expect(adjective("alt", "ein", "nom", "m")).toBe("alter");
    expect(adjective("neu", "ein", "akk", "n")).toBe("neues");
    expect(adjective("kalt", "none", "akk", "n")).toBe("kaltes");
    expect(adjective("gut", "none", "dat", "m")).toBe("gutem");
    expect(adjective("teuer", "ein", "akk", "f")).toBe("teure");
    expect(adjective("dunkel", "definite", "dat", "f")).toBe("dunklen");
    expect(adjective("hoch", "ein", "nom", "m")).toBe("hoher");
    expect(adjective("sauber", "definite", "nom", "n")).toBe("saubere");
  });
});

describe("conjugation", () => {
  it.each([
    ["arbeiten", "arbeite arbeitest arbeitet arbeiten arbeitet arbeiten"],
    ["fahren", "fahre fährst fährt fahren fahrt fahren"],
    ["lesen", "lese liest liest lesen lest lesen"],
    ["nehmen", "nehme nimmst nimmt nehmen nehmt nehmen"],
    ["reisen", "reise reist reist reisen reist reisen"],
    ["öffnen", "öffne öffnest öffnet öffnen öffnet öffnen"],
    ["finden", "finde findest findet finden findet finden"],
    ["essen", "esse isst isst essen esst essen"],
    ["lernen", "lerne lernst lernt lernen lernt lernen"],
    ["wohnen", "wohne wohnst wohnt wohnen wohnt wohnen"],
  ])("conjugates %s", (inf, forms) => {
    expect(PERSONS.map((p) => present(verb(inf), p).form).join(" ")).toBe(forms);
  });

  it("splits separable verbs", () => {
    expect(present(verb("einschlafen"), "er")).toEqual({ form: "schläft", prefix: "ein" });
    expect(present(verb("vorbereiten"), "du")).toEqual({ form: "bereitest", prefix: "vor" });
  });

  it("covers the awkward stems", () => {
    const make = (inf: string, stem2?: string): Verb => ({
      inf,
      en: "",
      pp: "",
      aux: "haben",
      ...(stem2 && { stem2 }),
    });
    expect(present(make("sammeln"), "ich").form).toBe("sammle");
    expect(present(make("sammeln"), "du").form).toBe("sammelst");
    expect(present(make("rechnen"), "er").form).toBe("rechnet");
    expect(present(make("halten", "hält"), "er").form).toBe("hält");
    expect(present(make("halten", "hält"), "du").form).toBe("hältst");
    expect(present(make("laden", "läd"), "er").form).toBe("lädt");
    expect(present(make("sein"), "ihr").form).toBe("seid");
  });
});

describe("answer checking", () => {
  it("forgives what can't be heard, and nothing else", () => {
    expect(check("ich hätte gern einen kaffee", ["Ich hätte gern einen Kaffee."])).toEqual({
      correct: true,
      note: "capital",
    });
    expect(check("Ich haette gern einen Kaffee", ["Ich hätte gern einen Kaffee."])).toEqual({
      correct: true,
      note: "umlaut",
    });
    expect(check("Ich hätte gern einen Kaffee!", ["Ich hätte gern einen Kaffee."])).toEqual({
      correct: true,
    });
    expect(check("Ich hätte gern ein Kaffee", ["Ich hätte gern einen Kaffee."]).correct).toBe(
      false,
    );
    expect(check("", ["x"])).toEqual({ correct: false, close: false });
  });

  it("does not take a missing umlaut for a spelled-out one", () => {
    expect(check("Ich konnte kommen", ["Ich könnte kommen"])).toEqual({
      correct: false,
      close: true,
    });
  });

  it("reads genders from entries", () => {
    expect([
      genderOf("der Termin"),
      genderOf("die Frist"),
      genderOf("das Amt"),
      genderOf("die ganze Zeit"),
    ]).toEqual(["m", "f", "n", null]);
  });

  it("marks the words that were heard", () => {
    const result = matchSpoken("Ich bin nach Hause gegangen.", "ich habe nach hause gegangen");
    expect(result.filter((w) => !w.ok).map((w) => w.word)).toEqual(["bin"]);
  });
});

describe("correction morph", () => {
  const states = (list: { text: string; state: string }[]) =>
    list.filter((t) => t.state !== "same").map((t) => `${t.text}:${t.state}`);

  it("moves the verb to the end", () => {
    const { from, to } = morph("weil meine Heizung ist kaputt", "weil meine Heizung kaputt ist");
    expect(states(from)).toHaveLength(1);
    expect(from.map((t) => t.id).sort()).toEqual(to.map((t) => t.id).sort());
  });

  it("swaps a word for its right form", () => {
    const { from, to } = morph("Ich helfe der Mann", "Ich helfe dem Mann");
    expect(states(from)).toEqual(["der:changed"]);
    expect(states(to)).toEqual(["dem:changed"]);
  });

  it("adds, removes and swaps in one sentence", () => {
    const { from, to } = morph("Ich habe gegangen nach Hause", "Ich bin nach Hause gegangen");
    expect(from.find((t) => t.text === "habe")?.state).toBe("changed");
    expect(to.find((t) => t.text === "bin")?.state).toBe("changed");
    expect(from.find((t) => t.text === "gegangen")?.id).toBe(
      to.find((t) => t.text === "gegangen")?.id,
    );
    expect(
      morph("Ich fühle gut", "Ich fühle mich gut").to.find((t) => t.text === "mich")?.state,
    ).toBe("added");
    expect(
      morph("Ich muss zu arbeiten", "Ich muss arbeiten").from.find((t) => t.text === "zu")?.state,
    ).toBe("removed");
  });

  it("keeps ids unique on both sides", () => {
    for (const [a, b] of [
      ["die die Frau", "die Frau die"],
      ["ich ich", "ich"],
      ["", "Hallo"],
    ] as const) {
      const { from, to } = morph(a, b);
      expect(new Set(from.map((t) => t.id)).size).toBe(from.length);
      expect(new Set(to.map((t) => t.id)).size).toBe(to.length);
    }
  });
});

describe("content", () => {
  it("has every topic once, with enough to practise", () => {
    expect(TOPICS.map((t) => t.id).sort()).toEqual([...TOPIC_IDS].sort());
    for (const topic of TOPICS) {
      expect(topicSession(topic.id, seeded(1)).length, topic.id).toBeGreaterThanOrEqual(8);
      for (const exercise of topic.exercises) expect(exercise.topic).toBe(topic.id);
    }
  });

  it("has well-formed exercises whose own answer is right", () => {
    for (const { id, exercises } of TOPICS) {
      for (const exercise of exercises) {
        const label = `${id}: ${solution(exercise)}`;
        if (exercise.type === "choice") {
          expect(gapCount(exercise.sentence), label).toBe(1);
          expect(new Set(exercise.options).size, label).toBe(exercise.options.length);
          expect(grade(exercise, exercise.answer).correct, label).toBe(true);
        } else if (exercise.type === "gap") {
          expect(gapCount(exercise.sentence), label).toBe(exercise.answers.length);
          expect(
            grade(
              exercise,
              exercise.answers.map((a) => a[0]!),
            ),
            label,
          ).toEqual({ correct: true });
        } else if (exercise.type === "order") {
          expect(grade(exercise, pieces(exercise.answer).join(" ")).correct, label).toBe(true);
          for (const other of exercise.also ?? []) {
            const sorted = (s: string) =>
              pieces(s)
                .map((w) => w.toLowerCase().replace(",", ""))
                .sort();
            expect(sorted(other), label).toEqual(sorted(exercise.answer));
          }
        } else if (exercise.type === "fix") {
          expect(grade(exercise, exercise.wrong).correct, label).toBe(false);
        }
        expect(solution(exercise), label).not.toContain(GAP);
      }
    }
  });

  it("only claims gender clues that hold in the lexicon", () => {
    expect(genderClue(noun("Heizung"))).toContain("die");
    expect(new Set(NOUNS.map((n) => n.de)).size).toBe(NOUNS.length);
  });
});

describe("generators", () => {
  it.each(Object.keys(GENERATORS))("%s makes exercises that grade as right", (id) => {
    const random = seeded(id);
    for (let i = 0; i < 400; i++) {
      const exercise = GENERATORS[id as keyof typeof GENERATORS]!(random);
      const label = solution(exercise);
      expect(exercise.topic).toBe(id);
      expect(label).not.toMatch(/\{n\}|undefined|null/);
      if (exercise.type === "choice") {
        expect(
          exercise.options.filter((o) => o === exercise.answer),
          label,
        ).toHaveLength(1);
        expect(new Set(exercise.options).size, label).toBe(exercise.options.length);
      }
      if (exercise.type === "gap") {
        expect(gapCount(exercise.sentence)).toBe(exercise.answers.length);
        expect(
          grade(
            exercise,
            exercise.answers.map((a) => a[0]!),
          ).correct,
          label,
        ).toBe(true);
      }
    }
  });

  it("is repeatable", () => {
    expect(topicSession("dativ", seeded("a"))).toEqual(topicSession("dativ", seeded("a")));
    expect(fill("Ich ___ da.", ["bin"])).toBe("Ich bin da.");
  });
});
