/**
 * A conversation as a live call. Both sides hear each other all the time, so
 * unlike in Conversation nobody hands over the word: this follows what happens on
 * the line, keeps the turns in order, and has them written down as they're said.
 */
import type { LiveAnswer, Turn } from "@/shared/api.ts";
import { saysGoodbye } from "@/shared/german/goodbye.ts";
import { overPause } from "@/shared/german/pause.ts";
import { isLost, sameQuestion } from "@/shared/german/question.ts";
import { type LiveTurnsInput, NOT_UNDERSTOOD } from "@/shared/schemas.ts";

import type { ConversationState, Talking } from "./conversation.ts";
import { Ears, LOUDEST } from "./ears.ts";
import type { Dial, Line, LineEvent } from "./line.ts";

export type LiveTurn = LiveTurnsInput["turns"][number];

export interface LiveCallOptions {
  answer: Extract<LiveAnswer, { url: string }>;
  turns: Turn[];
  dial: Dial;
  save: (turns: LiveTurn[]) => Promise<unknown>;
  /** The line broke. What was said is saved; somebody else has to carry on. */
  dropped: (input: ConversationState["input"], why: Dropped) => void;
  onLoudness?: (level: number) => void;
  /** What the microphone picked up in that time, in words, when the line lost them. "": nobody spoke. null: can't tell. */
  listenAgain?: (from: number, until: number) => Promise<string | null>;
  /** auto: the microphone is open throughout. button: only while the learner says so. */
  turnsEnd: "auto" | "button";
  /** How loud it is around them, on the scale of hears(). Not given: quiet. */
  room?: number;
}

/** They picked up, but nothing comes: after this the call counts as broken. */
const FIRST_WORDS = 15;
/**
 * The microphone stays closed until they've finished their first sentence. What's said
 * in the room while it rings isn't for them, and it kept them from ever beginning.
 */
const FIRST_LINE = { quiet: 0.5, longest: 20, loud: 0.05 };
/** After the learner stops. Usually they answer in three. */
const ANSWER_WITHIN = 10;
/** Seconds until "Wie bitte?" begins, at most 1.3 in tests. After this, the line has lost it. */
const ASKS_WITHIN = 2;
/** Before the end, the character is told to wrap up. */
const WRAP_UP = 40;
/** After so many answers the character is told to come to a result, and again after some more. */
const LONG_TALK = { answers: 8, again: 4 };
/** Louder than a quiet room, on the scale of watch(). */
const SPEECH = 0.3;
/** In a loud one: this many times what's around them. */
const ABOVE_ROOM = 2;
/** Of loud moments, 20 a second. */
const A_SECOND = 20;
/** The learner's voice is gone for this long before it counts as a pause. */
const PAUSE = 0.6;
/** A knock or a cough, unless more follows soon. */
const NOISE = { shorter: 0.35, alone: 2 };
/** Whoever is cut off this soon was hardly heard: the sound starts a third of a second late. */
const HARDLY_HEARD = 0.6;
/** What was heard of them is confirmed within this time, often when the next answer has begun. */
const CONFIRMED_WITHIN = 1600;
/** Words a second, for as long as nobody has confirmed how far they got. */
const PACE = 2.4;
/** The line notices up to this much later that somebody talks over the character. */
const NOTICED_AFTER = 2500;
/** An answer is planned in one go. What follows later is a second one to the same words. */
const SAME_PLAN = 350;
/** Words usually arrive half a second after they were said, two at the latest. */
const LOST_AFTER = 4.5;
/**
 * Listening again bothers nobody, so it comes sooner, and for less: "Mit Karte."
 * In test calls the words had always arrived by then.
 */
const LISTEN_AFTER = 2;
/** Usually it takes one or two seconds. By then it's quicker to say it again. */
const LISTEN_FOR = 5;
const SYLLABLE = 6;
/** Words hardly ever arrive sooner after somebody begins to say them, so what began later isn't in them. */
const WORDS_TAKE = 600;
/** The same for the character's, which the line confirms only once they were heard. */
const CONFIRMED_AFTER = 900;
/** After the browser has listened again, the line may still wake up with the same words. */
const LATE_WORDS = 3000;
/** Even beginners say two or three words in a second of voice. With fewer, some got lost. */
const HALF_HEARD = { seconds: 2, wordsASecond: 1.8 };
/** Sound from just before a voice was noticed, and just after. */
const AROUND = 400;
const NOT_HEARD = "That didn't come through. Say it again, a little louder?";
/** Milliseconds until everything they said has arrived in writing. */
const WRITTEN_WITHIN = 1500;
/** Between a goodbye and hanging up. */
const AFTER_GOODBYE = 1.6;
/** Longer than this wasn't thinking, it was the doorbell. */
const LONGEST_THOUGHT = 60;

/** Adds what comes next. Some transcripts repeat the end of the one before. */
export function joinSpeech(
  before: string,
  next: string,
  join = (a: string, b: string) => `${a} ${b}`,
): string {
  if (!before) return next;
  const plain = (word: string) => word.toLowerCase().replace(/[.,!?;:…]+$/u, "");
  const [had, comes] = [before.split(/\s+/), next.split(/\s+/)];
  let same = Math.min(had.length, comes.length);
  while (same && !had.slice(-same).every((word, i) => plain(word) === plain(comes[i]!))) same--;
  // One word in common after a full stop is a new sentence: "Das passt. Passt …"
  if (same === 1 && comes.length > 1 && /[.!?]$/.test(before)) same = 0;
  const rest = comes.slice(same).join(" ");
  return rest ? join(before, rest) : before;
}

const wordsOf = (value: string): string[] => value.toLowerCase().match(/[\p{L}\d]+/gu) ?? [];

/** Where these words are in the text. Small differences are the machine's: "3 Monate", "drei Monate". */
function placeOf(text: string[], part: string[]): number {
  for (let at = text.length - part.length; part.length && at >= 0; at--) {
    const same = part.filter((word, i) => word === text[at + i]).length;
    if (same >= part.length * 0.6) return at;
  }
  return -1;
}

/** Without its last words, if they're these. */
export function withoutEnd(all: string, end: string): string {
  const pieces = all.split(/\s+/);
  const at = placeOf(
    pieces.map((piece) => wordsOf(piece).join("")),
    wordsOf(end),
  );
  return at > 0 && at === pieces.length - wordsOf(end).length ? pieces.slice(0, at).join(" ") : all;
}

