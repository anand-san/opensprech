import { describe, expect, it } from "vite-plus/test";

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

  it("prefers everyday genitives and accepts both endings where possible", () => {
    expect(genitives(noun("Chef"))).toEqual(["Chefs"]);
    expect(genitives(noun("Schal"))).toEqual(["Schals"]);
    expect(genitives(noun("Schreibtisch"))).toEqual(["Schreibtisches", "Schreibtischs"]);
    for (const word of [
      "Park",
      "Bahnhof",
      "Supermarkt",
      "Schwimmbad",
      "Antrag",
      "Rezept",
      "Vertrag",
      "Paket",
      "Kühlschrank",
      "Regenschirm",
      "Fahrrad",
      "Geschenk",
      "Rucksack",
      "Vorschlag",
      "Eindruck",
      "Unterschied",
      "Gespräch",
      "Urlaub",
      "Monat",
    ]) {
      expect(genitives(noun(word))).toEqual([word + "s", word + "es"]);
    }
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

  it.each([
    [
      "Der Schlüssel liegt auf dem Tisch.",
      "Auf dem Tisch liegt der Schlüssel.",
      "Auf den Tisch liegt der Schlüssel.",
    ],
    [
      "Der Schlüssel liegt auf dem Tisch.",
      "Auf dem Tisch ist der Schlüssel.",
      "Auf dem Tisch der Schlüssel ist.",
    ],
    [
      "Ich habe in Indien studiert.",
      "In Indien habe ich studiert.",
      "In Indien ich habe studiert.",
    ],
    ["Die Wohnung gefällt mir.", "Mir gefällt die Wohnung.", "Mich gefällt die Wohnung."],
    [
      "Ich bin müde, weil ich schlecht geschlafen habe.",
      "Weil ich schlecht geschlafen habe, bin ich müde.",
      "Weil ich habe schlecht geschlafen, bin ich müde.",
    ],
    ["Ich warte auf eine Antwort.", "Auf eine Antwort warte ich.", "Ich warte für eine Antwort."],
    [
      "Ich hatte gestern keine Zeit.",
      "Gestern habe ich keine Zeit gehabt.",
      "Gestern habe ich nicht Zeit gehabt.",
    ],
    ["Weißt du, wo er wohnt?", "Weißt du, wo er lebt?", "Weißt du, wo wohnt er?"],
  ])("accepts %s and %s without relaxing the grammar", (first, other, wrong) => {
    const exercise = TOPICS.flatMap((t) => t.exercises).find(
      (e) => (e.type === "translate" || e.type === "fix") && solution(e) === first,
    )!;
    expect(grade(exercise, other).correct).toBe(true);
    expect(grade(exercise, wrong).correct).toBe(false);
  });

  it("only claims gender clues that hold in the lexicon", () => {
    expect(genderClue(noun("Heizung"))).toContain("die");
    expect(new Set(NOUNS.map((n) => n.de)).size).toBe(NOUNS.length);
  });
});

