import { expect, it } from "vite-plus/test";

import type { Scene } from "@/worker/lib/scenes.ts";
import { SCENES } from "@/worker/lib/scenes.ts";
import { livePrompt } from "@/worker/lib/talk-prompt.ts";

it("has the character repeat a number on a call, but not in an exam", () => {
  const scene = SCENES.find((s) => s.id === "hausverwaltung-heizung-kalt")!;
  expect(livePrompt("", scene, [])).toContain("Hausnummer zwölf, gut.");
  const exam = { ...scene, exam: {} } as Scene;
  expect(livePrompt("", exam, [])).not.toContain("Hausnummer zwölf");
});