/** What was written, as far as it was heard. Which words those were, the machine often mishears. */
export function asFarAs(written: string, heard: string | number): string {
  const words = written.split(/\s+/);
  const count = typeof heard === "number" ? heard : heard.split(/\s+/).length;
  if (count >= words.length) return written;
  return `${words
    .slice(0, count)
    .join(" ")
    .replace(/[,;:]$/, "")} …`;
}

/** What comes after this beginning, however the pieces were put together. null: it begins differently. */
function restAfter(all: string, beginning: string): string | null {
  const wanted = beginning.replace(/\s+/g, "");
  let at = 0;
  for (const letter of wanted) {
    while (/\s/.test(all[at] ?? "")) at++;
    if (all[at++] !== letter) return null;
  }
  return all.slice(at).trim();
}

/** In every other sentence, so having them in common says nothing. */
const EVERYWHERE =
  /^(haben?|hatten?|werden?|sind|kann|können|könnten?|möchten?|müssen|nicht|kein(e|en|em|er)?|ein(e|en|em|er)|ihr(e|en|em|er)|ihnen|dies(e|en|em|er|es)|auch|noch|oder|aber|dann|denn|doch|schon|bitte|danke)$/;

/** The same answer in other words: "Ein Kaffee, gut. Bar oder Karte?", "Gut, ein Kaffee. Zahlen Sie bar?" */
function sameAnswer(one: string, other: string): boolean {
  const [a, b] = [one, other].map(
    (text) => new Set(wordsOf(text).filter((w) => w.length > 3 && !EVERYWHERE.test(w))),
  );
  const both = [...a!].filter((word) => b!.has(word)).length;
  return both >= 2 && both >= Math.min(a!.size, b!.size) * 0.6;
}

/** noise: only because of what others say. Another call, with a filter, helps. */
export type Dropped = "line" | "noise";

/**
 * So many words, so many seconds after the learner fell silent, and that much quieter.
 * In 59 calls from quiet rooms there were never more than three, next to a café about a hundred.
 */
const STRANGERS = { words: 8, after: 3, quieter: 0.4 };

/** Something the character says: which answer it is, and where it's written down. */
interface Answer {
  turn: number;
  /** null: cut off before anybody heard it. */
  at: number | null;
  written: string;
  heard: string;
  since: number;
  /** When they were interrupted. */
  cut: number | null;
}

export class LiveCall implements Talking {
  private state: ConversationState;
  private listeners = new Set<() => void>();
  private line: Line | null = null;
  private log: LiveTurn[] = [];
  /** Where this call begins. What was said before belongs to an earlier one. */
  private first: number;
  private unsaved = new Set<number>();
  /** Sound that's still being listened to, for the transcript at least. */
  private recovering = new Set<Promise<void>>();
  private saving: Promise<void> = Promise.resolve();
  private closed = false;
  private timers = new Map<string, ReturnType<typeof setTimeout>>();

  /** Who's speaking right now, and since or until when. */
  private speaking = { partner: false, learner: false };
  private learnerSince = 0;
  private partnerSince = 0;
  private partnerUntil = 0;
  /** What they're saying. */
  private answer: Answer | null = null;
  /** The last one that was interrupted. */
  private cutOff: Answer | null = null;
  /** What was sent to their voice for the coming answer, and how much of it was dropped again. */
  private planned = { turn: -1, text: "", dropped: "", at: 0 };
  /** Understood, but never confirmed. */
  private unsure = "";
  /** Written down before the line was sure: it may still send the same words, or more of them. */
  private guessed: { at: number; before: string; text: string; when: number } | null = null;
  private byHand: boolean;
  /** Until they've said their first sentence, nobody listens. */
  private opening = true;
  private leaving = false;
  private dropped = false;
  private why: Dropped = "line";

  /** Other people's words that got into this call. */
  private strangers = 0;
  /** The turns they got into, as they were before. */
  private clean = new Map<number, string>();
  /** They came before the learner had said anything. */
  private spoiled = false;
  private secondsNow: number[] = [];
  /** How loud the last seconds were, and those in which the learner spoke. */
  private lately: number[] = [];
  private spokenUp: number[] = [];

  /** From here on it's the learner, and not the room. */
  private speech: number;

