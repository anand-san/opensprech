import { describe, expect, it, vi } from "vite-plus/test";

import {
  Conversation,
  type ConversationOptions,
  type TurnRequest,
} from "@/client/voice/conversation.ts";
import { Ears, type EarsEvent, roomLevel } from "@/client/voice/ears.ts";
import { MicError, type MicHandlers, Recent } from "@/client/voice/mic.ts";
import { takeSentences } from "@/client/voice/speaker.ts";
import { pitchFor, quality, voiceFor } from "@/client/voice/voices.ts";
import { downsample, toWav } from "@/client/voice/wav.ts";
import type { Person, TurnEvent } from "@/shared/api.ts";
import { canReview } from "@/shared/review.ts";

const BLOCK = 0.032;
/** Plays seconds of a level into the ears and says what they noticed, and when. */
function play(ears: Ears, parts: [seconds: number, level: number][]) {
  const noticed: { event: EarsEvent; at: number }[] = [];
  let t = 0;
  for (const [seconds, level] of parts) {
    for (let i = 0; i < Math.round(seconds / BLOCK); i++) {
      t += BLOCK;
      const event = ears.hear(level * (0.9 + 0.2 * ((i * 7) % 3 === 0 ? 1 : 0)));
      if (event) noticed.push({ event, at: Math.round(t * 10) / 10 });
    }
  }
  return noticed;
}
const ears = (patience = 1) => new Ears({ patience, blockSeconds: BLOCK });

describe("what the microphone picked up on a call", () => {
  it("keeps half a minute, and nothing while it's off", async () => {
    vi.useFakeTimers();
    const recent = new Recent(16_000);
    const pass = (seconds: number, level: number) => {
      for (let i = 0; i < seconds * 10; i++) {
        vi.advanceTimersByTime(100);
        recent.add(new Float32Array(1600).fill(level));
      }
    };
    const levels = async (wav: Blob | null) => {
      const samples = new Int16Array(await wav!.slice(44).arrayBuffer());
      return { seconds: samples.length / 16_000, all: new Set(samples) };
    };
    const start = Date.now();
    expect(recent.between(0, Date.now())).toBeNull();
    pass(2, 0.5);
    recent.paused = true;
    pass(2, 0.25);
    recent.paused = false;
    pass(2, 0.5);
    const kept = await levels(recent.between(start, Date.now()));
    expect(kept.seconds).toBeCloseTo(4, 1);
    expect(kept.all.size).toBe(1);
    expect((await levels(recent.between(start + 5000, Date.now()))).seconds).toBeCloseTo(1, 0);
    expect(recent.between(start + 2050, start + 3950)).toBeNull();
    pass(60, 0.5);
    expect((await levels(recent.between(0, Date.now()))).seconds).toBeCloseTo(28, 0);
    vi.useRealTimers();
  });
});

describe("how loud the room is", () => {
  const room = (...voices: number[]) => roomLevel(voices.map((v) => ({ all: v * 2, voices: v })));
  it("hears talk, however faint, but no quiet room, no cough and no fan", () => {
    expect(room()).toBe(0);
    expect(room(0.0002, 0.0003, 0.0002, 0.0004, 0.0003)).toBe(0);
    expect(room(0.0001, 0.09, 0.05, 0.0001, 0.0001, 0.0001, 0.0001, 0.0001)).toBe(0);
    expect(room(0.01, 0.011, 0.0105, 0.0095, 0.01, 0.011)).toBe(0);
    expect(room(0.003, 0.002, 0.004, 0.002, 0.003, 0.0015)).toBeCloseTo(0.0052, 3);
    // Somebody at the next table, pauses included
    expect(room(0.02, 0.001, 0.02, 0.001, 0.02, 0.001, 0.02, 0.001)).toBeCloseTo(0.04);
    // A full restaurant is as steady as a fan, only louder
    expect(room(0.03, 0.031, 0.032, 0.03, 0.029, 0.03)).toBeGreaterThan(0.05);
  });
});

