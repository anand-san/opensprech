import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

import { latestOnly } from "@/client/voice/latest-only.ts";
import type { LineEvent } from "@/client/voice/line.ts";

/** A line that this test speaks on, and what the app gets to know about it. */
async function stage() {
  let on: (event: LineEvent) => void = () => {};
  const did: string[] = [];
  const got: string[] = [];
  const line = await latestOnly(async (_url, listener) => {
    on = listener;
    return {
      mute: () => {},
      tell: (text, as, answer) => void did.push(`tell ${as} ${text}${answer ? "!" : ""}`),
      say: (text, instead) => void did.push(`say "${text}"${instead ? " instead" : ""}`),
      silence: (quiet) => void did.push(quiet ? "silent" : "audible"),
      hangUp: () => {},
    };
  }, "(alles)")("https://call", (event) => {
    if (event.type === "speech") got.push(`${event.role} ${event.on ? "on" : "off"}`);
    else if (event.type === "says" || event.type === "heard") got.push(event.text);
    else if (event.type === "interrupted") got.push("interrupted");
  });
  const wait = (ms: number) => vi.advanceTimersByTimeAsync(ms);
  return {
    line,
    did,
    got,
    wait,
    plans: (text: string, turn: number) => on({ type: "plans", text, turn }),
    says: (text: string, turn: number) => on({ type: "says", text, turn }),
    partner: (speaks: boolean) => on({ type: "speech", role: "partner", on: speaks }),
    learner: (text: string, final = true) => on({ type: "heard", role: "learner", text, final }),
    interrupted: () => on({ type: "interrupted" }),
  };
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe("when somebody adds something after a pause", () => {
  it("leaves an answer alone that knows everything", async () => {
    const { did, got, wait, plans, says, partner, learner } = await stage();
    learner("Zwei Brötchen, bitte.");
    plans("Gerne. Noch etwas?", 1);
    await wait(1000);
    partner(true);
    says("Gerne. Noch etwas?", 1);
    partner(false);
    expect(did).toEqual([]);
    expect(got).toEqual([
      "Zwei Brötchen, bitte.",
      "partner on",
      "Gerne. Noch etwas?",
      "partner off",
    ]);
  });

  it("takes words that are only confirmed for nothing new", async () => {
    const { did, wait, plans, partner, learner } = await stage();
    learner("zwei brötchen bitte", false);
    plans("Gerne.", 1);
    await wait(500);
    learner("Zwei Brötchen, bitte.");
    await wait(500);
    partner(true);
    expect(did).toEqual([]);
  });

  it("lets nobody hear the outdated answer, and asks for one to everything", async () => {
    const { did, got, wait, plans, says, partner, learner, interrupted } = await stage();
    learner("Zwei Brötchen.");
    plans("Zwei, gern.", 1);
    await wait(800);
    learner("Nein, drei.");
    await wait(300);
    partner(true);
    says("Zwei, gern.", 1);
    expect(did).toEqual(["silent", 'say " " instead']);
    await wait(150);
    interrupted();
    partner(false);
    await wait(200);
    expect(did.slice(2)).toEqual(["tell aside (alles)!"]);
    await wait(1200);
    plans("Drei, gut.", 2);
    await wait(1000);
    partner(true);
    says("Drei, gut.", 2);
    partner(false);
    await wait(20_000);
    expect(did.slice(3)).toEqual(["audible"]);
    expect(got).toEqual([
      "Zwei Brötchen.",
      "Nein, drei.",
      "partner on",
      "Drei, gut.",
      "partner off",
    ]);
  });

  it("drops the second one too when it was written already", async () => {
    const { did, wait, plans, partner, learner } = await stage();
    plans("Zwei, gern.", 1);
    learner("Nein, drei.");
    partner(true);
    await wait(100);
    plans("Drei, gut.", 1);
    plans(" Noch etwas?", 1);
    await wait(700);
    expect(did).toEqual(["silent", 'say " " instead']);
    await wait(500);
    expect(did.slice(2)).toEqual(['say " " instead', "tell aside (alles)!"]);
    // The start of what was dropped isn't the answer
    partner(true);
    expect(did).not.toContain("audible");
  });

  it("isn't fooled when the second one is written just before the first one begins", async () => {
    const { did, wait, plans, partner, learner } = await stage();
    plans("Zwei, gern.", 1);
    learner("Nein, drei.");
    await wait(1000);
    plans("Drei, gut.", 1);
    await wait(20);
    partner(true);
    await wait(1200);
    expect(did).toEqual(["silent", 'say " " instead', 'say " " instead', "tell aside (alles)!"]);
  });

  it("lets the second one speak when the line dropped the first by itself", async () => {
    const { did, wait, plans, partner, learner } = await stage();
    plans("Zwei, gern.", 1);
    learner("Nein, drei.");
    await wait(2000);
    plans("Drei, gut.", 1);
    await wait(1000);
    partner(true);
    expect(did).toEqual([]);
  });

  it("asks again when nothing comes, and doesn't stay silent for ever", async () => {
    const { did, wait, plans, partner, learner } = await stage();
    plans("Zwei, gern.", 1);
    learner("Nein, drei.");
    partner(true);
    await wait(15_000);
    expect(did.filter((what) => what.startsWith("tell"))).toHaveLength(3);
    expect(did.at(-1)).toBe("audible");
  });

  it("doesn't ask while they're still speaking", async () => {
    const { did, wait, plans, partner, learner } = await stage();
    plans("Zwei, gern.", 1);
    learner("nein", false);
    partner(true);
    await wait(2000);
    learner("nein ich möchte", false);
    await wait(1500);
    learner("Nein, ich möchte drei.");
    plans("Drei, gut.", 2);
    await wait(900);
    partner(true);
    expect(did).toEqual(["silent", 'say " " instead', "audible"]);
  });

  it("doesn't wait for ever for the next table to be quiet", async () => {
    const { did, wait, plans, partner, learner } = await stage();
    plans("Zwei, gern.", 1);
    learner("nein", false);
    partner(true);
    for (let i = 0; i < 30; i++) {
      await wait(1000);
      learner(`und dann ${i}`, false);
    }
    expect(did.filter((what) => what.startsWith("tell")).length).toBeGreaterThan(0);
    expect(did.at(-1)).toBe("audible");
  });

  it("lets an answer through when words keep coming for too long", async () => {
    const { did, wait, plans, partner, learner } = await stage();
    plans("Zwei, gern.", 1);
    learner("und eins");
    partner(true);
    // Every new answer is followed by new words before it begins
    for (let i = 2; i < 30; i++) {
      await wait(1500);
      plans(`Antwort ${i}.`, i);
      await wait(100);
      learner(`und noch ${i}`);
      partner(true);
      if (did.at(-1) === "audible") break;
    }
    expect(did.at(-1)).toBe("audible");
  });

  it("does it again when they add something once more", async () => {
    const { did, wait, plans, partner, learner } = await stage();
    plans("Zwei, gern.", 1);
    learner("Nein, drei.");
    partner(true);
    await wait(1500);
    plans("Drei, gut.", 2);
    learner("Und einen Kaffee.");
    partner(true);
    await wait(400);
    expect(did.filter((what) => what.startsWith("tell"))).toHaveLength(2);
    expect(did).not.toContain("audible");
  });
});
