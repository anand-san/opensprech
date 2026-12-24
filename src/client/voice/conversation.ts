/**
 * Runs one conversation: whose turn it is, what gets sent, what gets said.
 * Knows nothing about React or the network, so it can be tested as it is.
 */
import type { Person, Turn, TurnEvent } from "@/shared/api.ts";

import { type Heard, MicError, type MicHandlers, type MicProblem } from "./mic.ts";
import { type SpeakerPerson, takeSentences } from "./speaker.ts";

export type Phase =
  /** Not started, or paused by a reload. */
  | "ready"
  /** Waiting for them: sound is being understood, or an answer is being written. */
  | "thinking"
  | "speaking"
  /** Your turn, and nothing said yet. */
  | "listening"
  /** You're talking. */
  | "hearing"
  | "over";

export type TurnRequest =
  | { kind: "start" }
  | { kind: "silence" }
  | { kind: "text"; text: string; more?: boolean }
  | { kind: "sound"; wav: Blob; thinking: number | null; more: boolean };

export interface ConversationState {
  phase: Phase;
  turns: Turn[];
  /** What they're saying right now, as it arrives. */
  live: string;
  /** What you're saying right now, as far as it was understood. Only on a live call. */
  saying: string;
  input: "voice" | "text";
  /** Something to tell the learner: a dropped line, or that nothing was heard. */
  notice: string | null;
  micProblem: MicProblem | null;
  /** false when this device has no German voice. */
  audible: boolean;
  /** call: a live call with a natural voice. device: turn by turn, with this device's own. */
  sound: "call" | "device" | "silent";
  muted: boolean;
  /** Typed, but it never got there: back into the box with it. */
  unsent: string;
}

/** What the screen needs from a conversation, whichever way it runs. */
export interface Talking {
  getState: () => ConversationState;
  subscribe: (listener: () => void) => () => void;
  /** Call from a click: browsers want one before sound and microphone. */
  begin(input: "voice" | "text", dial?: () => Promise<void>): Promise<void>;
  say(text: string): Promise<void>;
  setInput(input: "voice" | "text"): Promise<void>;
  /** "Wie bitte?" without having to say it. */
  repeat(): Promise<void>;
  /** "Not what I said": they forget the learner's last line, and ask for it again. Only on a live call. */
  misheard?(): Promise<void>;
  /** The learner is reading or asking for help: that isn't silence. */
  waitAgain(): void;
  toggleTalking(): void;
  interrupt(): void;
  /** Resolves when the server knows everything said so far. */
  saved(): Promise<void>;
  patience: number;
  turnsEnd: "auto" | "button";
  /** Leaves the conversation: nothing more is heard or said. */
  end(): void;
  close(): void;
}

export interface MicLike {
  patience: number;
  listen(): void;
  hold(): void;
  release(): void;
  yourTurn(): void;
  pause(): void;
  close(): void;
}

export interface SpeakerLike {
  rate: number;
  readonly canSpeak: boolean;
  wake(): Promise<{ german: boolean }>;
  say(text: string, person: SpeakerPerson): Promise<void>;
  stop(): void;
}

export interface ConversationOptions {
  person: Person;
  turns: Turn[];
  /** `again`: it may have arrived already. By its `id` the server can tell, and won't write it down twice. */
  send: (
    input: TurnRequest,
    options: { signal: AbortSignal; id: string; again: boolean },
  ) => AsyncIterable<TurnEvent>;
  openMic: (handlers: MicHandlers, patience: number) => Promise<MicLike>;
  speaker: SpeakerLike;
  onLevel?: (level: number) => void;
  /** auto: a turn ends with silence. button: it ends when the learner says so. */
  turnsEnd: "auto" | "button";
  patience: number;
  /** How long somebody waits before asking "Hallo?". null: never. */
  nudgeAfter: number | null;
  /** What to say when a request fails without a message. */
  failed?: (error: unknown) => string;
  /** Whether trying again can't help: too long, or the conversation is over. */
  refused?: (error: unknown) => boolean;
  /** Whether the server is there, but not for this right now: too many requests, signed out. */
  limited?: (error: unknown) => boolean;
  /** Whether speaking is over for today, and only typing is left. */
  deaf?: (error: unknown) => boolean;
}

const MAX_NUDGES = 2;
/** Seconds between tries when an answer doesn't get through. */
const TRY_AGAIN = [1, 3];
const KEPT = "The connection is bad. What you said is kept, and we'll send it again.";

