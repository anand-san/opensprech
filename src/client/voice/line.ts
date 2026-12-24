/**
 * The line of a live call: joins a call the server started (Vapi) and turns
 * its messages into a few plain events. Nothing here knows about turns or the
 * screen; live-call.ts does.
 */
import type { Turn } from "@/shared/api.ts";

export type LineEvent =
  /** Somebody starts or stops speaking. */
  | { type: "speech"; role: Turn["role"]; on: boolean }
  /** What was understood. Not final: it may still change. */
  | { type: "heard"; role: Turn["role"]; text: string; final: boolean }
  /** What they're saying, as it was written, the moment they start. `turn` tells sentences of one answer from the next answer. */
  | { type: "says"; text: string; turn: number }
  /** What goes to their voice next, a second before it's heard. It may still be dropped. */
  | { type: "plans"; text: string; turn: number }
  /** They stopped because you spoke. */
  | { type: "interrupted" }
  /** How loud they are, 0 to 1. */
  | { type: "loudness"; level: number }
  /** It's over. dropped: not because anybody hung up. */
  | { type: "over"; dropped: boolean };

export interface Line {
  mute(on: boolean): void;
  /** Tells the character something: typed by the learner, or an aside nobody said. */
  tell(text: string, as: "learner" | "aside", answer: boolean): void;
  /** Has the character say exactly this, now. instead: in place of what they're saying. */
  say(text: string, instead?: boolean): void;
  /** They go on speaking, but nobody hears it. */
  silence(on: boolean): void;
  hangUp(): void;
}

export type Dial = (url: string, on: (event: LineEvent) => void) => Promise<Line>;

/** Longer than this and somebody would think it's broken. */
const JOIN_SECONDS = 15;

/** Vapi's messages, as far as they matter here. */
type Message =
  | { type: "speech-update"; status: "started" | "stopped"; role: "assistant" | "user" }
  | {
      type: "transcript";
      role: "assistant" | "user";
      transcriptType: "partial" | "final";
      transcript: string;
    }
  | { type: "assistant.speechStarted"; text?: string; turn?: number }
  | { type: "voice-input"; input?: string; turn?: number }
  | { type: "user-interrupted" }
  | { type: "status-update"; status: string; endedReason?: string };

const roleOf = (role: "assistant" | "user"): Turn["role"] =>
  role === "user" ? "learner" : "partner";

/** Vapi's reasons for ending a call that mean something broke, like "pipeline-error-…". */
export const isBroken = (reason: string) => /error|fail|did-not|unavailable/i.test(reason);

/** Vapi closes the room when a call is over, which Daily reports as an error. */
export const isHangUp = (error: unknown) =>
  (error as { error?: { error?: { type?: string } } } | null)?.error?.error?.type === "ejected";

/** What a message means. null: nothing for us. */
export function readMessage(message: Message): LineEvent | null {
  switch (message.type) {
    case "speech-update":
      return {
        type: "speech",
        role: roleOf(message.role),
        on: message.status === "started",
      };
    case "transcript":
      return message.transcript.trim()
        ? {
            type: "heard",
            role: roleOf(message.role),
            text: message.transcript.trim(),
            final: message.transcriptType === "final",
          }
        : null;
    case "assistant.speechStarted":
      return message.text?.trim()
        ? { type: "says", text: message.text.trim(), turn: message.turn ?? 0 }
        : null;
    case "voice-input":
      return message.input ? { type: "plans", text: message.input, turn: message.turn ?? 0 } : null;
    case "user-interrupted":
      return { type: "interrupted" };
    default:
      return null;
  }
}

/** Vapi's own line fetches this once a call starts. The version is its package's, which a test compares. */
export const LINE_PROGRAM =
  "https://c.daily.co/call-machine/versioned/0.94.0/static/call-machine-object-bundle.js";

/** Not part of the app's own code: it's as big as all the rest. */
export const loadLine = () => import("@vapi-ai/web");

/** Everything a call needs, while there's still something to read. Half a megabyte is seconds on a train. */
export function warmLine() {
  void loadLine().catch(() => {});
  if (document.head.querySelector("link[data-line]")) return;
  const program = Object.assign(document.createElement("link"), {
    rel: "preload",
    as: "script",
    href: LINE_PROGRAM,
  });
  const room = Object.assign(document.createElement("link"), {
    rel: "preconnect",
    href: "https://gs.daily.co",
    crossOrigin: "anonymous",
  });
  for (const link of [program, room]) {
    link.dataset["line"] = "";
    document.head.append(link);
  }
}

/** Joins the call with a microphone that's already open, so nobody is asked twice. */
export const dialVapi =
  (microphone: MediaStreamTrack): Dial =>
  async (url, on) => {
    const module = await loadLine();
    // A CommonJS package: depending on the bundler the class sits one level deeper
    const Vapi =
      (module.default as unknown as { default?: typeof module.default }).default ?? module.default;
    const call = new Vapi("", undefined, { avoidEval: true }, { audioSource: microphone });

    let over = false;
    let reason = "";
    const end = (dropped: boolean) => {
      if (over) return;
      over = true;
      on({ type: "over", dropped });
    };
    call.on("message", (message: Message) => {
      if (over) return;
      if (message.type === "status-update") {
        if (message.status === "ended") reason = message.endedReason ?? "";
        return;
      }
      const event = readMessage(message);
      if (event) on(event);
    });
    call.on("volume-level", (level) => on({ type: "loudness", level }));
    call.on("call-end", () => end(isBroken(reason)));
    call.on("error", (error: unknown) => {
      const hungUp = isHangUp(error);
      if (!hungUp) console.warn("Live call", error);
      // "call-end" may still say why
      setTimeout(() => end(isBroken(reason) || (reason === "" && !hungUp)), 1500);
    });

    // Joining opens it. Until somebody says so, there's nothing to hear
    microphone.enabled = false;
    const joined = call.reconnect(
      { webCallUrl: url },
      // It took parts of quiet, halting speech for noise. The browser's own stays on
      { clientSideNoiseCancellationEnabled: false },
    );
    const late = new Promise<never>((_, reject) => {
      setTimeout(() => reject(new Error("The call didn't connect")), JOIN_SECONDS * 1000);
    });
    try {
      await Promise.race([joined, late]);
    } catch (error) {
      over = true;
      joined.catch(() => {});
      void call.stop();
      throw error;
    }
    return {
      mute: (muted) => {
        microphone.enabled = !muted;
        if (!over) call.setMuted(muted);
      },
      tell: (text, as, answer) => {
        if (over) return;
        call.send({
          type: "add-message",
          message: { role: as === "learner" ? "user" : "system", content: text },
          triggerResponseEnabled: answer,
        });
      },
      say: (text, instead = false) => {
        if (!over) call.say(text, false, instead, instead);
      },
      // Not its volume: iPhones don't let a page change that
      silence: (on) => {
        const player = call.getAudioPlayer();
        if (player) player.muted = on;
      },
      hangUp: () => {
        const running = !over;
        over = true;
        try {
          if (running) call.end();
          else void call.stop();
        } catch {
          // The room was gone already
          void call.stop();
        }
      },
    };
  };
