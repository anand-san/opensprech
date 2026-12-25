import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

import type { Turn } from "@/shared/api.ts";
import { isBroken, isHangUp, type LineEvent, readMessage } from "@/client/voice/line.ts";
import {
  asFarAs,
  joinSpeech,
  LiveCall,
  type LiveCallOptions,
  type LiveTurn,
} from "@/client/voice/live-call.ts";

const ANSWER = {
  url: "https://call",
  seconds: 300,
  asides: {
    leaving: "(geht)",
    slower: "(langsamer)",
    closing: "(Schluss)",
    again: "Wie bitte?",
    misheard: "(verhört)",
    answerAll: "(alles)",
    twice: "(zweimal)",
  },
};

/** A call whose other side is this test. */
async function stage(options: Partial<LiveCallOptions> = {}) {
  let on: (event: LineEvent) => void = () => {};
  const told: string[] = [];
  const line = {
    muted: false,
    up: true,
    mute: (muted: boolean) => void (line.muted = muted),
    tell: (text: string, as: string, answer: boolean) =>
      void told.push(`${as}: ${text}${answer ? "!" : ""}`),
    say: (text: string) => void told.push(`says: ${text}`),
    silence: () => {},
    hangUp: () => void (line.up = false),
  };
  const server = new Map<number, LiveTurn>();
  const dropped = vi.fn();
  const save = vi.fn(async (turns: LiveTurn[]) => {
    for (const turn of turns) server.set(turn.position, turn);
  });
  const call = new LiveCall({
    answer: ANSWER,
    turns: [],
    dial: async (_url, listener) => {
      on = listener;
      return line;
    },
    save,
    dropped,
    turnsEnd: "auto",
    ...options,
  });
  await call.begin();
  let turn = 0;
  const partner = async (text: string, seconds = 2) => {
    on({ type: "speech", role: "partner", on: true });
    on({ type: "says", text, turn: turn++ });
    await vi.advanceTimersByTimeAsync(seconds * 1000);
    on({ type: "speech", role: "partner", on: false });
  };
  const learner = async (text: string, seconds = 2) => {
    on({ type: "speech", role: "learner", on: true });
    await vi.advanceTimersByTimeAsync(seconds * 1000);
    on({ type: "speech", role: "learner", on: false });
    await vi.advanceTimersByTimeAsync(500);
    on({ type: "heard", role: "learner", text, final: true });
  };
  const said = () => call.getState().turns.map((t) => `${t.role[0]}: ${t.text}`);
  return {
    call,
    line,
    told,
    server,
    save,
    dropped,
    partner,
    learner,
    said,
    on: (e: LineEvent) => on(e),
  };
}