describe("hearing a turn", () => {
  it("starts with speech and ends after the silence it was told to wait for", () => {
    const heard = play(ears(1), [
      [1, 0.004],
      [2, 0.08],
      [2, 0.004],
    ]);
    expect(heard.map((h) => h.event)).toEqual(["start", "end"]);
    expect(heard[1]!.at).toBeCloseTo(4, 0);
  });

  it("waits through a pause to think", () => {
    const pause: [number, number][] = [
      [0.5, 0.004],
      [1, 0.08],
      [1.4, 0.004],
      [1, 0.08],
      [3, 0.004],
    ];
    expect(play(ears(2), pause).map((h) => h.event)).toEqual(["start", "end"]);
    expect(play(ears(0.9), pause).map((h) => h.event)).toEqual(["start", "end", "start", "end"]);
  });

  it("ignores clicks and a noisy room", () => {
    expect(
      play(ears(), [
        [1, 0.003],
        [0.06, 0.3],
        [1, 0.003],
      ]),
    ).toEqual([]);
    expect(play(ears(), [[8, 0.011]])).toEqual([]);
    // Speech over a fan is still speech
    expect(
      play(ears(), [
        [4, 0.011],
        [1.5, 0.09],
        [2, 0.011],
      ]).map((h) => h.event),
    ).toEqual(["start", "end"]);
  });
});

describe("cutting speech into sentences", () => {
  it("says finished sentences and keeps the rest", () => {
    expect(takeSentences("Guten Tag. Was kann ich", false)).toEqual([
      ["Guten Tag."],
      "Was kann ich",
    ]);
    expect(takeSentences("Guten Tag.", false)).toEqual([[], "Guten Tag."]);
    expect(takeSentences("Guten Tag.", true)).toEqual([["Guten Tag."], ""]);
    expect(takeSentences("Ja! Und Sie? Gut", true)[0]).toEqual(["Ja!", "Und Sie?", "Gut"]);
  });

  it("doesn't stop at dates and abbreviations", () => {
    expect(takeSentences("Am 8. Mai um zehn. Passt das? ", false)[0]).toEqual([
      "Am 8. Mai um zehn.",
    ]);
    expect(takeSentences("Ich bin Dr. Klein. Hallo.", true)[0]).toEqual([
      "Ich bin Dr. Klein.",
      "Hallo.",
    ]);
    expect(takeSentences("Ich bin Dr. Kl", false)).toEqual([[], "Ich bin Dr. Kl"]);
  });
});

describe("choosing a voice", () => {
  const voice = (name: string) => ({ name, voiceURI: name });
  const mac = [
    "Anna",
    "Eddy (Deutsch)",
    "Grandpa (Deutsch)",
    "Markus (Enhanced)",
    "Petra (Premium)",
  ].map(voice);

  it("takes the best one of the right gender, always the same", () => {
    expect(voiceFor(mac, { gender: "male", seed: 5 })?.name).toBe("Markus (Enhanced)");
    expect(voiceFor(mac, { gender: "female", seed: 9 })?.name).toBe("Petra (Premium)");
    expect(voiceFor([], { gender: "female", seed: 9 })).toBeUndefined();
    expect(quality(voice("Microsoft Katja Online (Natural)"))).toBeGreaterThan(
      quality(voice("Google Deutsch")),
    );
  });

  it("shifts the pitch when only the other gender is there", () => {
    const anna = voice("Anna");
    expect(voiceFor([anna], { gender: "male", seed: 1 })).toBe(anna);
    expect(pitchFor({ gender: "male", age: 40, seed: 3 }, anna)).toBeLessThan(0.8);
    expect(pitchFor({ gender: "female", age: 40, seed: 3 }, anna)).toBe(1);
  });
});

describe("sound files", () => {
  it("writes a 16 kHz WAV", async () => {
    const samples = downsample(new Float32Array(48_000).fill(0.5), 48_000);
    expect(samples).toHaveLength(16_000);
    expect(samples[100]).toBeCloseTo(0.5);
    const bytes = new DataView(await toWav(samples).arrayBuffer());
    expect(bytes.byteLength).toBe(44 + 32_000);
    expect(bytes.getUint32(24, true)).toBe(16_000);
    expect(bytes.getInt16(44, true)).toBeCloseTo(0.5 * 0x7fff, -1);
  });
});

const PERSON: Person = {
  name: "Frau Klein",
  role: "Sachbearbeiterin",
  gender: "female",
  age: 50,
  mood: "ernst",
  seed: 1,
};

