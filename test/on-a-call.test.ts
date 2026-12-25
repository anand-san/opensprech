import { expect, it } from "vite-plus/test";

import type { Scene } from "@/worker/lib/scenes.ts";
import { SCENES } from "@/worker/lib/scenes.ts";
import { makePerson } from "@/worker/lib/people.ts";
import { asidesFor, livePrompt, talkPrompt } from "@/worker/lib/talk-prompt.ts";
import { seeded } from "@/shared/random.ts";

it("has the character repeat a number on a call, but not in an exam", () => {
  const scene = SCENES.find((s) => s.id === "hausverwaltung-heizung-kalt")!;
  expect(livePrompt("", scene, [])).toContain("Hausnummer zwölf, gut.");
  const exam = { ...scene, exam: {} } as Scene;
  expect(livePrompt("", exam, [])).not.toContain("Hausnummer zwölf");
});

it("tells whoever sells something what there is, so it stays the same", () => {
  const cafe = SCENES.find((s) => s.id === "cafe-kaffee-bestellen")!;
  const person = makePerson(cafe, seeded(1));
  expect(talkPrompt(cafe, person, "patient", "A1")).toContain(
    "Apfelkuchen, Schokoladenkuchen und Croissants",
  );
  const { stock: _, ...without } = cafe;
  expect(talkPrompt(without, person, "patient", "A1")).not.toContain("Das alles gibt es heute");
});

it("brings a scene to a result, but never hurries an exam", () => {
  const scene = SCENES.find((s) => s.id === "hausverwaltung-heizung-kalt")!;
  expect(asidesFor(scene).toThePoint).toContain("Ergebnis");
  expect(asidesFor({ ...scene, exam: {} } as Scene)).not.toHaveProperty("toThePoint");
});

it("has the character come back to the matter without ending the conversation", () => {
  const scene = SCENES.find((s) => s.id === "hausverwaltung-heizung-kalt")!;
  const prompt = talkPrompt(scene, makePerson(scene, seeded(1)), "real", "B1");
  expect(prompt).toContain("auf die Sache zurück");
  expect(prompt).toContain("beende das Gespräch deshalb nicht");
});