/** Something for the server, until it has confirmed it. */
interface Sending {
  id: string;
  input: TurnRequest;
  tried: boolean;
}
const sending = (input: TurnRequest): Sending => ({ id: crypto.randomUUID(), input, tried: false });

export class Conversation implements Talking {
  private state: ConversationState;
  private listeners = new Set<() => void>();
  private mic: MicLike | null = null;
  private busy = false;
  private closed = false;
  private skipped = false;
  private nudges = 0;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private pending: Promise<void> = Promise.resolve();
  /** In the order it was said. */
  private unsaved: Sending[] = [];
  /** A typed answer that went back into the box. It may have arrived all the same. */
  private returned: Sending | null = null;
  private aborter = new AbortController();

  constructor(private options: ConversationOptions) {
    this.state = {
      phase: "ready",
      turns: options.turns,
      live: "",
      saying: "",
      input: "voice",
      notice: null,
      micProblem: null,
      audible: true,
      sound: "device",
      muted: false,
      unsent: "",
    };
  }

  async saved() {
    await this.pending;
    await this.flush();
  }

  private flushing: Promise<void> = Promise.resolve();

  /**
   * Sends what the server hasn't confirmed yet. Throws while it can't be reached.
   * One at a time: two at once would send the same answer, and cross off two.
   */
  private flush(): Promise<void> {
    this.flushing = this.flushing.catch(() => {}).then(() => this.sendUnsaved());
    return this.flushing;
  }

  private async sendUnsaved(): Promise<void> {
    while (this.unsaved.length) {
      const next = this.unsaved[0]!;
      let heard: string | null = null;
      try {
        for await (const event of this.deliver(next)) {
          if (event.type !== "heard") continue;
          heard = event.text;
          break;
        }
      } catch (error) {
        // One answer nobody will take mustn't stand between them and their review
        if (!this.hopeless(error)) throw error;
        this.unsaved.shift();
        this.failed(error);
        continue;
      }
      if (heard === null) throw new Error("Missing turn confirmation");
      this.unsaved.shift();
      if (heard && next.input.kind === "sound") this.addTurn("learner", heard);
    }
    if (this.state.notice === KEPT) this.set({ notice: null });
  }

  private deliver(next: Sending): AsyncIterable<TurnEvent> {
    const again = next.tried;
    next.tried = true;
    return this.options.send(next.input, { signal: this.aborter.signal, id: next.id, again });
  }

  /** Whether everything got through in the end. Whoever hangs up doesn't wait here. */
  private async caughtUp(): Promise<boolean> {
    for (const wait of [0, ...TRY_AGAIN]) {
      for (let i = 0; i < wait * 5 && !this.closed; i++)
        await new Promise((resolve) => setTimeout(resolve, 200));
      if (this.closed) return false;
      try {
        await this.flush();
        return true;
      } catch (error) {
        this.set({ notice: this.kept(error) });
        if (this.options.limited?.(error)) return false;
      }
    }
    return false;
  }

  private kept(error: unknown): string {
    return this.options.limited?.(error) ? this.explain(error) : KEPT;
  }

  /** Trying again can't help. */
  private hopeless(error: unknown): boolean {
    return Boolean(this.options.refused?.(error) || this.options.deaf?.(error));
  }

  private failed(error: unknown) {
    this.set({ notice: this.explain(error) });
    if (this.closed || !this.options.deaf?.(error)) return;
    this.mic?.pause();
    this.set({ input: "text" });
    if (!this.busy) this.yourTurn();
  }