describe("generators", () => {
  it.each(TOPIC_IDS)("%s gives complete items with one valid choice", (id) => {
    const random = seeded(id);
    const generate = GENERATORS[id];
    const written = TOPICS.find((topic) => topic.id === id)!.exercises;
    const generated = generate ? Array.from({ length: 400 }, () => generate(random)) : [];
    for (const exercise of [...written, ...generated]) {
      const label = solution(exercise);
      expect(exercise.topic).toBe(id);
      expect(label.trim()).not.toBe("");
      expect(label).not.toMatch(/___|\{n\}|undefined|null/);
      for (const text of Object.values(exercise).flat(2)) {
        if (typeof text === "string") expect(text.trim(), label).not.toBe("");
      }
      if (exercise.type === "choice") {
        expect(exercise.options.length, label).toBeGreaterThan(1);
        expect(new Set(exercise.options).size, label).toBe(exercise.options.length);
        expect(exercise.options, label).toContain(exercise.answer);
        for (const option of exercise.options) {
          expect(check(option, [exercise.answer]).correct, label).toBe(option === exercise.answer);
          expect(grade(exercise, option).correct, label).toBe(option === exercise.answer);
        }
      }
      if (exercise.type === "gap") {
        expect(gapCount(exercise.sentence), label).toBe(exercise.answers.length);
        const first = exercise.answers.map((a) => a[0]!);
        for (const [i, accepted] of exercise.answers.entries()) {
          expect(accepted.length, label).toBeGreaterThan(0);
          for (const answer of accepted) {
            expect(grade(exercise, first.with(i, answer)).correct, label).toBe(true);
          }
        }
      }
    }
  });

  it("accepts alternative plurals and avoids drinks sold by the glass", () => {
    const pool = NOUNS.filter((n) => n.pl && n.theme !== "abstract" && n.theme !== "drink");
    for (const [i, n] of pool.entries()) {
      const item = GENERATORS.plural!(() => (i + 0.5) / pool.length);
      expect(grade(item, n.pl!).correct, n.de).toBe(true);
      if (n.de === "Pizza") expect(grade(item, "Pizzas").correct).toBe(true);
    }
  });

  it("never offers a possible plural as a wrong article", () => {
    const random = seeded("plural articles");
    for (const topic of ["akkusativ", "dativ"] as const) {
      const kase = topic === "akkusativ" ? "akk" : "dat";
      const plurals = new Set(NOUNS.filter((n) => n.pl).map((n) => nounForm(n, kase, true)));
      for (let i = 0; i < 500; i++) {
        const item = GENERATORS[topic]!(random);
        if (item.type !== "choice") throw new Error(topic);
        const word = item.sentence.match(/___ ([\wäöüÄÖÜß-]+)/)?.[1];
        if (word && plurals.has(word)) {
          expect(item.options, item.sentence).not.toContain(definite(kase, "p"));
        }
      }
    }
  });

  it("uses both cases with in and an and conjugates for Sie and man", () => {
    const random = seeded("forms");
    const sample = (id: keyof typeof GENERATORS) =>
      Array.from({ length: 500 }, () => solution(GENERATORS[id]!(random))).join("\n");
    const places = sample("two-way");
    for (const form of ["in die Tasche", "in der Tasche", "an die Wand", "an der Wand"]) {
      expect(places).toContain(form);
    }
    const seen = new Set<string>();
    for (let i = 0; i < 500; i++) {
      const item = GENERATORS.present!(random);
      if (item.type !== "gap") throw new Error("Expected a verb gap");
      const subject = item.sentence.split(" ___")[0]!;
      if (subject !== "Man" && !subject.endsWith(" Sie")) continue;
      seen.add(subject);
      const person = subject === "Man" ? "er" : "sie";
      expect(item.answers).toEqual([[present(verb(item.hint!), person).form]]);
    }
    expect(seen.size).toBe(2);
  });

  it("keeps nouns and time words in their everyday contexts", () => {
    const random = seeded("contexts");
    for (const id of [
      "akkusativ",
      "dativ",
      "possessive",
      "adjectives",
      "perfekt",
      "separable",
    ] as const) {
      for (let i = 0; i < 400; i++) {
        const text = solution(GENERATORS[id]!(random));
        if (id === "akkusativ" || id === "dativ")
          expect(text).not.toMatch(/\b(Stadt|Bruder|Schwester|Vater|Mutter)\b/);
        expect(text).not.toMatch(/\bSchuh\b|ins Kino mit/);
        if (text.startsWith("Ohne "))
          expect(text).toMatch(/(Schlüssel|Handy|Brille|Regenschirm|Tasche|Jacke|Mantel) gehe/);
        if (/^Ich (fahre mit|danke) /.test(text)) expect(text).toMatch(/ (dem|der) /);
        if (text.includes("Zimmer mit")) expect(text).toContain("Zimmer mit eine");
        if (id === "possessive" && text.includes(" mit ")) expect(text).toContain("zufrieden");
        if (/ (gewohnt|studiert)\./.test(text)) expect(text).toContain("früher");
      }
    }
  });

  it("is repeatable", () => {
    expect(topicSession("dativ", seeded("a"))).toEqual(topicSession("dativ", seeded("a")));
    expect(fill("Ich ___ da.", ["bin"])).toBe("Ich bin da.");
  });
});