/** A conversation with a scripted other side, a silent speaker and a microphone made of buttons. */
function stage(script: TurnEvent[][], options: Partial<ConversationOptions> = {}) {
  const sent: TurnRequest[] = [];
  const said: string[] = [];
  let handlers: MicHandlers | undefined;
  const mic = {
    patience: 1,
    mode: "off",
    closed: false,
    listen: () => void (mic.mode = "auto"),
    hold: () => {
      mic.mode = "held";
      handlers?.onStart?.();
    },
    release: () => {
      mic.mode = "off";
      hear();
    },
    yourTurn: () => {},
    pause: () => void (mic.mode = "off"),
    close: () => void (mic.closed = true),
  };
  const hear = (more = false, thinking = 1.2) =>
    handlers?.onTurn({ wav: new Blob(["x"]), thinking, more });
  const talk = new Conversation({
    person: PERSON,
    turns: [],
    send: async function* (input) {
      sent.push(input);
      yield* script.shift() ?? [];
    },
    openMic: async (h) => {
      handlers = h;
      return mic;
    },
    speaker: {
      rate: 1,
      canSpeak: true,
      wake: async () => ({ german: true }),
      say: async (text) => void said.push(text),
      stop: () => {},
    },
    turnsEnd: "auto",
    patience: 1,
    nudgeAfter: null,
    ...options,
  });
  return { talk, sent, said, mic, hear, start: () => handlers?.onStart?.() };
}
const reply = (text: string, ended = false): TurnEvent[] => [
  ...text.split(/(?<= )/).map((t) => ({ type: "delta" as const, text: t })),
  { type: "done", ended },
];
const settle = () => new Promise((resolve) => setTimeout(resolve, 5));