  getState = (): ConversationState => this.state;
  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };
  private set(change: Partial<ConversationState>) {
    if (this.closed) return;
    this.state = { ...this.state, ...change };
    for (const listener of this.listeners) listener();
  }

  get patience() {
    return this.options.patience;
  }
  set patience(seconds: number) {
    this.options.patience = seconds;
    if (this.mic) this.mic.patience = seconds;
  }

  get turnsEnd() {
    return this.options.turnsEnd;
  }
  set turnsEnd(value: "auto" | "button") {
    if (this.options.turnsEnd === value) return;
    this.options.turnsEnd = value;
    if (this.state.phase === "listening") this.yourTurn();
    else if (this.state.phase === "hearing" && value === "auto") this.mic?.release();
  }

  /** Call from a click: browsers want one before sound and microphone. */
  async begin(input: "voice" | "text", dial?: () => Promise<void>): Promise<void> {
    this.set({
      phase: "thinking",
      input,
      sound: input === "text" ? "silent" : "device",
      notice: null,
      micProblem: null,
    });
    const waking = this.options.speaker.wake();
    if (input === "voice" && !this.mic) await this.openMic();
    if (!this.closed && this.state.input === "voice" && dial) await dial();
    const { german } = await waking;
    if (this.closed) return;
    this.set({ audible: german });
    const last = this.state.turns.at(-1);
    if (last?.role === "partner") {
      // Back after a reload: they say their last line again
      if (this.state.sound === "device" && german) {
        this.set({ phase: "speaking" });
        this.skipped = false;
        await this.options.speaker.say(last.text, this.options.person);
      }
      this.yourTurn();
    } else {
      await this.take({ kind: "start" });
    }
  }

  private async openMic(): Promise<void> {
    try {
      const mic = await this.options.openMic(
        {
          onLevel: (level) => this.options.onLevel?.(level),
          onStart: () => {
            clearTimeout(this.timer);
            this.set({ phase: "hearing", notice: null });
          },
          onTurn: (heard) => this.heard(heard),
        },
        this.options.patience,
      );
      if (this.closed) mic.close();
      else this.mic = mic;
    } catch (error) {
      // No microphone is no reason not to talk: typing always works
      this.set({
        input: "text",
        sound: "silent",
        micProblem: error instanceof MicError ? error.problem : "unsupported",
      });
    }
  }

  setReplies(on: boolean) {
    this.set({ sound: on ? "device" : "silent" });
    if (!on) this.interrupt();
  }

  async setInput(input: "voice" | "text"): Promise<void> {
    if (input === this.state.input) return;
    if (input === "text") this.mic?.pause();
    this.set({ input, micProblem: null });
    if (input === "voice" && !this.mic) await this.openMic();
    if (this.state.phase === "listening" || this.state.phase === "hearing") this.yourTurn();
  }

  private heard(heard: Heard) {
    if (this.closed) return;
    const input = { kind: "sound", ...heard } as const;
    if (heard.more) {
      // Still talking: write this part down in the background
      this.pending = this.pending.then(() => this.write(input));
      return;
    }
    void this.take(input);
  }

  /** Sends part of a long answer. Nobody replies yet. */
  private async write(input: TurnRequest): Promise<void> {
    this.unsaved.push(sending(input));
    await this.flush().catch((error: unknown) => this.set({ notice: this.kept(error) }));
  }

  say(text: string): Promise<void> {
    return this.take({ kind: "text", text });
  }

  private async take(input: TurnRequest): Promise<void> {
    if (this.busy || this.closed) return;
    this.busy = true;
    this.skipped = false;
    clearTimeout(this.timer);
    this.mic?.pause();
    if (input.kind !== "silence") this.nudges = 0;
    this.set({ phase: "thinking", live: "", notice: null, unsent: "" });
    let shown = false;
    let live = "";
    let unsaid = "";
    let ended = false;
    let understood = input.kind !== "sound";
    let acknowledged = false;
    let notice: string | null = null;
    let unsent = "";
    let deaf = false;
    let speaking: Promise<void> = Promise.resolve();
    const utter = (sentences: string[]) => {
      for (const sentence of sentences) {
        if (this.skipped || this.closed || this.state.sound === "silent" || !this.state.audible)
          return;
        this.set({ phase: "speaking" });
        speaking = this.options.speaker.say(sentence, this.options.person);
      }
    };
    const parts = this.pending;
    const saved = Promise.withResolvers<void>();
    this.pending = saved.promise;
    const { returned } = this;
    this.returned = null;
    const same =
      returned?.input.kind === "text" &&
      input.kind === "text" &&
      returned.input.text === input.text;
    const mine = same ? returned : sending(input);
    /** Kept for later. The reply is asked for separately. */
    const keep = () => {
      if (input.kind === "sound" || input.kind === "text")
        this.unsaved.push({ ...mine, input: { ...input, more: true } });
    };
    const giveBack = () => {
      if (input.kind !== "text") return;
      unsent = input.text;
      this.returned = mine;
    };
    const exchange = async (request: Sending) => {
      for await (const event of this.deliver(request)) {
        if (event.type === "heard") {
          acknowledged = true;
          if (input.kind === "sound" && event.text) {
            understood = true;
            this.addTurn("learner", event.text);
          }
        } else if (event.type === "delta") {
          understood = true;
          live += event.text;
          unsaid += event.text;
          this.set({ live });
          const [ready, rest] = takeSentences(unsaid, false);
          unsaid = rest;
          utter(ready);
        } else if (event.type === "done") ended = event.ended;
        else if (event.type === "error") notice = event.message;
      }
      utter(takeSentences(unsaid, true)[0]);
    };
    const answer = () => exchange(sending({ kind: "start" }));
    try {
      await parts;
      const behind = this.unsaved.length > 0;
      if (behind && !(await this.caughtUp())) {
        // Not even what came before gets through
        understood = true;
        if (this.closed || input.kind === "sound") keep();
        else giveBack();
        ({ notice } = this.state);
      } else if (behind && input.kind === "silence") await answer();
      else {
        // Typed words are known already; spoken ones arrive with "heard"
        if (input.kind === "text") this.addTurn("learner", input.text);
        shown = input.kind === "text";
        const again = mine.tried;
        await exchange(mine);
        // It had arrived the first time, and only the reply got lost
        if (again && !live && !notice && !this.closed) await answer();
      }
    } catch (error) {
      notice = this.explain(error);
      const lost = !acknowledged && !live;
      deaf = input.kind === "sound" && !!this.options.deaf?.(error);
      if (lost && this.closed) keep();
      else if (lost && input.kind === "text") giveBack();
      else if (lost && input.kind === "sound" && !this.hopeless(error)) {
        // Nobody should have to say it all again because of a bad connection
        keep();
        understood = true;
        notice = this.kept(error);
        if (!this.options.limited?.(error) && (await this.caughtUp()) && !this.closed) {
          notice = null;
          await answer().catch((again: unknown) => (notice = this.explain(again)));
        }
      }
    } finally {
      // Hanging up waits for the server, not for the device to finish speaking.
      saved.resolve();
    }
    if (this.closed) return;
    if (live.trim()) this.addTurn("partner", live.trim());
    const { turns } = this.state;
    this.set({ live: "", notice, unsent, ...(unsent && shown && { turns: turns.slice(0, -1) }) });
    await speaking;
    this.busy = false;
    if (this.closed) return;
    if (ended) {
      this.end();
      return;
    }
    if (!understood && !notice) this.set({ notice: "I didn't catch that. Say it again?" });
    if (deaf) this.set({ input: "text" });
    this.yourTurn();
  }

  private addTurn(role: Turn["role"], text: string) {
    const turns = this.state.turns;
    this.set({ turns: [...turns, { position: turns.length, role, text }] });
  }

  private explain(error: unknown): string {
    return this.options.failed?.(error) ?? "The line dropped. Say that again, please.";
  }

  private yourTurn() {
    if (this.closed) return;
    clearTimeout(this.timer);
    this.set({ phase: "listening" });
    if (this.state.input === "text") return;
    if (this.options.turnsEnd === "auto") this.mic?.listen();
    else {
      this.mic?.pause();
      this.mic?.yourTurn();
    }
    this.waitAgain();
  }

  /** Starts the silence over: looking up a word or asking for help isn't silence. */
  waitAgain() {
    const { nudgeAfter } = this.options;
    if (this.state.phase !== "listening" || this.state.input === "text") return;
    clearTimeout(this.timer);
    if (nudgeAfter === null || this.nudges >= MAX_NUDGES) return;
    this.timer = setTimeout(() => {
      this.nudges++;
      void this.take({ kind: "silence" });
    }, nudgeAfter * 1000);
  }

  /** The button, when turns end by hand: press to talk, press again when done. */
  toggleTalking() {
    if (this.state.phase === "listening") this.mic?.hold();
    else if (this.state.phase === "hearing") this.mic?.release();
  }

  /** Cuts them off: your turn now. */
  interrupt() {
    if (this.state.phase !== "speaking") return;
    this.skipped = true;
    this.options.speaker.stop();
  }

  /** "Wie bitte?" without having to say it. */
  async repeat(rate = 0.75): Promise<void> {
    const last = this.state.turns.findLast((turn) => turn.role === "partner");
    if (!last || this.state.phase !== "listening" || this.state.sound === "silent") return;
    clearTimeout(this.timer);
    this.mic?.pause();
    this.busy = true;
    this.set({ phase: "speaking" });
    const { speaker } = this.options;
    const usual = speaker.rate;
    speaker.rate = usual * rate;
    await speaker.say(last.text, this.options.person);
    speaker.rate = usual;
    this.busy = false;
    this.yourTurn();
  }

  /** Leaves the talk: nothing more is heard or said. */
  end() {
    if (this.closed) return;
    clearTimeout(this.timer);
    this.options.speaker.stop();
    this.mic?.close();
    this.mic = null;
    this.set({ phase: "over" });
    // Let submitted turns finish, but never start listening or speaking again.
    this.closed = true;
  }

  close() {
    this.end();
    this.aborter.abort();
    this.listeners.clear();
  }
}