  constructor(private options: LiveCallOptions) {
    // 1 is the loudest there is, so louder than that would be nobody
    this.speech = Math.min(0.8, Math.max(SPEECH, (options.room ?? 0) * ABOVE_ROOM));
    this.byHand = options.turnsEnd === "button";
    for (const turn of options.turns) {
      // A place that was kept and never filled leaves a gap
      while (this.log.length < turn.position) this.reserve();
      this.log.push({ ...turn, seconds: null, thinking: null });
    }
    this.first = this.log.length;
    this.state = {
      phase: "ready",
      turns: options.turns,
      live: "",
      saying: "",
      input: "voice",
      notice: null,
      micProblem: null,
      audible: true,
      sound: "call",
      muted: this.byHand,
      unsent: "",
    };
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
  private after(name: string, seconds: number, run: () => void) {
    clearTimeout(this.timers.get(name));
    this.timers.set(name, setTimeout(run, seconds * 1000));
  }
  private cancel(...names: string[]) {
    for (const name of names) clearTimeout(this.timers.get(name));
  }

  /** Rejects when the call doesn't come about. */
  async begin(): Promise<void> {
    this.set({ phase: "thinking" });
    const line = await this.options.dial(this.options.answer.url, (event) => this.on(event));
    if (this.closed || this.dropped || this.state.phase === "over") {
      line.hangUp();
      return;
    }
    this.line = line;
    line.mute(true);
    this.after("silence", FIRST_WORDS, () => this.drop());
    this.after("wrap up", this.options.answer.seconds - WRAP_UP, () => {
      this.set({ notice: "This call ends in about half a minute." });
      line.tell(this.options.answer.asides.closing, "aside", false);
    });
  }

  /* ── what happens on the line ────────────────────────────────────────── */

  private on(event: LineEvent) {
    if (this.closed || this.dropped || this.state.phase === "over") return;
    // From before the microphone was closed
    const learner = "role" in event && event.role === "learner";
    if (this.opening && (learner || event.type === "interrupted")) return;
    if (
      event.type === "plans" ||
      event.type === "says" ||
      // What was just said is also written down, piece by piece, when it's the learner's turn again
      (event.type === "heard" &&
        event.role === "partner" &&
        this.state.phase !== "listening" &&
        Date.now() - this.partnerUntil > WRITTEN_WITHIN)
    ) {
      this.answered();
    }
    switch (event.type) {
      case "loudness":
        this.options.onLoudness?.(event.level);
        // The line says they've stopped up to a second after they have
        if (this.opening && this.speaking.partner && event.level > FIRST_LINE.loud) {
          // "Guten Tag! … Was darf es sein?" A pause isn't the end
          const words = wordsOf(this.answer?.written ?? "").length;
          const rest = words ? words / PACE - (Date.now() - this.partnerSince) / 1000 : Infinity;
          this.after(
            "first line",
            Math.min(FIRST_LINE.longest, Math.max(FIRST_LINE.quiet, rest)),
            () => this.listen(),
          );
        }
        return;
      case "speech":
        if (event.role === "partner") this.partnerSpeaks(event.on);
        else this.learnerSpeaks(event.on);
        return;
      case "plans":
        this.plans(event.text, event.turn);
        return;
      case "says":
        this.partnerSays(this.withoutDropped(event.text, event.turn), event.turn);
        return;
      case "heard":
        if (event.role === "partner") this.partnerWasHeard(event.text, event.final);
        else this.learnerWasHeard(event.text, event.final);
        return;
      case "interrupted":
        this.cutShort();
        this.talkedOver =
          this.alreadySpeaking ?? Math.max(this.partnerSince, Date.now() - NOTICED_AFTER);
        return;
      case "over":
        if (event.dropped) this.drop();
        else this.end();
    }
  }

  /** They've had their first sentence. */
  private listen() {
    this.cancel("first line");
    if (!this.opening) return;
    this.opening = false;
    this.line?.mute(this.state.muted);
  }

  private get deaf() {
    return this.state.muted || this.opening;
  }

  private partnerSpeaks(on: boolean) {
    this.speaking.partner = on;
    if (!on) this.listen();
    else if (this.opening) this.after("first line", FIRST_LINE.longest, () => this.listen());
    if (on) {
      // They answer what they understood, also when nobody confirmed it
      if (this.unsure && !this.speaking.learner) this.guess(this.unsure);
      this.answered();
      this.early = 0;
      this.cancel("silence", "answer", "goodbye");
      const last = this.log.at(-1);
      // A few late words now and then are the learner's own
      if (!last || !this.clean.has(last.position)) {
        this.strangers = 0;
        this.clean.clear();
      }
      this.spoiled = false;
      this.unclaimed = last?.role === "learner" && last.text ? null : this.times();
      this.timed();
      this.recover(this.fillIn());
      this.talkedOver = null;
      // Not the sentence they're being answered to
      this.alreadySpeaking = this.ears.speaking
        ? Math.max(this.stretch.from, this.wordsAt - WORDS_TAKE)
        : null;
      this.forgetVoice();
      this.partnerSince = Date.now();
      this.answer = null;
      this.set({
        phase: "speaking",
        live: "",
        saying: "",
        ...(this.state.notice === NOT_HEARD && { notice: null }),
      });
      return;
    }
    this.partnerUntil = Date.now();
    this.unclaimed = null;
    const said = this.saidIn(this.answer);
    this.set({ live: "" });
    this.dontNag();
    if (this.speaking.learner) {
      this.set({ phase: "hearing", notice: null });
      return;
    }
    this.yourTurn();
    this.toThePoint(said);
    // Usually Vapi hangs up at "Auf Wiederhören". Not at every way of saying goodbye
    if (saysGoodbye(said) && this.log.some((turn) => turn.role === "learner" && turn.text)) {
      this.after("goodbye", AFTER_GOODBYE, () => this.end());
    }
  }

  /** Whoever didn't answer a question twice won't the third time either. */
  private dontNag() {
    const at = this.answer?.at ?? null;
    if (at === null || at === this.nagged || this.answer?.cut || this.speaking.learner) return;
    const text = this.log[at]!.text;
    // Said again because they asked for it, or because the line lost their answer
    const said = this.log[at - 1];
    if (said?.role !== "learner" || !said.text || isLost(said.text)) return;
    if (text === this.options.answer.asides.again) return;
    const before = this.log.slice(0, at).filter((turn) => turn.role === "partner");
    if (!before.slice(-3).some((turn) => sameQuestion(turn.text, text))) return;
    this.nagged = at;
    this.line?.tell(this.options.answer.asides.twice, "aside", false);
  }
  private nagged: number | null = null;

  /** Else a conversation that has lost its way goes on until the minutes are used up. */
  private toThePoint(said: string) {
    const { toThePoint } = this.options.answer.asides;
    if (!toThePoint || !said || this.leaving || saysGoodbye(said)) return;
    const answers = this.log.filter(
      ({ role, text }, i) => role === "learner" && text && this.log[i - 1]?.role === "partner",
    );
    if (answers.length < this.pointAt) return;
    // First they have to understand
    if (isLost(answers.at(-1)!.text)) return;
    this.pointAt = answers.length + LONG_TALK.again;
    this.line?.tell(toThePoint, "aside", false);
  }
  private pointAt = LONG_TALK.answers;

  private plans(text: string, turn: number) {
    const now = Date.now();
    const { planned } = this;
    if (turn !== planned.turn) this.planned = { turn, text, dropped: "", at: now };
    else {
      // The rest of a sentence came when the first answer was already on its way. Then
      // they say both, but nobody needs to read it twice
      const second = this.speaking.partner && now - planned.at > SAME_PLAN;
      if (second && sameAnswer(planned.text, text)) planned.dropped = planned.text;
      planned.text += text;
      planned.at = now;
    }
  }

  /**
   * The learner paused, an answer was written, then they went on: Vapi writes a
   * new one but announces both. Only the second is ever heard.
   */
  private withoutDropped(text: string, turn: number): string {
    const { dropped } = this.planned;
    if (turn !== this.planned.turn || !dropped) return text;
    return restAfter(text, dropped) || text;
  }

  private partnerSays(text: string, turn: number) {
    const { answer } = this;
    if (answer?.cut && Date.now() - answer.cut < SAME_PLAN) return;
    if (answer && answer.turn === turn) {
      // What comes after the cut is never heard
      if (answer.cut || answer.at === null) return;
      const { written } = answer;
      // Longer now, or a second answer instead of the one that was dropped
      const rest = this.planned.dropped ? restAfter(this.planned.dropped, written) : null;
      const instead = rest !== null && (!rest || restAfter(rest, text) === null);
      answer.written = text.startsWith(written) || instead ? text : joinSpeech(written, text);
      this.write(answer.at, { text: answer.written });
      this.set({ live: answer.written });
      return;
    }
    this.answer = this.newAnswer({ turn, written: text });
    this.set({ live: text });
  }

  private newAnswer(answer: { turn: number; written: string; heard?: string }): Answer {
    const { heard = "", written } = answer;
    const at = this.add("partner", written || heard);
    return { ...answer, heard, at, since: this.partnerSince, cut: null };
  }

  private saidIn(answer: Answer | null): string {
    return answer && answer.at !== null ? this.log[answer.at]!.text : "";
  }

  private cutShort() {
    // Now and then that's reported before what they were going to say
    if (!this.answer && this.speaking.partner) {
      const { turn } = this.planned;
      this.answer = { turn, at: null, written: "", heard: "", since: this.partnerSince, cut: null };
    }
    const { answer } = this;
    const finished = !this.speaking.partner && Date.now() - this.partnerUntil > SAME_PLAN;
    if (!answer || answer.cut || finished) return;
    answer.cut = Date.now();
    this.cutOff = answer;
    const spoken = (answer.cut - answer.since) / 1000;
    if (!answer.heard && spoken < HARDLY_HEARD) this.unsay(answer);
    else this.writeAnswer(answer);
  }

  /** Nobody heard it, so the learner is still in the middle of their own turn. */
  private unsay(answer: Answer) {
    const { at } = answer;
    if (at === null) return;
    answer.at = null;
    if (at === this.log.length - 1) {
      this.log.pop();
      this.unsaved.delete(at);
      this.show();
    } else this.write(at, { text: "" });
  }

  private partnerWasHeard(text: string, final: boolean) {
    if (!final) return;
    const { cutOff } = this;
    if (cutOff && cutOff !== this.answer && this.isFrom(cutOff, text)) {
      cutOff.heard = joinSpeech(cutOff.heard, text);
      this.writeAnswer(cutOff);
      return;
    }
    if (!this.answer) {
      if (this.asksAgain(text)) text = this.options.answer.asides.again;
      // The stand-in voice doesn't announce what it says
      this.answer = this.newAnswer({ turn: -1, written: "", heard: text });
      if (this.speaking.partner) this.set({ live: text });
      return;
    }
    this.answer.heard = joinSpeech(this.answer.heard, text);
    this.writeAnswer(this.answer);
  }

  /** What they were made to say, and not an answer of their own. */
  private asksAgain(text: string): boolean {
    const letters = (value: string) => value.toLowerCase().replace(/[^\p{L}]/gu, "");
    return this.asked && letters(text) === letters(this.options.answer.asides.again);
  }

  /** The words of an interrupted answer, when the next one may have begun. */
  private isFrom(cutOff: Answer, text: string): boolean {
    const now = Date.now();
    if (now - cutOff.cut! > CONFIRMED_WITHIN || this.asksAgain(text)) return false;
    // The new one can't have been heard yet
    if (!this.speaking.partner || now - this.partnerSince < CONFIRMED_AFTER) return true;
    const rest = wordsOf(cutOff.written).slice(wordsOf(cutOff.heard).length);
    const said = wordsOf(text);
    return placeOf(rest.slice(0, said.length), said) === 0;
  }

  /** Cut off: only what could be heard was said. */
  private writeAnswer({ at, written, heard, since, cut }: Answer) {
    if (at === null) return;
    if (!written) this.write(at, { text: heard });
    else if (cut) {
      const spoken = (cut - since) / 1000 - HARDLY_HEARD / 2;
      const far = heard || Math.max(1, Math.round(spoken * PACE));
      this.write(at, { text: asFarAs(written, far) });
    }
  }

  private learnerSpeaks(on: boolean) {
    if (this.state.input === "text" || (!on && !this.speaking.learner)) return;
    this.speaking.learner = on;
    if (on) {
      this.cancel("answer", "goodbye");
      this.replyComing = false;
      this.learnerSince = Date.now();
      if (!this.speaking.partner) this.set({ phase: "hearing", notice: null });
      // The line sometimes reports a start but never a stop.
      const sure = this.loud >= A_SECOND || this.unsure !== "";
      const soon = sure || (this.options.listenAgain && this.lostSince() !== null);
      this.waitForWords(soon ? this.lostAfter : ANSWER_WITHIN, !sure);
      return;
    }
    if (this.loud < A_SECOND && !this.unsure && !this.options.listenAgain) this.cancel("unheard");
    const at = this.learnerTurn();
    const spoken = (Date.now() - this.learnerSince) / 1000;
    if (at === null || !this.log[at]!.text) this.early += spoken;
    else if (!this.voice) this.write(at, { seconds: (this.log[at]!.seconds ?? 0) + spoken });
    if (!this.speaking.partner && !this.byHand) this.theirTurn();
  }
  /** Seconds spoken before the words to them arrived. */
  private early = 0;

  private listenAround(level: number) {
    if (this.deaf || this.speaking.partner) {
      this.secondsNow = [];
      this.lately = [];
      return;
    }
    if (this.secondsNow.push(level) < A_SECOND) return;
    const loud = this.secondsNow.reduce((sum, value) => sum + value, 0) / A_SECOND;
    this.secondsNow = [];
    this.lately = [...this.lately, loud].slice(-STRANGERS.after);
    if (loud > this.speech / 2) this.spokenUp.push(loud);
  }

  /**
   * Words keep arriving, but the learner's microphone is much quieter than when they
   * speak: a television, or the next table. The other side can't tell, and would wait
   * for ever for them to finish.
   */
  private someoneElse(): boolean {
    if (this.options.room || this.byHand || this.speaking.partner) return false;
    if (this.lately.length < STRANGERS.after || this.spokenUp.length < 2) return false;
    const own = this.spokenUp.toSorted((a, b) => a - b)[this.spokenUp.length >> 1]!;
    if (Math.max(...this.lately) > own * STRANGERS.quieter) return false;
    this.strangers++;
    const at = this.learnerTurn();
    if (at === null) this.spoiled = true;
    else if (!this.clean.has(at)) this.clean.set(at, this.log[at]!.text);
    return this.strangers >= STRANGERS.words;
  }

  /** The next call filters what others say. This one can't any more. */
  private callAgain() {
    this.stopListening();
    for (const [at, text] of this.clean) this.write(at, { text: text || NOT_UNDERSTOOD });
    this.drop("noise");
  }

  /** They're being answered, so that's what they said, also when the line isn't sure yet. */
  private guess(text: string) {
    const turn = this.learnerTurn();
    const before = turn === null ? "" : this.log[turn]!.text;
    this.learnerWasHeard(text, true);
    const at = turn ?? this.learnerTurn();
    if (at !== null && this.log[at]!.text !== before)
      this.guessed = { at, before, text, when: Date.now() };
  }

  /** true: that was only what's written down already, or now is. */
  private confirms(text: string, final: boolean): boolean {
    const { guessed } = this;
    if (!guessed || Date.now() - guessed.when > LATE_WORDS) return false;
    // Something new that begins the same way: "Ja. … Ja, gern."
    if (Math.max(this.learnerSince, this.stretch.from) > guessed.when) return false;
    const [had, words] = [wordsOf(guessed.text), wordsOf(text)];
    const same = Math.min(had.length, words.length);
    if (!same || placeOf(words.slice(0, same), had.slice(0, same)) !== 0) return false;
    if (words.length >= had.length)
      this.write(guessed.at, { text: joinSpeech(guessed.before, text, overPause) });
    this.unsure = "";
    if (!final) return true;
    this.guessed = null;
    this.arrived(Date.now() - WORDS_TAKE);
    if (this.saysBye(text)) this.line?.tell(this.options.answer.asides.leaving, "aside", false);
    return true;
  }

  private learnerWasHeard(text: string, final: boolean) {
    if (text !== this.unsure && this.someoneElse()) return this.callAgain();
    if (this.confirms(text, final)) return;
    const nothingSince = Math.max(this.learnerSince, this.stretch.from) < this.recoveredAt;
    if (nothingSince && Date.now() - this.recoveredAt < LATE_WORDS) return;
    // The line was slower than the browser's own ears: these words are written down already
    const { filled } = this;
    const late = this.learnerSince < filled.at && Date.now() - filled.at < LATE_WORDS;
    if (late && placeOf(wordsOf(filled.text), wordsOf(text)) >= 0) return;
    const at = this.learnerTurn();
    const before = at === null ? "" : this.log[at]!.text;
    this.listening = 0;
    if (!final) {
      if (this.state.input === "text") return;
      this.unsure = text;
      this.waitForWords(this.lostAfter);
      this.set({ saying: joinSpeech(before, text, overPause) });
      return;
    }
    if (this.writeDown(text, Date.now() - WORDS_TAKE))
      this.line?.tell(this.options.answer.asides.leaving, "aside", false);
  }

  /** The words for the sound up to then. true: with this, the learner says goodbye. */
  private writeDown(text: string, soundUntil: number): boolean {
    const at = this.learnerTurn();
    const before = at === null ? "" : this.log[at]!.text;
    this.arrived(soundUntil);
    if (!this.speaking.partner) this.planned.dropped = this.planned.text;
    this.set({ saying: "" });
    let said = text;
    if (at === null || !before) {
      const waited = (this.learnerSince - this.partnerUntil) / 1000;
      const times = this.unclaimed ?? {
        seconds: this.early || null,
        thinking: this.partnerUntil && waited >= 0 && waited < LONGEST_THOUGHT ? waited : null,
      };
      if (at === null) {
        const position = this.add("learner", text, times);
        if (this.spoiled) this.clean.set(position, "");
        this.spoiled = false;
      } else this.write(at, { text, ...(this.log[at]!.seconds === null && times) });
      this.unclaimed = null;
    } else {
      said = joinSpeech(before, text, overPause);
      this.write(at, { text: said });
    }
    this.early = 0;
    this.timed();
    this.expectWords();
    return this.saysBye(said);
  }

  /** There are words for the sound up to then. What came later still waits for its own. */
  private arrived(soundUntil: number) {
    const more = this.stretch.from > soundUntil;
    this.unsure = "";
    this.owed = "";
    if (!more || (this.talkedOver ?? 0) <= soundUntil) this.talkedOver = null;
    this.cancel("unheard");
    this.loud = more ? this.stretch.loud : 0;
    this.loudSince = more ? this.stretch.from : null;
    this.wordsAt = Date.now();
    this.asked = false;
  }

  /** true: the character has to be told, because that's how they'll find an end. */
  private saysBye(said: string): boolean {
    if (this.leaving || !saysGoodbye(said)) return false;
    this.leaving = true;
    return true;
  }

  /**
   * When the learner's voice began and ended, by their own microphone. The line
   * misses quiet and halting speech, and calls the rest late.
   */
  private voice: { from: number; until: number } | null = null;
  private ears = new Ears({ patience: PAUSE, blockSeconds: 1 / A_SECOND });
  /** What they've said since their last pause: when it began, and its loud moments. */
  private stretch = { from: 0, loud: 0 };

  private follow(level: number) {
    const event = this.ears.hear(level / LOUDEST);
    const now = Date.now();
    if (event === "start") {
      const { voice } = this;
      const from = now - this.ears.spoken * 1000;
      this.stretch = { from, loud: Math.round(this.ears.spoken * A_SECOND) };
      const noise =
        voice &&
        !(this.log.at(-1)?.role === "learner" && this.log.at(-1)!.text) &&
        voice.until - voice.from < NOISE.shorter * 1000 &&
        now - voice.until > NOISE.alone * 1000;
      if (!voice || noise) this.voice = { from, until: now };
    } else if (level > this.speech) this.stretch.loud++;
    if (!this.voice) return;
    if (level > this.speech) this.voiced++;
    if (this.ears.speaking) this.voice.until = now;
    else if (event === "end") this.voice.until = now - PAUSE * 1000;
  }

  /** What was measured, when they're answered before their words have arrived. */
  private unclaimed: Pick<LiveTurn, "seconds" | "thinking"> | null = null;

  /** Loud moments since the voice began. */
  private voiced = 0;

  private forgetVoice() {
    this.voice = null;
    this.voiced = 0;
    this.ears.reset();
  }

  /** How long the learner spoke, pauses included, and how long they thought before. */
  private times(): Pick<LiveTurn, "seconds" | "thinking"> | null {
    if (!this.voice) return null;
    const seconds = Math.round((this.voice.until - this.voice.from) / 100) / 10;
    const waited = (this.voice.from - this.partnerUntil) / 1000;
    const thought = this.partnerUntil && !this.answer?.cut && waited < LONGEST_THOUGHT;
    return { seconds, thinking: thought ? Math.max(0, Math.round(waited * 10) / 10) : null };
  }

  private timed() {
    const last = this.log.at(-1);
    const times = this.times();
    if (!times || last?.role !== "learner" || !last.text || last.position < this.first) return;
    this.write(last.position, times);
  }

  /** Where the learner's words belong: the turn they're in the middle of, or none yet. */
  private learnerTurn(): number | null {
    const last = this.log.at(-1);
    if (last?.role === "learner") return last.position < this.first ? null : last.position;
    // The answer has begun, but these words came before it
    const earlier = this.log.at(-2);
    const late = this.speaking.partner && this.learnerSince < this.partnerSince;
    return late && earlier?.role === "learner" && this.learnerSince > 0 ? earlier.position : null;
  }

  /** Keeps their place: whatever they said there comes before the next answer. Shown once it has words. */
  private reserve(): number {
    const position = this.log.length;
    this.log.push({ position, role: "learner", text: "", seconds: null, thinking: null });
    return position;
  }

  private yourTurn() {
    this.cancel("answer");
    this.replyComing = false;
    this.set({ phase: "listening", ...(this.byHand && { muted: true }) });
    if (this.byHand) this.line?.mute(true);
  }

  private theirTurn() {
    if (this.state.phase !== "thinking") this.set({ phase: "thinking" });
    // No answer to a cough. But a sentence that never became words was meant to be one
    this.after("answer", ANSWER_WITHIN, () => {
      if (this.early >= 1 && !this.replyComing) this.notHeard();
      else this.yourTurn();
    });
  }

  /**
   * How loud it is here, 20 times a second. Now and then the other end loses a
   * sentence: its words stop halfway, or none come at all.
   */
  hears(level: number) {
    this.listenAround(level);
    if (!this.deaf && !this.speaking.partner) this.follow(level);
    this.quiet = level > this.speech ? 0 : this.quiet + 1;
    // Knocks and coughs far apart don't add up to a sentence
    if (this.deaf || this.speaking.partner || (this.quiet > 2 * A_SECOND && this.loud < A_SECOND)) {
      this.loud = 0;
    } else if (level > this.speech) {
      if (!this.loud++) this.loudSince = Date.now();
      this.loudUntil = Date.now();
      this.expectWords();
    }
  }
  private loud = 0;
  /** When it got loud, counted from the last words that arrived. */
  private loudSince: number | null = null;
  private loudUntil = 0;
  private wordsAt = 0;
  private quiet = 0;
  /** They've asked "Wie bitte?" and understood nothing since. */
  private asked = false;
  private replyComing = false;

  private answered() {
    this.replyComing = true;
    this.owed = "";
    this.cancel("unheard");
    this.loud = 0;
    this.loudSince = null;
    this.listening = 0;
  }

  /** Once some words have arrived, the line often answers without confirming them. */
  private get lostAfter() {
    return this.options.listenAgain && !this.unsure ? LISTEN_AFTER : LOST_AFTER;
  }

  private expectWords() {
    if (this.loud >= A_SECOND || this.early >= 1 || this.unsure) this.waitForWords(this.lostAfter);
    else if (this.loud >= SYLLABLE && this.options.listenAgain)
      this.waitForWords(LISTEN_AFTER, true);
  }

  /** maybe: it was so short that it may have been a cough. */
  private waitForWords(seconds: number, maybe = false) {
    // Before their first words nobody has been asked anything
    if (this.replyComing || this.speaking.partner || !this.partnerSince) return;
    if (this.state.phase === "thinking") this.theirTurn();
    this.after("unheard", seconds, () => this.notHeard(maybe));
  }

  /** Since when they were speaking, when the character started as well. */
  private alreadySpeaking: number | null = null;
  /** The same, once the character has stopped because of it. */
  private talkedOver: number | null = null;

  /** Where the sound begins that no words have arrived for. */
  private lostSince(): number | null {
    const from = this.voice && this.voice.from > this.wordsAt ? this.voice.from : this.loudSince;
    if (!from) return null;
    // Before that it's the character's own voice, unless the learner talked over it
    if (this.talkedOver !== null) return this.talkedOver - AROUND;
    return Math.max(from - AROUND, this.partnerUntil);
  }

  /** Which attempt to listen again still counts. 0: none, the words are there. */
  private listening = 0;
  private attempts = 0;
  /** The latest one for each turn. */
  private latest = new Map<number, number>();
  /** Until when the sound went that's being listened to. */
  private listeningTo = 0;
  /** When it found words. */
  private recoveredAt = 0;
  /** What the character was told without having to answer, because the learner went on. */
  private owed = "";

  private heardIn(from: number, until: number): Promise<string | null> {
    return Promise.race([
      this.options.listenAgain!(from, until).catch(() => null),
      new Promise<null>((late) => setTimeout(() => late(null), LISTEN_FOR * 1000)),
    ]);
  }

  /** Whoever wants the whole transcript waits for this too. */
  private recover(work: Promise<void>) {
    this.recovering.add(work);
    void work.finally(() => this.recovering.delete(work));
  }

  /** Whoever hangs up right after a sentence still finds it in the review. */
  private lastWords() {
    if (this.state.input === "text" || this.speaking.partner || this.listening) return;
    const since = this.lostSince();
    // What the line had understood by then is often only half of it
    if (this.options.listenAgain && since !== null && (this.unsure || this.loud >= SYLLABLE))
      this.recover(this.listenAgain(since, true));
    else if (this.unsure) this.learnerWasHeard(this.unsure, true);
  }

  /** Before anybody has to say it again, somebody else listens to what the microphone picked up. */
  private async listenAgain(since: number, maybe: boolean) {
    const voiceUntil = this.voice?.until ?? 0;
    if (this.listening && voiceUntil === this.listeningTo) return;
    this.listeningTo = voiceUntil;
    const attempt = (this.listening = ++this.attempts);
    this.theirTurn();
    const [began, loud] = [Date.now(), this.loud];
    // Silence at the end makes the machine invent words
    const until = Math.min(began, (voiceUntil > since ? voiceUntil : this.loudUntil) + AROUND);
    const at = this.learnerTurn() ?? this.reserve();
    this.latest.set(at, attempt);
    const before = this.log[at]!.text;
    const times = before ? null : this.times();
    let text = await this.heardIn(since, until);
    const over = this.closed || this.dropped || this.state.phase === "over";
    const stillThere = over && this.learnerTurn() === at;
    if (stillThere && wordsOf(this.unsure).length > wordsOf(text ?? "").length) text = this.unsure;
    if (attempt !== this.listening || over || this.speaking.partner) {
      // Too late for an answer, but it's what they said. Unless its words have come since,
      // or somebody is listening to a longer stretch of the same
      if (text && attempt === this.latest.get(at) && this.log[at]!.text === before) {
        this.filled = { text: joinSpeech(before, text, overPause), at: Date.now() };
        this.write(at, { text: this.filled.text, ...times });
      }
      if (attempt === this.listening) this.listening = 0;
      return;
    }
    this.listening = 0;
    // They've gone on speaking, so an answer has to wait
    const goesOn = this.stretch.from > began || this.loud > loud + 2;
    if (text) {
      const bye = this.writeDown(text, began);
      this.speaking.learner = goesOn;
      this.line?.tell(text, "learner", !goesOn && !bye);
      if (bye) this.line?.tell(this.options.answer.asides.leaving, "aside", !goesOn);
      if (goesOn) this.owed = text;
      else {
        this.recoveredAt = Date.now();
        // One look at a stretch of sound is enough
        this.voiced = 0;
        this.theirTurn();
      }
    } else if (!goesOn) {
      if (maybe && text !== null && !this.unsure) this.nothingMore();
      else this.askAgain();
    }
    if (!goesOn) return;
    this.cancel("answer");
    this.set({ phase: "hearing" });
    this.waitForWords(LISTEN_AFTER, true);
  }

  /** It was only a noise. */
  private nothingMore() {
    const { owed } = this;
    this.owed = "";
    this.forgetVoice();
    this.loud = 0;
    this.loudSince = null;
    this.talkedOver = null;
    this.speaking.learner = false;
    if (!owed) return this.yourTurn();
    this.line?.tell(owed, "learner", true);
    this.theirTurn();
  }

  /** When only half a sentence arrived, the other half still belongs in the review. */
  private async fillIn() {
    const last = this.log.at(-1);
    const { listenAgain } = this.options;
    if (!listenAgain || !this.voice || last?.role !== "learner" || !last.text) return;
    const { position, text } = last;
    const had = wordsOf(text);
    const seconds = this.voiced / A_SECOND;
    if (
      position < this.first ||
      seconds < HALF_HEARD.seconds ||
      had.length >= seconds * HALF_HEARD.wordsASecond
    )
      return;
    const { from, until } = this.voice;
    const all = await this.heardIn(Math.max(from - AROUND, this.partnerUntil), until + AROUND);
    if (!all) return;
    const found = wordsOf(all);
    const same = had.filter((word) => found.includes(word)).length;
    if (found.length < had.length * 1.5 || same < had.length * 0.6) return;
    // Or others have talked into it
    if (this.log[position]!.text !== text || this.clean.has(position)) return;
    this.filled = { text: all, at: Date.now() };
    // The end of it may have arrived in the meantime, as an answer of its own
    const next = this.log.slice(position + 1).find((turn) => turn.role === "learner" && turn.text);
    this.write(position, { text: (next && withoutEnd(all, next.text)) || all });
  }
  /** What was written down in full, and when. */
  private filled = { text: "", at: 0 };

  private notHeard(maybe = false) {
    const { phase } = this.state;
    if (
      phase === "over" ||
      this.state.input === "text" ||
      this.speaking.partner ||
      (this.byHand && phase === "hearing")
    )
      return;
    const since = this.lostSince();
    if (this.options.listenAgain && since !== null) this.recover(this.listenAgain(since, maybe));
    else if (this.options.listenAgain && maybe) this.nothingMore();
    else this.askAgain();
  }

  private askAgain() {
    // Half a sentence isn't what they said
    this.unsure = "";
    this.owed = "";
    this.forgetVoice();
    this.early = 0;
    this.loud = 0;
    this.loudSince = null;
    this.talkedOver = null;
    this.speaking.learner = false;
    this.set({ saying: "" });
    if (this.asked) {
      this.yourTurn();
      this.set({ notice: NOT_HEARD });
    } else {
      this.asksThem();
    }
  }

  /** "Wie bitte?" Now and then the line loses that too, and nobody would say anything. */
  private asksThem() {
    const ask = () => this.line?.say(this.options.answer.asides.again);
    this.asked = true;
    ask();
    this.theirTurn();
    const since = Date.now();
    this.after("asks", ASKS_WITHIN, () => {
      const quiet = Math.max(this.partnerSince, this.learnerSince, this.stretch.from) < since;
      if (quiet && this.asked && this.state.phase === "thinking") ask();
    });
  }

  /* ── writing it down ─────────────────────────────────────────────────── */

  private add(
    role: Turn["role"],
    text: string,
    times: Pick<LiveTurn, "seconds" | "thinking"> = { seconds: null, thinking: null },
  ): number {
    const position = this.log.length;
    this.log.push({ position, role, text, ...times });
    this.changed(position);
    return position;
  }

  private write(position: number, change: Partial<LiveTurn>) {
    this.log[position] = { ...this.log[position]!, ...change };
    this.changed(position);
  }

  private changed(position: number) {
    this.unsaved.add(position);
    this.show();
    this.after("save", 0.8, () => void this.store().catch(() => {}));
  }

  private show() {
    this.set({
      turns: this.log
        .filter((turn) => turn.text)
        .map(({ role, text }, i) => ({ position: i, role, text })),
    });
  }

  /** Resolves when the server has everything that was said so far. */
  async saved(): Promise<void> {
    await this.store();
    while (this.recovering.size) {
      await Promise.all(this.recovering);
      await this.store();
    }
  }

  /** An answer that may turn out to be cut off before anybody heard it. */
  private get justBegun(): number | null {
    const { answer } = this;
    if (!answer || answer.cut || !this.line) return null;
    return Date.now() - answer.since < HARDLY_HEARD * 1000 ? answer.at : null;
  }

  private store(): Promise<void> {
    this.saving = this.saving
      .catch(() => {})
      .then(async () => {
        for (let attempt = 0; ; attempt++) {
          const positions = [...this.unsaved].filter((at) => at !== this.justBegun);
          if (!positions.length) return;
          for (const position of positions) this.unsaved.delete(position);
          const turns = positions.map((at) => this.log[at]!).filter((turn) => turn.text);
          try {
            if (turns.length) await this.options.save(turns);
          } catch (error) {
            for (const position of positions) this.unsaved.add(position);
            if (attempt === 2) throw error;
            await new Promise((resolve) => setTimeout(resolve, 600 * (attempt + 1)));
          }
        }
      });
    return this.saving;
  }

  /* ── what the learner does ───────────────────────────────────────────── */

  /** How long they wait is settled when the call starts, so this one is for the next. */
  patience = 0;

  get turnsEnd() {
    return this.byHand ? "button" : "auto";
  }
  set turnsEnd(value: "auto" | "button") {
    this.byHand = value === "button";
    if (this.state.input === "text") return;
    if (!this.byHand) this.mute(false);
    else if (this.state.phase !== "hearing") this.mute(true);
  }

  private mute(muted: boolean) {
    // Nobody listens while it's off, so that time isn't speaking
    if (muted && this.voice && this.ears.speaking) this.voice.until = Date.now();
    this.ears.reset();
    this.line?.mute(muted || this.opening);
    this.set({ muted });
  }

  /** By hand: press to talk, press when done. Otherwise: microphone off and on. */
  toggleTalking() {
    if (!this.byHand) {
      this.mute(!this.state.muted);
      return;
    }
    if (this.state.phase === "hearing") {
      this.mute(true);
      this.theirTurn();
      if (this.options.listenAgain && this.lostSince() !== null)
        this.waitForWords(this.lostAfter, this.loud < A_SECOND && !this.unsure);
    } else {
      // Whoever taps wants to be heard, also in the middle of the first sentence
      if (this.partnerSince) this.opening = false;
      this.mute(false);
      this.listening = 0;
      this.cancel("answer", "goodbye", "unheard");
      this.set({ phase: "hearing", notice: null });
    }
  }

  /** On a call you just talk. By hand, that takes opening the microphone. */
  interrupt() {
    if (this.byHand && this.state.muted) this.toggleTalking();
  }

  async say(text: string): Promise<void> {
    if (this.state.phase === "over" || !this.line) return;
    this.stopListening();
    this.cancel("goodbye");
    this.add("learner", text);
    this.line?.tell(text, "learner", true);
    this.theirTurn();
  }

  /** "That's not what I said": they forget it and ask again, as anybody on the phone would. */
  async misheard(): Promise<void> {
    const wrong = this.log.findLast((turn) => turn.role === "learner" && turn.text);
    const mine = wrong && wrong.position >= this.first && wrong.text !== NOT_UNDERSTOOD;
    if (!mine || !this.line || this.state.phase !== "listening") return;
    this.stopListening();
    this.cancel("goodbye");
    this.leaving = false;
    this.write(wrong.position, { text: NOT_UNDERSTOOD });
    this.clean.delete(wrong.position);
    // The line may still come up with the same words
    this.recoveredAt = Date.now();
    this.line.tell(this.options.answer.asides.misheard, "aside", false);
    this.asksThem();
  }

  async setInput(input: "voice" | "text"): Promise<void> {
    if (input === this.state.input) return;
    if (input === "text") {
      this.stopListening();
      // Until they've picked up, there's nobody to write to
      const waiting = this.state.phase === "hearing" || this.state.phase === "thinking";
      if (waiting && this.line) this.yourTurn();
    }
    this.set({ input });
    this.mute(input === "text" || this.byHand);
  }

  private stopListening() {
    this.cancel("unheard", "answer");
    this.listening = 0;
    // Whatever is still found belongs to something they've given up on
    this.latest.clear();
    this.owed = "";
    this.early = 0;
    this.loud = 0;
    this.loudSince = null;
    this.talkedOver = null;
    this.guessed = null;
    this.unsure = "";
    this.forgetVoice();
    this.speaking.learner = false;
    this.asked = false;
    this.set({ saying: "" });
  }

  async repeat(): Promise<void> {
    if (this.state.phase !== "listening") return;
    this.line?.tell(this.options.answer.asides.slower, "aside", true);
    this.theirTurn();
  }

  /** They wait by themselves: silence is counted at the other end. */
  waitAgain() {}

  private hangUp() {
    for (const timer of this.timers.values()) clearTimeout(timer);
    this.options.onLoudness?.(0);
    this.line?.hangUp();
    this.line = null;
  }

  private drop(why: Dropped = "line") {
    if (this.closed || this.dropped || this.state.phase === "over") return;
    this.why = why;
    this.dropped = true;
    this.lastWords();
    this.hangUp();
    this.set({ phase: "thinking", live: "", saying: "" });
    void this.handOver();
  }

  get fallbackInput() {
    // Who taps to talk is always muted in between, and didn't ask for silence
    return this.state.muted && !this.byHand ? "text" : this.state.input;
  }

  /** What was said, where the server has it. The screen counts without the gaps. */
  get transcript(): Turn[] {
    return this.log
      .filter((turn) => turn.text)
      .map(({ position, role, text }) => ({ position, role, text }));
  }

  /** The next reply needs the whole transcript, even after a long outage. */
  private async handOver() {
    try {
      await this.saved();
    } catch {
      if (this.closed || this.state.phase === "over") return;
      this.set({ notice: "The line dropped. Trying to save your words…" });
      this.after("save", 5, () => void this.handOver());
      return;
    }
    if (!this.closed && this.state.phase !== "over") {
      this.options.dropped(this.fallbackInput, this.why);
    }
  }

  end() {
    if (this.closed || this.state.phase === "over") return;
    this.lastWords();
    this.hangUp();
    this.set({ phase: "over", live: "", saying: "" });
  }

  close() {
    this.hangUp();
    this.closed = true;
    this.listeners.clear();
  }
}