/** The same, once they've had their first sentence. Before that the microphone is closed. */
async function opened(options: Partial<LiveCallOptions> = {}) {
  const line = await stage(options);
  line.on({ type: "speech", role: "partner", on: true });
  line.on({ type: "speech", role: "partner", on: false });
  return line;
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe("a live call", () => {
  it("tells them once to stop asking what nobody answers", async () => {
    const { told, partner, learner } = await opened();
    await partner("Hallo! Hast du schon ein Buch?");
    await learner("Ich komme aus Spanien.");
    await partner("Schön! Wo wohnst du?");
    await learner("Ich arbeite in einem Hotel.");
    expect(told).toEqual([]);
    await partner("Im Hotel! Hast du ein Buch?");
    expect(told).toEqual(["aside: (zweimal)"]);
    await learner("Und was machst du?");
    await partner("Ich arbeite in einem Café.");
    expect(told).toHaveLength(1);
  });

  it("lets them ask again when that's what the learner needs", async () => {
    const { told, partner, learner } = await opened();
    await partner("Hallo! Hast du ein Buch?");
    await learner("Wie bitte?");
    await partner("Ein Buch für den Kurs. Hast du ein Buch?");
    expect(told).toEqual([]);
    // The line lost something, twice
    await learner("Ja, das ist hier.");
    await partner("Wie bitte?");
    await learner("Ja, das ist hier.");
    await partner("Wie bitte?");
    expect(told).toEqual([]);
  });

  describe("that goes on for long", () => {
    const TOLD = "aside: (Ergebnis)";
    const answer = { ...ANSWER, asides: { ...ANSWER.asides, toThePoint: "(Ergebnis)" } };
    const chat = async (
      { partner, learner }: Awaited<ReturnType<typeof stage>>,
      from: number,
      to: number,
    ) => {
      for (let i = from; i <= to; i++) {
        await learner(`Das ist Satz ${i}.`);
        await partner(`Aha, Nummer ${i}.`);
      }
    };

    it("is brought to a result after eight answers, and again after four more", async () => {
      const call = await opened({ answer });
      await call.partner("Guten Tag!");
      await chat(call, 1, 7);
      expect(call.told).toEqual([]);
      await chat(call, 8, 11);
      expect(call.told).toEqual([TOLD]);
      await chat(call, 12, 12);
      expect(call.told).toEqual([TOLD, TOLD]);
    });

    it("waits until they've understood", async () => {
      const call = await opened({ answer });
      await call.partner("Guten Tag!");
      await chat(call, 1, 7);
      await call.learner("Wie bitte?");
      await call.partner("Das haben wir nicht.");
      expect(call.told).toEqual([]);
      await chat(call, 9, 9);
      expect(call.told).toEqual([TOLD]);
    });

    it("isn't hurried in an exam, or once they say goodbye", async () => {
      const exam = await opened();
      await exam.partner("Guten Tag!");
      await chat(exam, 1, 9);
      expect(exam.told).toEqual([]);

      const over = await opened({ answer });
      await over.partner("Guten Tag!");
      await chat(over, 1, 7);
      await over.learner("Dann nehme ich das.");
      await over.partner("Gern. Auf Wiedersehen!");
      expect(over.told).toEqual([]);
    });
  });

  describe("before their first sentence is over", () => {
    const roomTalk = (on: (e: LineEvent) => void) => {
      on({ type: "speech", role: "learner", on: true });
      on({ type: "heard", role: "learner", text: "So I told him", final: false });
      on({ type: "heard", role: "learner", text: "So I told him that.", final: true });
      on({ type: "speech", role: "learner", on: false });
    };

    it("nobody listens, whatever is said in the room", async () => {
      const { call, line, on, said, told, partner, learner } = await stage();
      expect(line.muted).toBe(true);
      expect(call.getState()).toMatchObject({ phase: "thinking", muted: false });
      for (let i = 0; i < 60; i++) {
        call.hears(0.8);
        if (i % 20 === 0) roomTalk(on);
        await vi.advanceTimersByTimeAsync(50);
      }
      expect(call.getState()).toMatchObject({ phase: "thinking", saying: "", turns: [] });
      on({ type: "speech", role: "partner", on: true });
      on({ type: "says", text: "Guten Tag! Was darf es sein?", turn: 0 });
      roomTalk(on);
      on({ type: "interrupted" });
      expect(line.muted).toBe(true);
      await vi.advanceTimersByTimeAsync(2000);
      on({ type: "speech", role: "partner", on: false });
      expect(line.muted).toBe(false);
      expect(call.getState().phase).toBe("listening");
      await learner("Einen Kaffee, bitte.");
      await partner("Gern.");
      expect(said()).toEqual([
        "p: Guten Tag! Was darf es sein?",
        "l: Einen Kaffee, bitte.",
        "p: Gern.",
      ]);
      expect(told).toEqual([]);
    });

    it("listens as soon as they're silent, not only when the line says so", async () => {
      const { line, on } = await stage();
      on({ type: "speech", role: "partner", on: true });
      on({ type: "says", text: "Guten Tag! Möchten Sie Kaffee oder Tee?", turn: 0 });
      // The pause after the greeting isn't the end
      for (const seconds of [0.7, 1.5]) {
        for (let i = 0; i < seconds * 10; i++) {
          on({ type: "loudness", level: 0.4 });
          await vi.advanceTimersByTimeAsync(100);
        }
        on({ type: "loudness", level: 0 });
        await vi.advanceTimersByTimeAsync(300);
        expect(line.muted).toBe(true);
        await vi.advanceTimersByTimeAsync(400);
      }
      expect(line.muted).toBe(false);
    });

    it("listens in the end, also when the line never says that they've stopped", async () => {
      const { line, on } = await stage();
      on({ type: "speech", role: "partner", on: true });
      await vi.advanceTimersByTimeAsync(20_000);
      expect(line.muted).toBe(false);
    });

    it("leaves the microphone off for whoever turned it off or types", async () => {
      const off = await stage();
      off.call.toggleTalking();
      await off.partner("Hallo?");
      expect(off.line.muted).toBe(true);
      expect(off.call.getState().muted).toBe(true);
      const typing = await stage();
      await typing.call.setInput("text");
      await typing.partner("Hallo?");
      expect(typing.line.muted).toBe(true);
    });

    it("lets whoever taps to talk break in", async () => {
      const { call, line, on } = await stage({ turnsEnd: "button" });
      on({ type: "speech", role: "partner", on: true });
      await vi.advanceTimersByTimeAsync(500);
      call.toggleTalking();
      expect(line.muted).toBe(false);
      expect(call.getState().phase).toBe("hearing");
    });
  });

  describe("when a sentence gets lost", () => {
    const lost = "That didn't come through. Say it again, a little louder?";
    const speak = async (call: LiveCall, seconds: number, level = 0.6) => {
      for (let i = 0; i < seconds * 20; i++) {
        call.hears(level);
        await vi.advanceTimersByTimeAsync(50);
      }
    };

    it("asks once more when nothing arrives, and then says so on the screen", async () => {
      const { call, partner, told } = await stage();
      await partner("Haben Sie Bargeld?");
      await speak(call, 2);
      await vi.advanceTimersByTimeAsync(4600);
      expect(told).toEqual(["says: Wie bitte?"]);
      await partner("Wie bitte?");
      expect(call.getState()).toMatchObject({ phase: "listening", notice: null });
      await speak(call, 2);
      await vi.advanceTimersByTimeAsync(4600);
      expect(told).toHaveLength(1);
      expect(call.getState()).toMatchObject({ phase: "listening", notice: lost });
    });

    it("asks when the words stop halfway, and doesn't keep the half", async () => {
      const { call, partner, learner, said, told, on } = await stage();
      await partner("Wo machst du Urlaub?");
      on({ type: "speech", role: "learner", on: true });
      on({ type: "heard", role: "learner", text: "im sommer ich fahre nach", final: false });
      await speak(call, 3);
      await vi.advanceTimersByTimeAsync(4600);
      expect(told).toEqual(["says: Wie bitte?"]);
      // What it's made to say isn't announced, only heard
      on({ type: "speech", role: "partner", on: true });
      on({ type: "heard", role: "partner", text: "wie bitte", final: true });
      on({ type: "speech", role: "partner", on: false });
      expect(call.getState()).toMatchObject({ phase: "listening", saying: "" });
      await learner("Im Sommer fahre ich nach Italien.");
      expect(said()).toEqual([
        "p: Wo machst du Urlaub?",
        "p: Wie bitte?",
        "l: Im Sommer fahre ich nach Italien.",
      ]);
    });

    it("asks when a voice was noticed but no words", async () => {
      const { partner, told, on } = await stage();
      await partner("Danke. Noch etwas?");
      on({ type: "speech", role: "learner", on: true });
      await vi.advanceTimersByTimeAsync(2000);
      on({ type: "speech", role: "learner", on: false });
      await vi.advanceTimersByTimeAsync(10_000);
      expect(told).toEqual(["says: Wie bitte?"]);
    });

    it.each(["loud", "partial", "start"])(
      "waits again after fresh speech (%s), then recovers if it stops",
      async (activity) => {
        const { partner, call, on, told } = await stage();
        await partner("Hallo?");
        await speak(call, 2);
        await speak(call, 4, 0.1);
        if (activity === "loud") await speak(call, 0.7);
        if (activity === "partial")
          on({ type: "heard", role: "learner", text: "Ich wollte", final: false });
        if (activity === "start") on({ type: "speech", role: "learner", on: true });
        await vi.advanceTimersByTimeAsync(1000);
        expect(told).toEqual([]);
        await vi.advanceTimersByTimeAsync(4000);
        expect(told).toEqual(["says: Wie bitte?"]);
      },
    );

    const missed = async () => {
      const line = await stage();
      await line.partner("Was fehlt?");
      line.on({ type: "speech", role: "learner", on: true });
      await speak(line.call, 2);
      line.on({ type: "speech", role: "learner", on: false });
      return line;
    };

    it.each([
      { type: "plans", turn: 1, text: "Gut." },
      { type: "says", turn: 1, text: "Gut." },
      { type: "heard", role: "partner", text: "Gut", final: false },
      { type: "heard", role: "partner", text: "Gut.", final: true },
    ] as const)("leaves an answer on its way alone ($type)", async (event) => {
      const { on, told } = await missed();
      on(event);
      await vi.advanceTimersByTimeAsync(11_000);
      expect(told).toEqual([]);
    });

    it.each([0, 400])(
      "still notices a lost sentence when the last answer is written down late (%i ms)",
      async (thinking) => {
        const { call, on, partner, told } = await stage();
        await partner("Was kann ich für Sie tun?");
        await vi.advanceTimersByTimeAsync(thinking);
        on({ type: "speech", role: "learner", on: true });
        await speak(call, 0.2);
        on({ type: "heard", role: "partner", text: "Was kann ich für", final: false });
        await speak(call, 0.5);
        on({ type: "heard", role: "partner", text: "Was kann ich für Sie tun?", final: true });
        await speak(call, 1);
        await vi.advanceTimersByTimeAsync(5000);
        expect(told).toEqual(["says: Wie bitte?"]);
      },
    );

    it("notices it, too, when the line didn't even notice a voice", async () => {
      const { call, on, partner, told } = await stage();
      await partner("Was kann ich für Sie tun?");
      await vi.advanceTimersByTimeAsync(200);
      on({ type: "heard", role: "partner", text: "Was kann ich für", final: false });
      await vi.advanceTimersByTimeAsync(500);
      on({ type: "heard", role: "partner", text: "Was kann ich für Sie tun?", final: true });
      await speak(call, 2);
      await vi.advanceTimersByTimeAsync(5000);
      expect(told).toEqual(["says: Wie bitte?"]);
    });

    it("also postpones the longer wait for a reply while the learner continues", async () => {
      const { on, partner, told, call } = await stage();
      await partner("Hallo?");
      on({ type: "speech", role: "learner", on: true });
      await vi.advanceTimersByTimeAsync(2000);
      on({ type: "speech", role: "learner", on: false });
      await vi.advanceTimersByTimeAsync(9500);
      on({ type: "heard", role: "learner", text: "Ich", final: false });
      await vi.advanceTimersByTimeAsync(1000);
      expect(told).toEqual([]);
      on({ type: "heard", role: "learner", text: "Ich brauche Hilfe.", final: true });
      await vi.advanceTimersByTimeAsync(11_000);
      expect(told).toEqual([]);
      expect(call.getState().phase).toBe("listening");
    });

    it("forgets both waits when switching to typing or sending text directly", async () => {
      const typing = await missed();
      await typing.call.setInput("text");
      await vi.advanceTimersByTimeAsync(11_000);
      expect(typing.told).toEqual([]);
      expect(typing.call.getState().phase).toBe("listening");
      const typed = await missed();
      await typed.call.say("Die Heizung.");
      await vi.advanceTimersByTimeAsync(11_000);
      expect(typed.told).toEqual(["learner: Die Heizung.!"]);
      expect(typed.call.getState().phase).toBe("listening");
    });

    describe("and somebody can listen to it again", () => {
      const again = async (words: string, options: Partial<LiveCallOptions> = {}) => {
        const listenAgain = vi.fn(async (_from: number, _until: number) => {
          await new Promise((done) => setTimeout(done, 1000));
          return words;
        });
        const line = await stage({ listenAgain, ...options });
        await line.partner("Bar oder mit Karte?");
        return { ...line, listenAgain };
      };

      it("answers a short sentence that never arrived", async () => {
        const { call, said, told, listenAgain, server } = await again("Mit Karte, bitte.");
        await speak(call, 1, 0.01);
        const began = Date.now();
        await speak(call, 0.8);
        await speak(call, 4.5, 0.01);
        expect(listenAgain).toHaveBeenCalledTimes(1);
        const [from, until] = listenAgain.mock.calls[0]!;
        expect(from).toBeGreaterThan(began - 700);
        expect(from).toBeLessThan(began);
        expect(until - began).toBeGreaterThan(900);
        expect(until - began).toBeLessThan(1500);
        expect(told).toEqual(["learner: Mit Karte, bitte.!"]);
        expect(said()).toEqual(["p: Bar oder mit Karte?", "l: Mit Karte, bitte."]);
        expect(call.getState().phase).toBe("thinking");
        await vi.advanceTimersByTimeAsync(1000);
        expect(server.get(1)).toMatchObject({ text: "Mit Karte, bitte.", thinking: 1 });
        expect(server.get(1)!.seconds).toBeCloseTo(0.8, 0);
      });

      it("asks when it was a sentence nobody can make out, but not after a cough", async () => {
        const cough = await again("");
        await speak(cough.call, 0.4);
        await speak(cough.call, 6, 0.01);
        expect(cough.listenAgain).toHaveBeenCalledTimes(1);
        expect(cough.told).toEqual([]);
        expect(cough.call.getState().phase).toBe("listening");
        const mumbled = await again("");
        await speak(mumbled.call, 2);
        await speak(mumbled.call, 4.5, 0.01);
        expect(mumbled.told).toEqual(["says: Wie bitte?"]);
        for (const listenAgain of [
          () => Promise.reject(new Error("offline")),
          () => new Promise<string>((done) => setTimeout(() => done("Mit Karte."), 14_000)),
        ]) {
          const late = await again("", { listenAgain });
          await speak(late.call, 0.8);
          await speak(late.call, 9, 0.01);
          // Sent again if nothing is heard of it
          expect(new Set(late.told)).toEqual(new Set(["says: Wie bitte?"]));
          await speak(late.call, 9, 0.01);
          expect(late.said()).toEqual(["p: Bar oder mit Karte?"]);
        }
      });

      it("gives the line time when it has understood something", async () => {
        const { call, on, partner, said, told, listenAgain } = await again("Mit Karte.");
        await speak(call, 1);
        on({ type: "heard", role: "learner", text: "mit karte", final: false });
        await speak(call, 3.5, 0.01);
        await partner("Gern.");
        expect(listenAgain).not.toHaveBeenCalled();
        expect(told).toEqual([]);
        expect(said()).toEqual(["p: Bar oder mit Karte?", "l: mit karte", "p: Gern."]);
        const silent = await again("Danke, das ist alles.");
        await speak(silent.call, 1);
        silent.on({ type: "heard", role: "learner", text: "danke das", final: false });
        await speak(silent.call, 6, 0.01);
        expect(silent.told).toEqual(["learner: Danke, das ist alles.!"]);
        expect(silent.said().at(-1)).toBe("l: Danke, das ist alles.");
      });

      it("listens once to the same sound, and has a goodbye answered with one", async () => {
        const { call, on, told, listenAgain } = await again("Nein danke. Tschüss!");
        on({ type: "speech", role: "learner", on: true });
        await speak(call, 1.5);
        on({ type: "speech", role: "learner", on: false });
        await speak(call, 2.2, 0.01);
        on({ type: "speech", role: "learner", on: true });
        on({ type: "speech", role: "learner", on: false });
        await speak(call, 6, 0.01);
        expect(listenAgain).toHaveBeenCalledTimes(1);
        expect(told).toEqual(["learner: Nein danke. Tschüss!", "aside: (geht)!"]);
      });

      it.each([
        { type: "heard", role: "learner", text: "Mit Karte.", final: true },
        { type: "plans", turn: 1, text: "Gut." },
      ] as const)("drops what it finds when the line wakes up after all ($type)", async (event) => {
        const { call, told, on, listenAgain, said } = await again("Mit Karte, bitte.");
        await speak(call, 1.5);
        await speak(call, 2.4, 0.01);
        expect(listenAgain).toHaveBeenCalledTimes(1);
        on(event);
        await speak(call, 3, 0.01);
        expect(told).toEqual([]);
        expect(said().filter((line) => line.startsWith("l: "))).toHaveLength(1);
      });

      it("only listens to the part that's missing, and adds it to the rest", async () => {
        const { call, on, learner, said, listenAgain } = await again("Und ein Brot.");
        await learner("Mit Karte, bitte.");
        const heard = Date.now();
        await speak(call, 1);
        await speak(call, 4.5, 0.01);
        expect(listenAgain.mock.calls[0]![0]).toBeGreaterThanOrEqual(heard - 450);
        expect(said().at(-1)).toBe("l: Mit Karte, bitte. Und ein Brot.");
        on({ type: "over", dropped: false });
      });

      it.each([
        ["Also zweimal am Tag. Habe ich das richtig verstanden?", 4, true],
        // It's what they said, only slowly
        ["Richtig, verstanden.", 4, false],
        ["Vielen Dank fürs Zuschauen und bis zum nächsten Mal", 4, false],
        ["Also zweimal am Tag. Habe ich das richtig verstanden?", 1, false],
      ])("fills in the half that's missing: %s (%i s: %s)", async (words, seconds, filled) => {
        const { call, partner, on, said, told, listenAgain, server } = await again(words);
        await speak(call, seconds);
        on({ type: "heard", role: "learner", text: "Richtig verstanden.", final: true });
        await partner("Ja, genau.");
        await vi.advanceTimersByTimeAsync(2000);
        expect(listenAgain).toHaveBeenCalledTimes(seconds > 1 ? 1 : 0);
        const kept = filled ? words : "Richtig verstanden.";
        expect(said()).toEqual(["p: Bar oder mit Karte?", `l: ${kept}`, "p: Ja, genau."]);
        expect(server.get(1)!.text).toBe(kept);
        // They've answered already
        expect(told).toEqual([]);
      });

      it.each([
        ["before", ["l: Ich bin seit", "p: Ich höre zu.", "l: 3 Monaten in Berlin."]],
        ["after", ["l: Ich bin seit drei Monaten in Berlin.", "p: Ich höre zu."]],
      ])("writes the end down once when it arrives %s the whole", async (order, lines) => {
        const { call, partner, on, said } = await again("Ich bin seit drei Monaten in Berlin.");
        await speak(call, 3.5);
        on({ type: "heard", role: "learner", text: "Ich bin", final: true });
        if (order === "after") {
          await partner("Ich höre zu.");
          await vi.advanceTimersByTimeAsync(500);
        } else {
          on({ type: "speech", role: "partner", on: true });
          on({ type: "says", text: "Ich höre zu.", turn: 7 });
          on({ type: "speech", role: "partner", on: false });
        }
        on({ type: "heard", role: "learner", text: "3 monaten in", final: false });
        on({ type: "heard", role: "learner", text: "3 Monaten in Berlin.", final: true });
        await vi.advanceTimersByTimeAsync(1500);
        expect(said().slice(1)).toEqual(lines);
        expect(call.getState().saying).toBe("");
      });

      it("puts a sentence in its place that's only found when they've answered", async () => {
        const { call, partner, said, told, server } = await again("Mit Karte, bitte.");
        await speak(call, 1);
        await speak(call, 2.2, 0.01);
        await partner("Wie bitte?", 0.2);
        await partner("Gern.", 2);
        await call.saved();
        expect(said()).toEqual([
          "p: Bar oder mit Karte?",
          "l: Mit Karte, bitte.",
          "p: Wie bitte?",
          "p: Gern.",
        ]);
        expect([...server.values()].toSorted((a, b) => a.position - b.position)).toMatchObject([
          { text: "Bar oder mit Karte?" },
          { text: "Mit Karte, bitte.", role: "learner" },
          { text: "Wie bitte?" },
          { text: "Gern." },
        ]);
        // They've moved on, so nobody answers it any more
        expect(told).toEqual([]);
        expect(call.getState().turns.map((turn) => turn.position)).toEqual([0, 1, 2, 3]);
      });

      it.each([
        ["while somebody still listens to it", 2.2],
        ["right after it", 0.3],
      ])("keeps the last sentence when they hang up %s", async (_, wait) => {
        const { call, server, listenAgain } = await again("Ich möchte einen Kaffee.");
        await speak(call, 1.5);
        await speak(call, wait, 0.01);
        call.end();
        expect(call.getState().phase).toBe("over");
        const saved = call.saved();
        await vi.advanceTimersByTimeAsync(3000);
        await saved;
        expect(listenAgain).toHaveBeenCalledTimes(1);
        expect(server.get(1)).toMatchObject({ role: "learner", text: "Ich möchte einen Kaffee." });
      });

      it.each([
        ["Am Donnerstag kann ich zu Hause sein.", "Am Donnerstag kann ich zu Hause sein."],
        // Nobody could make it out, so the half is better than nothing
        ["", "am donnerstag kann ich"],
      ])("prefers the whole last sentence to its half: %s", async (words, kept) => {
        const { call, on, server } = await again(words);
        await speak(call, 1.5);
        on({ type: "heard", role: "learner", text: "am donnerstag kann ich", final: false });
        await speak(call, 0.3, 0.01);
        call.end();
        const saved = call.saved();
        await vi.advanceTimersByTimeAsync(3000);
        await saved;
        expect(server.get(1)).toMatchObject({ role: "learner", text: kept });
      });

      it("listens from where they began, also when they talked over the answer", async () => {
        const { call, on, listenAgain, partner } = await again("Am Donnerstag bin ich zu Hause.");
        await partner("Danke.");
        await speak(call, 1, 0.01);
        const began = Date.now();
        await speak(call, 1);
        on({ type: "speech", role: "partner", on: true });
        await speak(call, 0.6);
        on({ type: "interrupted" });
        on({ type: "speech", role: "partner", on: false });
        await speak(call, 0.8);
        call.end();
        const saved = call.saved();
        await vi.advanceTimersByTimeAsync(3000);
        await saved;
        const [from] = listenAgain.mock.lastCall!;
        expect(from).toBeLessThanOrEqual(began);
        expect(from).toBeGreaterThan(began - 700);
      });

      it("keeps the last words when the line breaks", async () => {
        const { call, on, server } = await again("Am Donnerstag bin ich zu Hause.");
        await speak(call, 1.5);
        on({ type: "over", dropped: true });
        await vi.advanceTimersByTimeAsync(3000);
        expect(server.get(1)).toMatchObject({
          role: "learner",
          text: "Am Donnerstag bin ich zu Hause.",
          seconds: expect.any(Number),
        });
      });

      it("doesn't keep anybody waiting who hangs up without a word", async () => {
        const { call, listenAgain } = await again("Hallo?");
        await speak(call, 2, 0.01);
        call.end();
        await call.saved();
        expect(listenAgain).not.toHaveBeenCalled();
      });

      it("doesn't have them answered while they're still speaking", async () => {
        const { call, told } = await again("Ich möchte");
        await speak(call, 1.5);
        await speak(call, 2.5, 0.01);
        await speak(call, 1);
        expect(told).toEqual(["learner: Ich möchte"]);
      });

      /** What it finds, one attempt after the other. null: it can't tell. */
      const inTurn = (...found: (string | null)[]) =>
        vi.fn(async (_from: number, _until: number) => {
          await new Promise((done) => setTimeout(done, 1000));
          return found.length ? found.shift()! : "";
        });

      it("has both halves answered, once, when somebody pauses in between", async () => {
        const listenAgain = inTurn("Ich möchte", "eine Zimtschnecke, bitte.");
        const { call, told, said } = await again("", { listenAgain });
        await speak(call, 1);
        // Goes on while the first half is being listened to, and is done before that's over
        await speak(call, 2.2, 0.01);
        const began = Date.now();
        await speak(call, 0.5);
        await speak(call, 0.6, 0.01);
        expect(told).toEqual(["learner: Ich möchte"]);
        expect(call.getState().phase).toBe("hearing");
        await speak(call, 5, 0.01);
        expect(listenAgain).toHaveBeenCalledTimes(2);
        expect(listenAgain.mock.calls[1]![0]).toBeLessThanOrEqual(began);
        expect(listenAgain.mock.calls[1]![0]).toBeGreaterThan(began - 700);
        expect(told.slice(1)).toEqual(["learner: eine Zimtschnecke, bitte.!"]);
        expect(said().at(-1)).toBe("l: Ich möchte eine Zimtschnecke, bitte.");
      });

      it("still gets an answer when it was only a noise that followed", async () => {
        const { call, told } = await again("", { listenAgain: inTurn("Mit Karte.", "") });
        await speak(call, 1);
        await speak(call, 2.2, 0.01);
        await speak(call, 0.4);
        await speak(call, 6, 0.01);
        expect(told).toEqual(["learner: Mit Karte.", "learner: Mit Karte.!"]);
        expect(call.getState().phase).toBe("thinking");
      });

      it("keeps the second sentence apart whose words were still on their way", async () => {
        const { call, on, told, said, listenAgain } = await again("Und ein Brot.");
        await speak(call, 1);
        await speak(call, 0.7, 0.01);
        const began = Date.now();
        await speak(call, 0.2);
        on({ type: "heard", role: "learner", text: "Mit Karte, bitte.", final: true });
        await speak(call, 0.5);
        await speak(call, 4, 0.01);
        expect(listenAgain).toHaveBeenCalledTimes(1);
        expect(listenAgain.mock.calls[0]![0]).toBeLessThanOrEqual(began);
        expect(told).toEqual(["learner: Und ein Brot.!"]);
        expect(said().at(-1)).toBe("l: Mit Karte, bitte. Und ein Brot.");
      });

      it("ignores the line when it comes up with the same words later, but nothing new", async () => {
        const { call, on, said } = await again("Einen Cappuccino, bitte.");
        await speak(call, 1.5);
        await speak(call, 3.2, 0.01);
        on({ type: "heard", role: "learner", text: "Ein Cappuccino bitte.", final: true });
        expect(said().at(-1)).toBe("l: Einen Cappuccino, bitte.");
        await speak(call, 0.5);
        await speak(call, 1, 0.01);
        on({ type: "heard", role: "learner", text: "Zum Mitnehmen.", final: true });
        expect(said().at(-1)).toBe("l: Einen Cappuccino, bitte. Zum Mitnehmen.");
      });

      it("asks when it can't tell, or when the line had begun to understand", async () => {
        const deaf = await again("", { listenAgain: inTurn(null) });
        await speak(deaf.call, 0.4);
        await speak(deaf.call, 4, 0.01);
        expect(deaf.told).toEqual(["says: Wie bitte?"]);
        const half = await again("");
        await speak(half.call, 0.5);
        half.on({ type: "heard", role: "learner", text: "ich möchte", final: false });
        await speak(half.call, 7, 0.01);
        expect(half.told).toEqual(["says: Wie bitte?"]);
        expect(half.call.getState().saying).toBe("");
      });

      it("doesn't take a noise before the first words for an answer", async () => {
        const listenAgain = inTurn("Hallo?");
        const { call, told } = await stage({ listenAgain });
        await speak(call, 1);
        await speak(call, 5, 0.01);
        expect(listenAgain).not.toHaveBeenCalled();
        expect(told).toEqual([]);
      });

      it("lets go of the last attempt when somebody taps to say it again", async () => {
        const { call, told, line } = await again("Einen Kaffee.", { turnsEnd: "button" });
        call.toggleTalking();
        await speak(call, 1);
        call.toggleTalking();
        await speak(call, 2.3, 0.01);
        call.toggleTalking();
        await speak(call, 1.5, 0.01);
        expect(told).toEqual([]);
        expect(line.muted).toBe(false);
        expect(call.getState()).toMatchObject({ phase: "hearing", muted: false });
      });

      it("works by hand, and never while typing", async () => {
        const byHand = await again("Mit Karte.", { turnsEnd: "button" });
        byHand.call.toggleTalking();
        await speak(byHand.call, 0.8);
        byHand.call.toggleTalking();
        await speak(byHand.call, 4.5, 0.01);
        expect(byHand.told).toEqual(["learner: Mit Karte.!"]);
        const typing = await again("Mit Karte.");
        await speak(typing.call, 1.5);
        await speak(typing.call, 2.4, 0.01);
        await typing.call.setInput("text");
        await vi.advanceTimersByTimeAsync(5000);
        expect(typing.told).toEqual([]);
      });
    });

    it("leaves a quiet room, a cough and a sentence that arrives alone", async () => {
      const { call, partner, learner, told } = await stage();
      await partner("Hallo?");
      await speak(call, 4, 0.1);
      for (let i = 0; i < 5; i++) {
        await speak(call, 0.4, 0.9);
        await speak(call, 3, 0.1);
      }
      await vi.advanceTimersByTimeAsync(6000);
      await speak(call, 1.5);
      await learner("Nein, danke.");
      await vi.advanceTimersByTimeAsync(6000);
      expect(told).toEqual([]);
      expect(call.getState().notice).toBeNull();
    });
  });

  it("follows who's speaking and writes everything down", async () => {
    const { call, server, partner, learner, said, line } = await stage();
    expect(call.getState()).toMatchObject({ phase: "thinking", sound: "call" });
    await partner("Berger, guten Tag.");
    expect(call.getState().phase).toBe("listening");
    await vi.advanceTimersByTimeAsync(3000);
    await learner("Guten Tag, ich rufe an.", 4);
    expect(call.getState().phase).toBe("thinking");
    await partner("Worum geht es?");
    await call.saved();
    expect(said()).toEqual([
      "p: Berger, guten Tag.",
      "l: Guten Tag, ich rufe an.",
      "p: Worum geht es?",
    ]);
    expect(server.get(1)).toMatchObject({ role: "learner", seconds: 4, thinking: 3 });
    call.end();
    expect(call.getState().phase).toBe("over");
    expect(line.up).toBe(false);
  });

  const sounds = (call: LiveCall) => async (level: number, seconds: number) => {
    for (let i = 0; i < seconds * 20; i++) {
      call.hears(level);
      await vi.advanceTimersByTimeAsync(50);
    }
  };

  it("doesn't count time with the microphone off, or a sentence nobody heard", async () => {
    const { call, on, server, partner } = await stage();
    const sound = sounds(call);
    await partner("Woher kommen Sie?");
    await sound(0.5, 2);
    // Nothing arrives: they ask, and nothing arrives again
    await sound(0.02, 6);
    await partner("Wie bitte?");
    await sound(0.5, 2);
    await sound(0.02, 6);
    await sound(0.5, 1);
    call.toggleTalking();
    await vi.advanceTimersByTimeAsync(3000);
    call.toggleTalking();
    await sound(0.02, 1);
    on({ type: "heard", role: "learner", text: "Aus Indien.", final: true });
    await call.saved();
    expect(server.get(2)!.seconds).toBeCloseTo(1, 0);
  });

  it("times words that arrive after the answer to them has begun", async () => {
    const { call, on, server, partner } = await stage();
    const sound = sounds(call);
    await partner("Woher kommen Sie?");
    await sound(0.02, 2);
    await sound(0.3, 3);
    await sound(0.02, 1);
    on({ type: "speech", role: "partner", on: true });
    on({ type: "heard", role: "learner", text: "Aus Indien.", final: true });
    await call.saved();
    const { seconds, thinking } = [...server.values()].find((t) => t.role === "learner")!;
    expect(seconds).toBeCloseTo(3, 0);
    expect(thinking).toBeCloseTo(2, 0);
  });

  it("times slow speech by the learner's own microphone, because the line misses it", async () => {
    const { call, on, server, partner } = await stage();
    const sound = sounds(call);
    await partner("Woher kommen Sie?");
    // A door bangs, then they think
    await sound(0.9, 0.2);
    await sound(0.02, 2.8);
    await sound(0.3, 1);
    await sound(0.02, 2);
    on({ type: "heard", role: "learner", text: "Ich komme.", final: true });
    await sound(0.3, 1);
    await sound(0.02, 1.2);
    on({ type: "heard", role: "learner", text: "Aus Indien.", final: true });
    await partner("Ach so.");
    await call.saved();
    // One second, a pause of two, one second. The line said nothing about it
    const { seconds, thinking } = server.get(1)!;
    expect(seconds).toBeCloseTo(4, 0);
    expect(thinking).toBeCloseTo(3, 0);
  });

  it("makes one turn of an answer with a pause in it", async () => {
    const { call, server, partner, learner, said } = await stage();
    await partner("Seit wann?");
    await vi.advanceTimersByTimeAsync(1000);
    await learner("Sie ist kalt seit drei Tage.", 2);
    await learner("Und am Montag ich habe nicht Zeit.", 3);
    await call.saved();
    expect(said()[1]).toBe("l: Sie ist kalt seit drei Tage. Und am Montag ich habe nicht Zeit.");
    expect(server.get(1)).toMatchObject({ seconds: 5, thinking: 1 });
  });

  it("shows words while they're being said", async () => {
    const { call, on, partner } = await stage();
    await partner("Ja?");
    on({ type: "speech", role: "learner", on: true });
    on({ type: "heard", role: "learner", text: "ich rufe", final: false });
    expect(call.getState()).toMatchObject({ phase: "hearing", saying: "ich rufe" });
    on({ type: "heard", role: "learner", text: "Ich rufe an.", final: true });
    expect(call.getState()).toMatchObject({ saying: "", turns: [{}, { text: "Ich rufe an." }] });
  });

  it("puts late words before the answer to them", async () => {
    const { on, partner, learner, said } = await stage();
    await partner("Wann?");
    await learner("Am Montag.");
    on({ type: "speech", role: "partner", on: true });
    on({ type: "says", text: "Gut.", turn: 9 });
    on({ type: "heard", role: "learner", text: "Oder am Dienstag.", final: true });
    expect(said()).toEqual(["p: Wann?", "l: Am Montag. Oder am Dienstag.", "p: Gut."]);
  });

  it("leaves out an answer that was dropped because the learner went on", async () => {
    const { on, said, partner } = await stage();
    await partner("Was kann ich für Sie tun?");
    on({ type: "speech", role: "learner", on: true });
    on({ type: "heard", role: "learner", text: "Ich möchte.", final: true });
    on({ type: "plans", text: "Was möchten Sie denn? ", turn: 5 });
    on({ type: "heard", role: "learner", text: "Einen Termin.", final: true });
    on({ type: "speech", role: "learner", on: false });
    on({ type: "plans", text: "Gern, wann passt es Ihnen?", turn: 5 });
    on({ type: "speech", role: "partner", on: true });
    on({ type: "says", text: "Was möchten Sie denn? Gern, wann passt es Ihnen?", turn: 5 });
    expect(said()).toEqual([
      "p: Was kann ich für Sie tun?",
      "l: Ich möchte einen Termin.",
      "p: Gern, wann passt es Ihnen?",
    ]);
  });

  it("writes down what was understood but never confirmed, once it's answered", async () => {
    const { on, said, partner } = await stage();
    await partner("Was ist denn los?");
    on({ type: "speech", role: "learner", on: true });
    on({ type: "heard", role: "learner", text: "es ist sehr kalt", final: false });
    on({ type: "speech", role: "learner", on: false });
    await partner("Seit wann?");
    expect(said()).toEqual(["p: Was ist denn los?", "l: es ist sehr kalt", "p: Seit wann?"]);
  });

  describe("when they talk at the same time", () => {
    const wait = (ms: number) => vi.advanceTimersByTimeAsync(ms);
    const begins = (on: (e: LineEvent) => void, text: string, turn: number) => {
      on({ type: "speech", role: "partner", on: true });
      on({ type: "says", text, turn });
    };
    const cut = (on: (e: LineEvent) => void) => {
      on({ type: "interrupted" });
      on({ type: "speech", role: "partner", on: false });
    };

    it("adds a late confirmation to the answer that was cut off, not to the next", async () => {
      const { on, said, learner, server, call } = await opened();
      await learner("Das ist alles.");
      begins(on, "Alles klar, dann ein Brötchen und ein Kaffee. Wie möchten Sie zahlen?", 1);
      await wait(1300);
      cut(on);
      // Until it's confirmed, the time says how far they got
      expect(said()).toEqual(["l: Das ist alles.", "p: Alles klar …"]);
      on({ type: "speech", role: "partner", on: true });
      await wait(200);
      on({ type: "heard", role: "partner", text: "Alles klar dann.", final: true });
      on({ type: "says", text: "Ja, Sie können bar bezahlen.", turn: 2 });
      const all = ["l: Das ist alles.", "p: Alles klar, dann …", "p: Ja, Sie können bar bezahlen."];
      expect(said()).toEqual(all);
      await wait(2000);
      on({ type: "speech", role: "partner", on: false });
      await call.saved();
      expect([...server.values()].map((t) => t.text)).toEqual(all.map((line) => line.slice(3)));
    });

    it("forgets an answer that nobody got to hear", async () => {
      const { on, said, learner, server, call } = await opened();
      await learner("Nein, das ist alles.");
      begins(on, "Gern, das macht drei Euro.", 1);
      await wait(200);
      cut(on);
      expect(said()).toEqual(["l: Nein, das ist alles."]);
      on({ type: "heard", role: "partner", text: "Gern", final: true });
      await learner("Kann ich bar bezahlen?");
      begins(on, "Ja, natürlich.", 2);
      await wait(1000);
      const all = ["l: Nein, das ist alles. Kann ich bar bezahlen?", "p: Ja, natürlich."];
      expect(said()).toEqual(all);
      await call.saved();
      expect([...server.values()].map((t) => t.text)).toEqual(all.map((line) => line.slice(3)));
    });

    it("also when the interruption is reported before the answer", async () => {
      const { on, said, learner } = await opened();
      await learner("Danke.");
      on({ type: "plans", text: "Gern. Sonst noch etwas?", turn: 1 });
      on({ type: "speech", role: "partner", on: true });
      on({ type: "interrupted" });
      on({ type: "says", text: "Gern. Sonst noch etwas?", turn: 1 });
      on({ type: "speech", role: "partner", on: false });
      expect(said()).toEqual(["l: Danke."]);
    });

    it("doesn't save an answer before it's certain that it was heard", async () => {
      const { on, learner, server, call } = await opened();
      await learner("Danke.");
      begins(on, "Gern.", 1);
      await wait(100);
      await call.saved();
      expect([...server.values()].map((t) => t.text)).toEqual(["Danke."]);
      await wait(1000);
      expect([...server.values()].map((t) => t.text)).toEqual(["Danke.", "Gern."]);
    });

    it("saves it when the line breaks right then", async () => {
      const { on, learner, server, call } = await opened();
      await learner("Danke.");
      begins(on, "Gern.", 1);
      await wait(100);
      on({ type: "over", dropped: true });
      await call.saved();
      expect([...server.values()].map((t) => t.text)).toEqual(["Danke.", "Gern."]);
    });

    it("cuts nothing off that was already said to the end", async () => {
      const { on, said, partner } = await stage();
      await partner("Der Techniker kommt morgen zwischen acht und zwölf.", 1);
      await wait(1000);
      on({ type: "interrupted" });
      expect(said()).toEqual(["p: Der Techniker kommt morgen zwischen acht und zwölf."]);
    });

    it("keeps a question that was asked right after an interruption", async () => {
      const { on, said, partner, call, told } = await stage();
      await partner("Was möchten Sie?");
      begins(on, "Gern, das macht drei Euro.", 1);
      await wait(200);
      cut(on);
      for (let i = 0; i < 40; i++) {
        call.hears(0.6);
        await wait(50);
      }
      await wait(4600);
      expect(told).toEqual(["says: Wie bitte?"]);
      begins(on, "Schon gut, drei Euro bitte.", 2);
      await wait(200);
      cut(on);
      on({ type: "speech", role: "partner", on: true });
      await wait(500);
      on({ type: "heard", role: "partner", text: "wie bitte", final: true });
      expect(said()).toEqual(["p: Was möchten Sie?", "p: Wie bitte?"]);
    });

    it("writes the learner's words once when they're confirmed after the answer began", async () => {
      const { on, said, partner } = await stage();
      await partner("Darf es noch etwas sein?");
      on({ type: "speech", role: "learner", on: true });
      on({ type: "heard", role: "learner", text: "danke kann ich", final: false });
      on({ type: "speech", role: "learner", on: false });
      on({ type: "speech", role: "partner", on: true });
      await wait(200);
      cut(on);
      on({ type: "heard", role: "learner", text: "danke kann ich mal", final: false });
      on({ type: "heard", role: "learner", text: "Danke, kann ich bar bezahlen?", final: true });
      expect(said()).toEqual(["p: Darf es noch etwas sein?", "l: Danke, kann ich bar bezahlen?"]);
    });

    it("but keeps a new sentence that begins with the same word", async () => {
      const { on, said, partner, learner } = await stage();
      await partner("Möchten Sie einen Kaffee?");
      on({ type: "speech", role: "learner", on: true });
      on({ type: "heard", role: "learner", text: "ja", final: false });
      on({ type: "speech", role: "learner", on: false });
      await partner("Gern.", 0.7);
      await learner("Ja, mit Milch.", 0.5);
      expect(said()).toEqual([
        "p: Möchten Sie einen Kaffee?",
        "l: ja",
        "p: Gern.",
        "l: Ja, mit Milch.",
      ]);
    });

    it("shows an answer once when they say it twice, in other words", async () => {
      const { on, said, learner } = await opened();
      await learner("Nein, alles klar.");
      const one = "Alles klar, dann ein Brötchen und ein Kaffee. Wie möchten Sie bezahlen?";
      const two = "Alles klar, ein Brötchen und ein Kaffee. Möchten Sie bar zahlen?";
      on({ type: "plans", text: one, turn: 1 });
      await wait(1000);
      begins(on, one, 1);
      await wait(300);
      on({ type: "plans", text: two, turn: 1 });
      on({ type: "says", text: `${one} ${two}`, turn: 1 });
      expect(said()).toEqual(["l: Nein, alles klar.", `p: ${two}`]);
    });

    it("shows both when the second one says something else", async () => {
      const { on, said, learner } = await stage();
      await learner("Meine Heizung ist kaputt.");
      on({ type: "plans", text: "Ich höre.", turn: 1 });
      await wait(1000);
      begins(on, "Ich höre.", 1);
      await wait(600);
      on({ type: "plans", text: "Haben Sie sie schon entlüftet?", turn: 1 });
      on({ type: "says", text: "Ich höre. Haben Sie sie schon entlüftet?", turn: 1 });
      expect(said().at(-1)).toBe("p: Ich höre. Haben Sie sie schon entlüftet?");
    });

    it("leaves out answers that were dropped twice, however the pieces are joined", async () => {
      const { on, said, learner } = await opened();
      on({ type: "plans", text: "Praxis Sendling,", turn: 1 });
      on({ type: "plans", text: " guten Tag.", turn: 1 });
      await learner("Ich habe Kopfschmerzen.");
      on({ type: "plans", text: "Guten Tag, Praxis Sendling.", turn: 1 });
      await learner("Seit drei Tagen.");
      on({ type: "plans", text: "Waren Sie schon einmal bei uns?", turn: 1 });
      begins(
        on,
        "Praxis Sendling, guten Tag. Guten Tag, Praxis Sendling. Waren Sie schon einmal bei uns?",
        1,
      );
      expect(said().at(-1)).toBe("p: Waren Sie schon einmal bei uns?");
    });
  });

  describe("when the learner says they were misheard", () => {
    it("forgets the sentence, and the character asks again", async () => {
      const { call, partner, learner, said, told, server } = await stage();
      await partner("Was darf's sein?");
      await learner("Ein Privatanlagen, bitte.");
      await partner("Meinen Sie ein Brötchen?");
      await call.misheard();
      expect(told).toEqual(["aside: (verhört)", "says: Wie bitte?"]);
      expect(call.getState().phase).toBe("thinking");
      await partner("Wie bitte?");
      await learner("Ein Ciabatta, bitte.");
      const all = [
        "p: Was darf's sein?",
        "l: …",
        "p: Meinen Sie ein Brötchen?",
        "p: Wie bitte?",
        "l: Ein Ciabatta, bitte.",
      ];
      expect(said()).toEqual(all);
      await call.saved();
      expect([...server.values()].map((t) => t.text)).toEqual(all.map((line) => line.slice(3)));
    });

    it("isn't put off by the line coming up with the same words again", async () => {
      const { call, on, partner, learner, said } = await stage();
      await partner("Was darf's sein?");
      await learner("Ein Privatanlagen, bitte.");
      await partner("Meinen Sie ein Brötchen?");
      await call.misheard();
      await vi.advanceTimersByTimeAsync(300);
      on({ type: "heard", role: "learner", text: "Ein Privatanlagen, bitte.", final: true });
      expect(said().filter((line) => line.startsWith("l"))).toEqual(["l: …"]);
    });

    it("asks a second time when the line lost it, and only then", async () => {
      const asked = (told: string[]) => told.filter((line) => line === "says: Wie bitte?").length;
      for (const [comes, times] of [
        ["nothing", 2],
        ["question", 1],
        ["learner", 1],
      ] as const) {
        const { call, on, partner, learner, told } = await stage();
        await partner("Was darf's sein?");
        await learner("Ein Privatanlagen, bitte.");
        await partner("Meinen Sie ein Brötchen?");
        await vi.advanceTimersByTimeAsync(500);
        await call.misheard();
        await vi.advanceTimersByTimeAsync(1500);
        if (comes === "question") await partner("Wie bitte?");
        if (comes === "learner") on({ type: "speech", role: "learner", on: true });
        await vi.advanceTimersByTimeAsync(8000);
        expect(asked(told), comes).toBe(times);
      }
    });

    it("does nothing without a sentence of theirs, or when it's not their turn", async () => {
      const { call, partner, learner, told } = await stage();
      await partner("Was darf's sein?");
      await call.misheard();
      await learner("Ein Privatanlagen, bitte.");
      await call.misheard();
      expect(told).toEqual([]);
      await partner("Wie bitte?");
      await call.misheard();
      await call.misheard();
      expect(told).toHaveLength(2);
    });
  });

  it("only keeps what was heard of a sentence that was cut off", async () => {
    const { on, said, learner } = await opened();
    on({ type: "speech", role: "partner", on: true });
    on({ type: "says", text: "Der Techniker kommt morgen zwischen acht und zwölf.", turn: 0 });
    await vi.advanceTimersByTimeAsync(1500);
    on({ type: "interrupted" });
    on({ type: "speech", role: "partner", on: false });
    on({ type: "heard", role: "partner", text: "Der Techniker kommt", final: true });
    await learner("Moment!");
    expect(said()).toEqual(["p: Der Techniker kommt …", "l: Moment!"]);
  });

  it("keeps to the cut, whatever arrives first", async () => {
    const { on, said } = await opened();
    const text = "Der Techniker kommt morgen zwischen acht und zwölf.";
    on({ type: "speech", role: "partner", on: true });
    on({ type: "says", text, turn: 0 });
    on({ type: "heard", role: "partner", text: "Der Techniker", final: true });
    on({ type: "interrupted" });
    expect(said()).toEqual(["p: Der Techniker …"]);
    on({ type: "says", text: `${text} Auf Wiederhören!`, turn: 0 });
    expect(said()).toEqual(["p: Der Techniker …"]);
  });

  it("writes it down as it was written, not as the machine misheard it", () => {
    const written = "Hallo! Wohnen Sie nebenan, oder weiter oben?";
    expect(asFarAs(written, "Hallo, wo wohnst?")).toBe("Hallo! Wohnen Sie …");
    expect(asFarAs(written, "8.")).toBe("Hallo! …");
    expect(asFarAs(written, "Hallo wohnen Sie neben")).toBe("Hallo! Wohnen Sie nebenan …");
    expect(asFarAs(written, "Hallo wohnen Sie nebenan oder weiter oben")).toBe(written);
  });

  it("hangs up after a goodbye, unless there's more to say", async () => {
    const { call, partner, learner, told, on } = await stage();
    await partner("Berger. Auf Wiederhören?");
    await learner("Danke, das war alles. Tschüss!");
    expect(told).toEqual(["aside: (geht)"]);
    await partner("Schönen Tag noch!");
    on({ type: "speech", role: "learner", on: true });
    await vi.advanceTimersByTimeAsync(3000);
    expect(call.getState().phase).toBe("hearing");
    on({ type: "speech", role: "learner", on: false });
    on({ type: "heard", role: "learner", text: "Ihnen auch.", final: true });
    await partner("Danke, bis bald!");
    await vi.advanceTimersByTimeAsync(2000);
    expect(call.getState().phase).toBe("over");
  });

  it("tells the character to wrap up before the time runs out", async () => {
    const { call, told, partner } = await stage();
    await partner("Hallo!");
    await vi.advanceTimersByTimeAsync(262_000);
    expect(told).toEqual(["aside: (Schluss)"]);
    expect(call.getState().notice).toContain("half a minute");
  });

  it("goes back to listening when nobody answers a cough", async () => {
    const { call, on, partner } = await stage();
    await partner("Hallo!");
    on({ type: "speech", role: "learner", on: true });
    on({ type: "speech", role: "learner", on: false });
    expect(call.getState().phase).toBe("thinking");
    await vi.advanceTimersByTimeAsync(11_000);
    expect(call.getState().phase).toBe("listening");
  });
});

describe("a live call that goes wrong", () => {
  it("hands over when the line breaks or nobody speaks, but not when they hang up", async () => {
    const broken = await stage();
    await broken.partner("Hallo!");
    broken.on({ type: "over", dropped: true });
    await vi.advanceTimersByTimeAsync(0);
    expect(broken.dropped).toHaveBeenCalledExactlyOnceWith("voice", "line");
    expect(broken.line.up).toBe(false);
    expect(broken.call.getState().phase).not.toBe("over");

    const silent = await stage();
    await vi.advanceTimersByTimeAsync(16_000);
    expect(silent.dropped).toHaveBeenCalledTimes(1);

    const done = await stage();
    await done.partner("Hallo!");
    done.on({ type: "over", dropped: false });
    expect(done.dropped).not.toHaveBeenCalled();
    expect(done.call.getState().phase).toBe("over");
  });

  it.each(["muted", "typing"])("hands over in writing when %s", async (mode) => {
    const { call, on, dropped } = await stage();
    if (mode === "muted") call.toggleTalking();
    else await call.setInput("text");
    on({ type: "over", dropped: true });
    await vi.advanceTimersByTimeAsync(0);
    expect(dropped).toHaveBeenCalledExactlyOnceWith("text", "line");
  });

  it("hands over by voice when the microphone was only off between taps", async () => {
    const { on, partner, dropped } = await stage({ turnsEnd: "button" });
    await partner("Hallo!");
    on({ type: "over", dropped: true });
    await vi.advanceTimersByTimeAsync(0);
    expect(dropped).toHaveBeenCalledExactlyOnceWith("voice", "line");
  });

  it("waits for unsaved words before handing over a dropped call", async () => {
    const { call, on, learner, save, server, dropped } = await opened();
    save.mockRejectedValue(new Error("offline"));
    await learner("Ich brauche Hilfe.");
    on({ type: "over", dropped: true });
    await vi.advanceTimersByTimeAsync(2000);
    expect(save).toHaveBeenCalledTimes(3);
    expect(dropped).not.toHaveBeenCalled();
    expect(call.getState().notice).toBeTruthy();
    save.mockImplementation(async (turns) => {
      for (const turn of turns) server.set(turn.position, turn);
    });
    await vi.advanceTimersByTimeAsync(6000);
    expect(server.get(0)?.text).toBe("Ich brauche Hilfe.");
    expect(dropped).toHaveBeenCalledTimes(1);
  });

  it("tries again until everything is saved", async () => {
    const { call, save, server, partner } = await stage();
    save.mockRejectedValueOnce(new Error("offline"));
    await partner("Hallo!");
    const saved = call.saved();
    await vi.advanceTimersByTimeAsync(2000);
    await saved;
    expect(server.get(0)?.text).toBe("Hallo!");
    save.mockRejectedValue(new Error("offline"));
    await partner("Noch da?");
    const failed = expect(call.saved()).rejects.toThrow("offline");
    await vi.advanceTimersByTimeAsync(5000);
    await failed;
  });

  it("rejects when the call can't be joined, so somebody else can take over", async () => {
    await expect(stage({ dial: () => Promise.reject(new Error("blocked")) })).rejects.toThrow(
      "blocked",
    );
  });

  describe("when others talk into the call", () => {
    const listen = async (call: LiveCall, seconds: number, level: number) => {
      for (let i = 0; i < seconds * 20; i++) {
        call.hears(level);
        await vi.advanceTimersByTimeAsync(50);
      }
    };
    const TV = "und dann hat sie gesagt dass sie am wochenende nach hamburg fährt".split(" ");
    const start = async (options: Partial<LiveCallOptions> = {}) => {
      const dropped = vi.fn();
      const line = await stage({ dropped, ...options });
      await line.partner("Guten Tag, Praxis Schulz.");
      return { ...line, dropped };
    };
    const television = async ({ call, on }: Awaited<ReturnType<typeof start>>, words = TV) => {
      for (let i = 0; i < words.length; i++) {
        on({ type: "heard", role: "learner", text: words.slice(0, i + 1).join(" "), final: false });
        await listen(call, 0.3, 0.13);
      }
    };

    it("calls again, with the answer as it was before", async () => {
      const line = await start();
      await listen(line.call, 3, 0.6);
      line.on({ type: "heard", role: "learner", text: "Ich brauche einen Termin.", final: true });
      await listen(line.call, 3, 0.13);
      await television(line);
      await vi.advanceTimersByTimeAsync(1000);
      expect(line.dropped).toHaveBeenCalledExactlyOnceWith("voice", "noise");
      expect(line.server.get(1)).toMatchObject({ text: "Ich brauche einen Termin." });
      expect(line.call.transcript).toEqual([
        { position: 0, role: "partner", text: "Guten Tag, Praxis Schulz." },
        { position: 1, role: "learner", text: "Ich brauche einen Termin." },
      ]);
    });

    it("doesn't put their words into the learner's mouth", async () => {
      const line = await start();
      await listen(line.call, 3, 0.6);
      line.on({ type: "heard", role: "learner", text: "Ich brauche einen Termin.", final: true });
      await line.partner("Sind Sie Patient bei uns?");
      await listen(line.call, 4, 0.13);
      await television(line, TV.slice(0, 4));
      line.on({
        type: "heard",
        role: "learner",
        text: "Und dann hat sie Nein gesagt.",
        final: true,
      });
      await listen(line.call, 3, 0.13);
      await television(line);
      await vi.advanceTimersByTimeAsync(1000);
      expect(line.dropped).toHaveBeenCalledExactlyOnceWith("voice", "noise");
      expect(line.server.get(1)).toMatchObject({ text: "Ich brauche einen Termin." });
      expect(line.server.get(3)).toMatchObject({ role: "learner", text: "…" });
    });

    it("leaves quiet people, slow lines and filtered calls alone", async () => {
      // Quiet all the time: these are their own words
      const quiet = await start();
      await listen(quiet.call, 6, 0.13);
      await television(quiet);
      expect(quiet.dropped).not.toHaveBeenCalled();
      // The words are only late
      const slow = await start();
      await listen(slow.call, 3, 0.6);
      await listen(slow.call, 2.5, 0.01);
      await television(slow, TV.slice(0, 5));
      expect(slow.dropped).not.toHaveBeenCalled();
      const filtered = await start({ room: 0.1 });
      await listen(filtered.call, 3, 0.6);
      await listen(filtered.call, 3, 0.13);
      await television(filtered);
      expect(filtered.dropped).not.toHaveBeenCalled();
    });
  });

  it("carries on after a gap without writing over what's there", async () => {
    const { partner, learner, server, call } = await stage({
      turns: [
        { position: 0, role: "partner", text: "Guten Tag!" },
        { position: 2, role: "partner", text: "Hallo?" },
      ],
    });
    await partner("Sind Sie noch da?");
    await learner("Ja, ich bin da.");
    await call.saved();
    expect(new Set(server.keys())).toEqual(new Set([3, 4]));
    expect(call.getState().turns.map((turn) => turn.text)).toEqual([
      "Guten Tag!",
      "Hallo?",
      "Sind Sie noch da?",
      "Ja, ich bin da.",
    ]);
  });

  it("carries on after what was said before", async () => {
    const turns: Turn[] = [
      { position: 0, role: "partner", text: "Wann?" },
      { position: 1, role: "learner", text: "Am Montag." },
    ];
    const { call, server, partner, learner } = await opened({ turns });
    await learner("Hallo?");
    await partner("Ja, am Montag.");
    await call.saved();
    expect([...server.keys()].sort((a, b) => a - b)).toEqual([2, 3]);
  });
});

describe("the learner's side of a live call", () => {
  it("opens the microphone only on request, for those who want that", async () => {
    const { call, line, partner, learner } = await stage({ turnsEnd: "button" });
    expect(line.muted).toBe(true);
    await partner("Ja?");
    call.toggleTalking();
    expect(line.muted).toBe(false);
    await learner("Ich möchte …");
    expect(call.getState().phase).toBe("hearing");
    call.toggleTalking();
    expect(line.muted).toBe(true);
    expect(call.getState().phase).toBe("thinking");
  });

  it("keeps the Done button when the learner talks over the partner", async () => {
    const { call, on } = await opened({ turnsEnd: "button" });
    on({ type: "speech", role: "partner", on: true });
    on({ type: "speech", role: "learner", on: true });
    on({ type: "speech", role: "partner", on: false });
    on({ type: "speech", role: "learner", on: false });
    expect(call.getState().phase).toBe("hearing");
    call.toggleTalking();
    expect(call.getState().phase).toBe("thinking");
  });

  it("lets nobody type before there's somebody to read it", async () => {
    const connected = Promise.withResolvers<void>();
    const told: string[] = [];
    let on: (event: LineEvent) => void = () => {};
    const call = new LiveCall({
      answer: ANSWER,
      turns: [],
      dial: async (_url, listener) => {
        on = listener;
        await connected.promise;
        return {
          mute: () => {},
          say: () => {},
          silence: () => {},
          hangUp: () => {},
          tell: (text) => void told.push(text),
        };
      },
      save: async () => {},
      dropped: () => {},
      turnsEnd: "auto",
    });
    const beginning = call.begin();
    await call.setInput("text");
    expect(call.getState()).toMatchObject({ phase: "thinking", input: "text" });
    await call.say("Hallo?");
    expect(call.getState().turns).toEqual([]);
    connected.resolve();
    await beginning;
    on({ type: "speech", role: "partner", on: true });
    on({ type: "says", text: "Guten Tag!", turn: 0 });
    on({ type: "speech", role: "partner", on: false });
    expect(call.getState().phase).toBe("listening");
    await call.say("Hallo!");
    expect(told).toEqual(["Hallo!"]);
  });

  it("can be muted, typed into and asked to repeat", async () => {
    const { call, line, told, partner, said } = await stage();
    await partner("Wie bitte?");
    call.toggleTalking();
    expect(line.muted).toBe(true);
    call.toggleTalking();
    await call.setInput("text");
    expect(line.muted).toBe(true);
    await call.say("Ich brauche einen Termin.");
    expect(told).toEqual(["learner: Ich brauche einen Termin.!"]);
    expect(said()).toEqual(["p: Wie bitte?", "l: Ich brauche einen Termin."]);
    await partner("Gern. Montag?");
    await call.repeat();
    expect(told[1]).toBe("aside: (langsamer)!");
  });
});

describe("what comes down the line", () => {
  it("reads Vapi's messages", () => {
    expect(readMessage({ type: "speech-update", status: "started", role: "user" })).toEqual({
      type: "speech",
      role: "learner",
      on: true,
    });
    expect(
      readMessage({
        type: "transcript",
        role: "assistant",
        transcriptType: "final",
        transcript: " Ja. ",
      }),
    ).toEqual({ type: "heard", role: "partner", text: "Ja.", final: true });
    expect(readMessage({ type: "assistant.speechStarted", text: "Hallo", turn: 2 })).toEqual({
      type: "says",
      text: "Hallo",
      turn: 2,
    });
    expect(readMessage({ type: "assistant.speechStarted" })).toBeNull();
    expect(readMessage({ type: "voice-input", input: "Hallo", turn: 2 })).toEqual({
      type: "plans",
      text: "Hallo",
      turn: 2,
    });
  });

  it("tells a broken call from a finished one", () => {
    expect(isBroken("call.in-progress.error-assistant-did-not-receive-customer-audio")).toBe(true);
    expect(isBroken("pipeline-error-microsoft-voice-failed")).toBe(true);
    for (const fine of [
      "assistant-said-end-call-phrase",
      "customer-ended-call",
      "silence-timed-out",
      "exceeded-max-duration",
    ]) {
      expect(isBroken(fine), fine).toBe(false);
    }
  });

  it("doesn't take a closed room for a broken line", () => {
    const daily = (type: string) => ({
      type: "daily-error",
      error: { action: "error", errorMsg: "", error: { type } },
    });
    expect(isHangUp(daily("ejected"))).toBe(true);
    expect(isHangUp(daily("connection-error"))).toBe(false);
    expect(isHangUp(null)).toBe(false);
  });

  it("joins pieces that overlap", () => {
    expect(joinSpeech("", "Ja.")).toBe("Ja.");
    expect(joinSpeech("Ich rufe an, weil", "weil meine Heizung")).toBe(
      "Ich rufe an, weil meine Heizung",
    );
    expect(joinSpeech("Das passt.", "Passt Ihnen das?")).toBe("Das passt. Passt Ihnen das?");
    expect(joinSpeech("Ja, gut.", "Ja, gut.")).toBe("Ja, gut.");
  });
});
