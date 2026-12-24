import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vite-plus/test";

import { Mixed } from "@/client/components/bits.tsx";
import { sheetOf } from "@/client/routes/SheetPage.tsx";
import type { Talk } from "@/shared/api.ts";
import { phrasesFor } from "@/shared/content/phrases.ts";

const fix = (wrong: string, right: string) => ({
  wrong,
  right,
  topic: "dativ",
  why: "",
  weight: "small",
});

it("puts only what was said on the sheet, and says it right", () => {
  const talk = {
    briefing: { title: "Die Heizung", register: "Sie", level: "A2", mode: "outgoing-call" },
    turns: [
      { role: "partner", text: "Hausverwaltung Neumann, guten Tag." },
      { role: "learner", text: "Guten Tag." },
      { role: "learner", text: "Meine Heizung ist seit drei Tage kaputt." },
      { role: "partner", text: "Haben Sie seit drei Tage angerufen?" },
      { role: "learner", text: "Ich habe kein Schlüssel. Sie ist in der Keller." },
    ],
    review: {
      corrections: [fix("drei Tage", "drei Tagen"), fix("kein Schlüssel", "keinen Schlüssel")],
      dismissed: [fix("in der Keller", "im Keller")],
      native: [
        { said: "x", better: "Könnten Sie jemanden vorbeischicken?" },
        { said: "y", better: "Klar." },
      ],
    },
  } as unknown as Talk;
  const sheet = sheetOf(talk);
  expect(sheet.map((part) => part.lines.map((line) => line.de))).toEqual([
    ["Meine Heizung ist seit drei Tagen kaputt."],
    ["Ich habe keinen Schlüssel.", "Könnten Sie jemanden vorbeischicken?"],
    [expect.any(String), expect.any(String), expect.any(String)],
    ["Vielen Dank für Ihre Hilfe. Auf Wiederhören!"],
  ]);
});

it("leaves out what was misheard, and sentences that still aren't right", () => {
  const talk = {
    briefing: { title: "Die Heizung", register: "Sie", level: "A2", mode: "outgoing-call" },
    turns: [
      { role: "learner", text: "Guten Tag. Meine Heizung ist in the Shadowland." },
      { role: "learner", text: "Ich habe kein Schlüssel für mit die Barr." },
      { role: "learner", text: "Können Sie kommen am Freitag mit ein Techniker?" },
    ],
    review: {
      corrections: [
        fix("kein Schlüssel", "keinen Schlüssel"),
        fix("kommen am Freitag", "am Freitag kommen"),
        fix("mit ein Techniker", "mit einem Techniker"),
      ],
      misheard: [
        { heard: "in the Shadowland", corrections: [] },
        { heard: "Barr", corrections: [fix("mit die Barr", "mit der Bar")] },
      ],
      recast: [
        {
          from: "Können Sie am Freitag kommen mit einem Techniker?",
          to: "Können Sie am Freitag mit einem Techniker kommen?",
        },
      ],
      native: [],
    },
  } as unknown as Talk;
  const [own, ...rest] = sheetOf(talk);
  expect(own!.lines.map((line) => line.de)).toEqual([
    "Können Sie am Freitag mit einem Techniker kommen?",
  ]);
  expect(JSON.stringify(rest)).not.toMatch(/Barr|Shadowland/);
});

it("has phrases for every level that fit the way people talk to each other", () => {
  for (const level of ["A1", "A2", "B1", "B2"] as const) {
    for (const register of ["du", "Sie"] as const) {
      const phrases = phrasesFor({ level, register, mode: "in-person" });
      expect(phrases).toHaveLength(4);
      const text = phrases.map((p) => p.de).join(" ");
      expect(text).not.toMatch(
        register === "du" ? /\b(Sie|Ihnen|Ihre?)\b/ : /\b(du|dir|dich|kannst|hast)\b/i,
      );
    }
  }
  expect(phrasesFor({ level: "B2", register: "Sie", mode: "in-person" }).at(-1)!.de).toContain(
    "Wiedersehen",
  );
});

it("keeps German endings the right way round in Arabic", () => {
  const html = renderToStaticMarkup(
    createElement(Mixed, { text: "بعد seit تأتي النهاية -en دائما" }),
  );
  expect(html).toContain('<bdi dir="ltr">seit</bdi>');
  expect(html).toContain('<bdi dir="ltr">-en</bdi>');
  expect(renderToStaticMarkup(createElement(Mixed, { text: "seit takes -en" }))).toBe(
    "seit takes -en",
  );
});
