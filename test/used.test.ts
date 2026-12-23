import { describe, expect, it } from "vite-plus/test";

import { usesEntry } from "@/shared/german/used.ts";

describe("noticing a word in what somebody said", () => {
  it.each([
    ["der Termin", "Haben Sie zwei Termine frei?"],
    ["der Schaden", "Es gibt mehrere Schäden."],
    ["die Unterlagen", "Ich schicke die Unterlagen morgen."],
    ["das Zeugnis", "Hier sind meine Zeugnisse."],
    ["freundlich", "Das sind freundliche Leute."],
    ["beantragen", "Ich möchte einen Pass beantragen."],
    ["beantragen", "Ich habe das schon beantragt."],
    ["anrufen", "Ich rufe Sie morgen an."],
    ["anrufen", "Ich habe gestern angerufen."],
    ["anrufen", "Ich versuche, Sie anzurufen."],
    ["ausfüllen", "Ich fülle das Formular aus."],
    ["ausfüllen", "Ich habe es ausgefüllt."],
    ["sich erkälten", "Ich habe mich erkältet."],
    ["sich um etwas kümmern", "Kümmern Sie sich bitte darum?"],
    ["Bescheid geben", "Ich gebe Ihnen Bescheid."],
    ["fahren", "Er fährt nach Hause."],
    ["Meiner Meinung nach …", "Meiner Meinung nach ist das zu teuer."],
  ])("%s in: %s", (entry, said) => {
    expect(usesEntry(entry, said)).toBe(true);
  });

  it.each([
    ["der Termin", "Das Terminal ist geschlossen."],
    ["die Miete", "Der Mieter ist nicht da."],
    ["anrufen", "Er ruft laut."],
    ["anrufen", "Ich rufe laut. Fang an!"],
    ["Bescheid geben", "Ich habe einen Bescheid bekommen."],
    ["das Amt", "Das ist alles am Montag."],
    ["…", "Hallo."],
    ["die Rechnung", ""],
  ])("not %s in: %s", (entry, said) => {
    expect(usesEntry(entry, said)).toBe(false);
  });
});
