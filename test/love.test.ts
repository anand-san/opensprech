import { describe, expect, it } from "vite-plus/test";

import type { Talk } from "@/shared/api.ts";
import { phrasesFor } from "@/shared/content/phrases.ts";
import { saysGoodbye } from "@/shared/german/goodbye.ts";
import { seeded } from "@/shared/random.ts";
import { feminineRole, makePartner, personFor, sceneWith } from "@/worker/lib/people.ts";
import { briefingOf, SCENES } from "@/worker/lib/scenes.ts";
import { farewell, talkPrompt } from "@/worker/lib/talk-prompt.ts";
import { chooseScene } from "@/worker/routes/learner.ts";

import { api, post, signedInUser } from "./helpers.ts";

const LOVE = SCENES.filter((scene) => scene.category === "Liebe & Beziehung");
const AT_HOME = LOVE.filter((scene) => scene.bond === "partner");
const by = (id: string) => SCENES.find((scene) => scene.id === id)!;

describe("scenes about love", () => {
  it("are there at every level", () => {
    for (const level of ["A1", "A2", "B1", "B2"])
      expect(LOVE.filter((scene) => scene.level === level).length, level).toBeGreaterThan(1);
  });

  it("have the same person at home every time, and the one who was chosen", () => {
    const at = (id: string, partner?: "male" | "female", user = "ada") =>
      personFor(by(id), user, partner, seeded(id));
    const people = AT_HOME.map((scene) => at(scene.id, "female"));
    for (const person of people) {
      expect(person).toMatchObject({ gender: "female", role: "Partnerin" });
      expect([person.name, person.age, person.seed]).toEqual([
        people[0]!.name,
        people[0]!.age,
        people[0]!.seed,
      ]);
    }
    expect(new Set(people.map((person) => person.mood)).size).toBeGreaterThan(3);
    expect(at("paar-abwasch", "male").gender).toBe("male");
    // Not chosen: somebody, but always the same
    expect(at("paar-abwasch").seed).toBe(at("paar-samstag").seed);
    expect(at("paar-abwasch", "female", "bo").seed).not.toBe(people[0]!.seed);
    // A date is somebody new, and strangers aren't chosen at all
    expect(at("date-erstes-treffen", "male").gender).toBe("male");
    expect(at("date-erstes-treffen", "female")).toMatchObject({ gender: "female", role: "Date" });
    expect(at("date-erstes-treffen", "female").seed).not.toBe(people[0]!.seed);
    expect(at("paar-bei-den-eltern", "male").role).toBe("Schwiegermutter in spe");
    const doctors = Array.from({ length: 30 }, (_, i) =>
      personFor(by("baeckerei-morgens"), "ada", "female", seeded(i)),
    );
    expect(new Set(doctors.map((person) => person.gender)).size).toBe(2);
    expect(feminineRole("Partner")).toBe("Partnerin");
  });

  it("speak about him or her, never both", () => {
    for (const scene of LOVE)
      for (const partner of ["male", "female"] as const) {
        const person = personFor(scene, "ada", partner, seeded(1));
        const told = sceneWith(scene, person, makePartner(scene, "ada", partner, seeded(2)));
        const prompt = talkPrompt(told, person, "patient", scene.level);
        expect(prompt, scene.id).not.toMatch(/[{}|]|\[/);
        expect(prompt.includes("Sexuelles kommt nicht vor"), scene.id).toBe(Boolean(scene.bond));
      }
  });

  it("end the way people part at home, and the call notices", () => {
    for (const scene of SCENES.filter((one) => one.bye)) {
      expect(saysGoodbye(`Alles klar, Schatz. ${scene.bye}!`), scene.id).toBe(true);
      expect(farewell("Ich gehe schnell einkaufen.", scene)).toBe(
        `Ich gehe schnell einkaufen. ${scene.bye}!`,
      );
    }
    expect(AT_HOME.every((scene) => scene.bye)).toBe(true);
    expect(saysGoodbye("Bis gleich, mein Schatz!")).toBe(true);
    expect(saysGoodbye("Bis morgen, denke ich.")).toBe(false);
    for (const text of ["Bis gleich ist noch Zeit.", "Ich mache das nachher.", "Bis wann?"])
      expect(saysGoodbye(text), text).toBe(false);
  });

  it("give phrases for home to take along, not for an office", () => {
    for (const scene of LOVE) {
      const text = phrasesFor(briefingOf(scene))
        .map((phrase) => phrase.de)
        .join(" ");
      expect(text, scene.id).not.toMatch(/schriftlich|Hilfe|melde mich|nachsehen/);
      expect(text, scene.id).not.toMatch(
        scene.register === "du" ? /\b(Sie|Ihnen)\b/ : /\b(du|dir|dich|kannst|hast)\b/i,
      );
    }
    expect(phrasesFor(briefingOf(by("paar-bei-den-eltern"))).at(-1)!.de).toContain("Einladung");
  });

  it("come first for whoever learns German for their partner", () => {
    const day = (played: string[], level: string) =>
      chooseScene(new Map(played.map((id) => [id, 1])), level, "2027-02-01", "ada", "love");
    expect(day([], "A1").category).toBe("Liebe & Beziehung");
    expect(day(["a", "b", "c"], "A2").id).toBe("paar-ab-heute-deutsch");
  });

  it("start with the partner they chose", async () => {
    const { headers } = await signedInUser();
    const start = async (sceneId: string, partner?: string) => {
      const response = await api(
        "/api/talks",
        post({ kind: "scene", sceneId, pace: "patient", partner }, headers),
      );
      return { status: response.status, talk: (await response.json()) as Talk };
    };
    const one = await start("paar-abwasch", "male");
    const two = await start("paar-nach-dem-streit", "male");
    expect(one.status).toBe(201);
    expect(one.talk.person).toMatchObject({ gender: "male", role: "Partner" });
    expect(two.talk.person.name).toBe(one.talk.person.name);
    expect(JSON.stringify(two.talk.briefing)).not.toMatch(/\{(Er|Seine)\|/);
    expect((await start("paar-abwasch", "both")).status).toBe(400);
  });
});