describe("a conversation", () => {
  it("can be reviewed after three learner words, even across turns", () => {
    const turns = [
      { position: 0, role: "partner", text: "Wie geht es Ihnen?" },
      { position: 1, role: "learner", text: "Gut, danke …" },
    ] as const;
    expect(canReview([])).toBe(false);
    expect(canReview([...turns])).toBe(false);
    expect(canReview([...turns, { position: 2, role: "learner", text: "Und?" }])).toBe(true);
    expect(canReview([{ position: 0, role: "learner", text: "Ja,das passt." }])).toBe(true);
  });

  it("starts in writing without dialing or speaking and lets the learner turn replies on", async () => {
    const dial = vi.fn();
    const openMic = vi.fn();
    const { talk, said } = stage([reply("Hallo?"), reply("Ja."), reply("Gut.")], { openMic });
    await talk.begin("text", dial);
    await talk.repeat();
    expect(openMic).not.toHaveBeenCalled();
    expect(dial).not.toHaveBeenCalled();
    expect(talk.getState()).toMatchObject({ sound: "silent", audible: true });
    expect(said).toEqual([]);
    talk.setReplies(true);
    await talk.say("Guten Tag.");
    talk.setReplies(false);
    await talk.say("Danke.");
    expect(said).toEqual(["Ja."]);
  });

  it("keeps the sound setting when switching to typing during a spoken conversation", async () => {
    const dial = vi.fn();
    const { talk, said } = stage([reply("Hallo?"), reply("Ja.")]);
    await talk.begin("voice", dial);
    expect(dial).toHaveBeenCalledOnce();
    await talk.setInput("text");
    await talk.say("Hallo.");
    expect(said).toEqual(["Hallo?", "Ja."]);
    talk.setReplies(false);
    await talk.setInput("voice");
    await talk.setInput("text");
    expect(talk.getState().sound).toBe("silent");
  });

  it("goes back and forth and ends with a goodbye", async () => {
    const { talk, sent, said, mic, hear, start } = stage([
      reply("Guten Tag. Was kann ich für Sie tun?"),
      [
        { type: "heard", text: "Ich brauche einen Termin." },
        ...reply("Gern. Auf Wiedersehen!", true),
      ],
    ]);
    await talk.begin("voice");
    expect(said).toEqual(["Guten Tag.", "Was kann ich für Sie tun?"]);
    expect(talk.getState().phase).toBe("listening");
    expect(mic.mode).toBe("auto");
    start();
    expect(talk.getState().phase).toBe("hearing");
    hear();
    await settle();
    expect(sent.map((s) => s.kind)).toEqual(["start", "sound"]);
    expect(talk.getState().turns.map((t) => t.role)).toEqual(["partner", "learner", "partner"]);
    expect(talk.getState().phase).toBe("over");
    expect(mic.closed).toBe(true);
  });

  it("waits for the last submission on hang-up and stays quiet", async () => {
    const upload = Promise.withResolvers<void>();
    let saved = false;
    const { talk, hear, said, start } = stage([], {
      turns: [{ position: 0, role: "partner", text: "Hallo?" }],
      send: async function* () {
        await upload.promise;
        saved = true;
        yield { type: "heard", text: "Ich brauche Hilfe." };
        yield* reply("Ja. Was ist los?");
      },
    });
    await talk.begin("voice");
    hear();
    talk.end();
    const finished = talk.saved().then(() => saved);
    await settle();
    upload.resolve();
    expect(await finished).toBe(true);
    start();
    expect(said).toEqual(["Hallo?"]);
    expect(talk.getState().phase).toBe("over");
  });

  it("waits for a long answer even if only the first part was sent", async () => {
    let saved = false;
    const { talk, hear } = stage([], {
      turns: [{ position: 0, role: "partner", text: "Wann?" }],
      send: async function* () {
        await settle();
        saved = true;
        yield { type: "heard", text: "Am Montag." };
      },
    });
    await talk.begin("voice");
    hear(true);
    talk.end();
    await talk.saved();
    expect(saved).toBe(true);
    expect(talk.getState().phase).toBe("over");
  });

  it("can retry a failed submission after hang-up without speaking", async () => {
    let offline = true;
    const { talk, said } = stage([], {
      turns: [{ position: 0, role: "partner", text: "Wann?" }],
      send: async function* (input) {
        expect(input).toMatchObject({ kind: "text", text: "Am Montag bitte." });
        if (offline) throw new Error("offline");
        yield { type: "heard", text: "Am Montag bitte." };
        yield* reply("Gut.");
      },
    });
    await talk.begin("text");
    const sending = talk.say("Am Montag bitte.");
    talk.end();
    await sending;
    await expect(talk.saved()).rejects.toThrow("offline");
    offline = false;
    await talk.saved();
    expect(said).toEqual([]);
    expect(talk.getState().phase).toBe("over");
  });

  it("tells the server when it sends the same answer again after hang-up", async () => {
    const sent: { id: string; again: boolean }[] = [];
    const { talk } = stage([], {
      turns: [{ position: 0, role: "partner", text: "Was möchten Sie?" }],
      send: async function* (_input, { id, again }) {
        sent.push({ id, again });
        // It arrived, but the way back broke
        if (!again) throw new Error("connection lost");
        yield { type: "heard", text: "Ich möchte eine Tasse Kaffee." };
      },
    });
    await talk.begin("text");
    const sending = talk.say("Ich möchte eine Tasse Kaffee.");
    talk.end();
    await sending;
    await talk.saved();
    expect(sent).toEqual([
      { id: expect.any(String), again: false },
      { id: sent[0]!.id, again: true },
    ]);
  });

  it("lets go of an answer the server won't ever take", async () => {
    const { talk } = stage([], {
      turns: [{ position: 0, role: "partner", text: "Wann?" }],
      // oxlint-disable-next-line require-yield
      send: async function* () {
        throw new Error("too long");
      },
      refused: () => true,
    });
    await talk.begin("text");
    const sending = talk.say("Am Montag bitte.");
    talk.end();
    await sending;
    await expect(talk.saved()).resolves.toBeUndefined();
  });

  it("goes on by typing when nobody can listen any more today", async () => {
    let calls = 0;
    const { talk, hear, mic } = stage([], {
      async *send(input) {
        if (input.kind === "sound") throw new Error("used up");
        yield { type: "delta", text: calls++ ? "Gern." : "Guten Tag!" };
        yield { type: "done", ended: false };
      },
      failed: () => "Typing still works.",
      deaf: () => true,
    });
    await talk.begin("voice");
    hear();
    await settle();
    expect(talk.getState()).toMatchObject({
      phase: "listening",
      input: "text",
      notice: "Typing still works.",
    });
    expect(mic.mode).toBe("off");
    await talk.say("Einen Kaffee, bitte.");
    expect(talk.getState().turns.map((t) => t.text)).toEqual([
      "Guten Tag!",
      "Einen Kaffee, bitte.",
      "Gern.",
    ]);
  });

  it("asks again when nothing was understood", async () => {
    const { talk, hear } = stage([
      reply("Hallo?"),
      [
        { type: "heard", text: "" },
        { type: "done", ended: false },
      ],
    ]);
    await talk.begin("voice");
    hear();
    await settle();
    expect(talk.getState()).toMatchObject({ phase: "listening", turns: [{ role: "partner" }] });
    expect(talk.getState().notice).toContain("didn't catch");
  });

  it("accepts a reply when the last part of a long answer was silent", async () => {
    const { talk, hear } = stage([
      reply("Bitte."),
      [{ type: "heard", text: "Ich brauche Hilfe." }],
      [{ type: "heard", text: "" }, ...reply("Gern.")],
    ]);
    await talk.begin("voice");
    hear(true);
    hear();
    await settle();
    expect(talk.getState().turns.map((t) => t.text)).toEqual([
      "Bitte.",
      "Ich brauche Hilfe.",
      "Gern.",
    ]);
    expect(talk.getState().notice).toBeNull();
  });

  it("doesn't lose a part of a long answer to a bad connection", async () => {
    vi.useFakeTimers();
    const tries: { id: string; again: boolean; kind: string; more: unknown }[] = [];
    let offline = 2;
    const { talk, hear } = stage([], {
      turns: [{ position: 0, role: "partner", text: "Bitte." }],
      send: async function* (input, { id, again }) {
        tries.push({ id, again, kind: input.kind, more: input.kind === "sound" && input.more });
        if (offline-- > 0) throw new Error("offline");
        const parts = new Set(tries.map((t) => t.id));
        yield { type: "heard", text: parts.size === 1 ? "Erstens." : "Zweitens." };
        yield* tries.at(-1)!.more ? [] : reply("Danke.");
      },
    });
    await talk.begin("voice");
    hear(true);
    await vi.advanceTimersByTimeAsync(10);
    expect(talk.getState().notice).toContain("kept");
    hear();
    await vi.advanceTimersByTimeAsync(5000);
    expect(talk.getState().turns.map((t) => t.text)).toEqual([
      "Bitte.",
      "Erstens.",
      "Zweitens.",
      "Danke.",
    ]);
    expect(talk.getState()).toMatchObject({ phase: "listening", notice: null });
    // The first part three times under one name, then the second
    expect(tries.map((t) => t.again)).toEqual([false, true, true, false]);
    expect(new Set(tries.slice(0, 3).map((t) => t.id)).size).toBe(1);
    vi.useRealTimers();
  });

  it("sends a spoken answer again by itself, and keeps it when nothing helps", async () => {
    vi.useFakeTimers();
    let offline = true;
    const kinds: string[] = [];
    const { talk, hear } = stage([], {
      turns: [{ position: 0, role: "partner", text: "Wann?" }],
      send: async function* (input) {
        kinds.push(input.kind);
        if (offline) throw new Error("offline");
        if (input.kind === "sound") yield { type: "heard", text: "Am Montag." };
        else yield* reply("Gut.");
      },
    });
    await talk.begin("voice");
    hear();
    await vi.advanceTimersByTimeAsync(10_000);
    expect(talk.getState()).toMatchObject({ phase: "listening" });
    expect(talk.getState().notice).toContain("kept");
    offline = false;
    hear();
    await vi.advanceTimersByTimeAsync(10_000);
    expect(talk.getState().turns.map((t) => t.text)).toEqual(["Wann?", "Am Montag.", "Am Montag."]);
    // Once the way is clear, the reply is asked for on its own
    offline = true;
    hear();
    await vi.advanceTimersByTimeAsync(500);
    offline = false;
    await vi.advanceTimersByTimeAsync(5000);
    expect(kinds.at(-1)).toBe("start");
    expect(talk.getState().turns.at(-1)).toMatchObject({ role: "partner", text: "Gut." });
    expect(talk.getState().notice).toBeNull();
    vi.useRealTimers();
  });

  it("asks for the reply it missed when a typed answer had arrived after all", async () => {
    const sent: { kind: string; id: string; again: boolean }[] = [];
    let broken = true;
    const { talk } = stage([], {
      turns: [{ position: 0, role: "partner", text: "Wann?" }],
      send: async function* (input, { id, again }) {
        sent.push({ kind: input.kind, id, again });
        if (broken) throw new Error("connection lost");
        if (input.kind === "text") {
          yield { type: "heard", text: input.text };
          yield { type: "done", ended: false };
        } else yield* reply("Um acht.");
      },
    });
    await talk.begin("text");
    await talk.say("Am Montag.");
    expect(talk.getState().unsent).toBe("Am Montag.");
    broken = false;
    await talk.say("Am Montag.");
    expect(sent).toMatchObject([
      { kind: "text", again: false },
      { kind: "text", again: true, id: sent[0]!.id },
      { kind: "start" },
    ]);
    expect(talk.getState().turns.map((t) => t.text)).toEqual(["Wann?", "Am Montag.", "Um acht."]);
  });

  it("says so when a limit is reached, and lets them leave with a review", async () => {
    vi.useFakeTimers();
    let limit = true;
    const { talk, hear } = stage([], {
      turns: [{ position: 0, role: "partner", text: "Wann?" }],
      send: async function* (input) {
        if (limit) throw new Error("429");
        if (input.kind === "sound") yield { type: "heard", text: "Am Montag." };
      },
      limited: () => true,
      failed: () => "Too many requests.",
    });
    await talk.begin("voice");
    hear();
    await vi.advanceTimersByTimeAsync(100);
    expect(talk.getState()).toMatchObject({ phase: "listening", notice: "Too many requests." });
    await expect(talk.saved()).rejects.toThrow("429");
    limit = false;
    await talk.saved();
    vi.useRealTimers();
  });

  it("sends every waiting answer once, also when two things ask for it", async () => {
    let offline = true;
    const sent: string[] = [];
    const { talk, hear } = stage([], {
      turns: [{ position: 0, role: "partner", text: "Erzählen Sie!" }],
      send: async function* (input) {
        await new Promise((done) => setTimeout(done, 5));
        if (offline) throw new Error("offline");
        if (input.kind !== "sound") return;
        sent.push(`Teil ${input.thinking}`);
        yield { type: "heard", text: `Teil ${input.thinking}` };
      },
    });
    await talk.begin("voice");
    hear(true, 1);
    hear(true, 2);
    await expect(talk.saved()).rejects.toThrow("offline");
    offline = false;
    await Promise.all([talk.saved(), talk.saved()]);
    expect(sent).toEqual(["Teil 1", "Teil 2"]);
    expect(talk.getState().turns.map((turn) => turn.text)).toEqual([
      "Erzählen Sie!",
      "Teil 1",
      "Teil 2",
    ]);
  });

  it("shows a typed answer after the spoken ones it waited for", async () => {
    let offline = true;
    const { talk, hear } = stage([], {
      turns: [{ position: 0, role: "partner", text: "Erzählen Sie!" }],
      send: async function* (input) {
        if (offline) throw new Error("offline");
        if (input.kind === "text") yield* reply("Schön.");
        else yield { type: "heard", text: "Ich wohne in Köln." };
      },
    });
    await talk.begin("voice");
    hear(true);
    await expect(talk.saved()).rejects.toThrow("offline");
    offline = false;
    await talk.say("Seit zwei Jahren.");
    expect(talk.getState().turns.map((turn) => turn.text)).toEqual([
      "Erzählen Sie!",
      "Ich wohne in Köln.",
      "Seit zwei Jahren.",
      "Schön.",
    ]);
  });

  it("isn't held up by a nudge that never got through", async () => {
    vi.useFakeTimers();
    let offline = true;
    const { talk, hear } = stage([], {
      turns: [{ position: 0, role: "partner", text: "Wann?" }],
      send: async function* (input) {
        if (offline) throw new Error("offline");
        if (input.kind === "sound") yield { type: "heard", text: "Am Montag." };
      },
      nudgeAfter: 5,
    });
    await talk.begin("voice");
    hear();
    await vi.advanceTimersByTimeAsync(10_000);
    talk.end();
    offline = false;
    const saved = talk.saved();
    await vi.advanceTimersByTimeAsync(5000);
    await expect(saved).resolves.toBeUndefined();
    vi.useRealTimers();
  });

  it("keeps the parts of a long answer in order", async () => {
    const { talk, sent, hear } = stage([
      reply("Bitte."),
      [
        { type: "heard", text: "Erstens." },
        { type: "done", ended: false },
      ],
      [{ type: "heard", text: "Zweitens." }, ...reply("Danke.")],
    ]);
    await talk.begin("voice");
    hear(true);
    hear();
    await settle();
    expect(sent.map((s) => s.kind === "sound" && s.more)).toEqual([false, true, false]);
    expect(talk.getState().turns.map((t) => t.text)).toEqual([
      "Bitte.",
      "Erstens.",
      "Zweitens.",
      "Danke.",
    ]);
  });

  it("gives a typed sentence back when it couldn't be sent", async () => {
    let offline = true;
    const { talk } = stage([], {
      turns: [{ position: 0, role: "partner", text: "Wann?" }],
      send: async function* () {
        if (offline) throw new Error("offline");
        yield* reply("Gut.");
      },
    });
    await talk.begin("text");
    await talk.say("Am Montag.");
    expect(talk.getState()).toMatchObject({
      phase: "listening",
      unsent: "Am Montag.",
      turns: [{ text: "Wann?" }],
    });
    expect(talk.getState().notice).toBeTruthy();
    offline = false;
    await talk.say("Am Montag.");
    expect(talk.getState()).toMatchObject({ unsent: "", notice: null });
    expect(talk.getState().turns.map((t) => t.text)).toEqual(["Wann?", "Am Montag.", "Gut."]);
  });

  it("falls back to typing without a microphone, and says when the line drops", async () => {
    const dial = vi.fn();
    const { talk, said } = stage([reply("Hallo?"), [{ type: "error", message: "Try again." }]], {
      openMic: async () => {
        throw new MicError("denied");
      },
    });
    await talk.begin("voice", dial);
    expect(talk.getState()).toMatchObject({ input: "text", micProblem: "denied", sound: "silent" });
    expect(dial).not.toHaveBeenCalled();
    expect(said).toEqual([]);
    await talk.say("Guten Tag");
    expect(talk.getState()).toMatchObject({ phase: "listening", notice: "Try again." });
  });

  it("waits for the button when turns end by hand", async () => {
    const { talk, sent, mic } = stage([reply("Hallo?"), reply("Ja.")], { turnsEnd: "button" });
    await talk.begin("voice");
    expect(mic.mode).toBe("off");
    talk.toggleTalking();
    expect(talk.getState().phase).toBe("hearing");
    talk.toggleTalking();
    await settle();
    expect(sent).toHaveLength(2);
  });

  it("finishes a held turn when switching to hands-free", async () => {
    const { talk, sent, mic } = stage([reply("Hallo?"), reply("Ja.")], { turnsEnd: "button" });
    await talk.begin("voice");
    talk.toggleTalking();
    expect(mic.mode).toBe("held");
    talk.turnsEnd = "auto";
    await settle();
    expect(sent).toHaveLength(2);
    expect(mic.mode).toBe("auto");
    expect(talk.getState().phase).toBe("listening");
  });

  it("asks twice into the silence, then lets you think", async () => {
    const { talk, sent } = stage([reply("Hallo?"), reply("Sind Sie da?"), reply("Hallo?")], {
      nudgeAfter: 0.005,
    });
    await talk.begin("voice");
    await new Promise((resolve) => setTimeout(resolve, 80));
    expect(sent.map((s) => s.kind)).toEqual(["start", "silence", "silence"]);
    talk.close();
  });

  it("picks up in writing without reading the last line aloud", async () => {
    const { talk, sent, said } = stage([], {
      turns: [{ position: 0, role: "partner", text: "Guten Tag." }],
    });
    await talk.begin("text");
    expect(said).toEqual([]);
    expect(sent).toEqual([]);
  });
});
