/**
 * Speaks German with the device's own voices, sentence by sentence, so the
 * first one starts while the rest is still being written.
 */
import type { MotionValue } from "motion/react";

import type { Person } from "@/shared/api.ts";

import { loadVoices, pitchFor, voiceFor } from "./voices.ts";

export type SpeakerPerson = Pick<Person, "gender" | "age" | "seed">;

/** The part of a growing text that is complete enough to say. */
export function takeSentences(text: string, done: boolean): [ready: string[], rest: string] {
  const ready: string[] = [];
  let rest = text;
  for (;;) {
    // Not after a number or a common abbreviation: "um 8. Mai", "z. B.", "Dr. Klein"
    const match = /^(.*?[.!?…]["“”]?)\s+(?=\S)/s.exec(rest.replace(/^\s+/, ""));
    if (!match) break;
    let sentence = match[1]!;
    let after = rest.replace(/^\s+/, "").slice(match[0].length);
    while (/(\b\d+|\b(z|B|Dr|Nr|Str|ca|bzw|usw|Hr|Fr|St|u|a|d|h))\.$/.test(sentence)) {
      const next = /^(.*?[.!?…]["“”]?)(\s+(?=\S)|$)/s.exec(after);
      if (!next || (!done && next[2] === "")) return [ready, rest];
      sentence = `${sentence} ${next[1]!}`;
      after = after.slice(next[0].length);
    }
    ready.push(sentence.trim());
    rest = after;
  }
  if (done && rest.trim()) {
    ready.push(rest.trim());
    rest = "";
  }
  return [ready, rest];
}

export class Speaker {
  private queue: Promise<void> = Promise.resolve();
  private generation = 0;
  private timer: ReturnType<typeof setInterval> | undefined;
  private voices: SpeechSynthesisVoice[] = [];
  rate = 1;

  constructor(private mouth?: MotionValue<number>) {}

  /** Call from a click: browsers only let a page speak after one. */
  async wake(): Promise<{ german: boolean }> {
    if (typeof speechSynthesis === "undefined") return { german: false };
    speechSynthesis.cancel();
    const silent = new SpeechSynthesisUtterance(" ");
    silent.volume = 0;
    speechSynthesis.speak(silent);
    this.voices = await loadVoices();
    return { german: this.voices.length > 0 };
  }

  get canSpeak(): boolean {
    return this.voices.length > 0;
  }

  /** Adds something to say. Resolves when it has been said, or skipped. */
  say(text: string, person: SpeakerPerson): Promise<void> {
    const mine = this.generation;
    this.queue = this.queue.then(() =>
      mine === this.generation ? this.speak(text, person, mine) : undefined,
    );
    return this.queue;
  }

  private speak(text: string, person: SpeakerPerson, generation: number): Promise<void> {
    if (!this.voices.length) return Promise.resolve();
    return new Promise((resolve) => {
      const voice = voiceFor(this.voices, person);
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = "de-DE";
      if (voice) utterance.voice = voice;
      utterance.rate = this.rate;
      utterance.pitch = pitchFor(person, voice);
      let finished = false;
      const finish = () => {
        if (finished) return;
        finished = true;
        clearTimeout(guard);
        if (generation === this.generation) this.moveMouth(false);
        resolve();
      };
      utterance.onstart = () => this.moveMouth(true);
      utterance.onend = finish;
      utterance.onerror = finish;
      // Some browsers forget to say that they're done; nobody should wait forever
      const guard = setTimeout(finish, 3500 + (text.length * 110) / this.rate);
      speechSynthesis.speak(utterance);
    });
  }

  /** The browser doesn't share the sound of its voices, so the mouth moves to a plausible rhythm. */
  private moveMouth(on: boolean) {
    clearInterval(this.timer);
    if (!this.mouth) return;
    if (!on) {
      this.mouth.set(0);
      return;
    }
    let step = 0;
    this.timer = setInterval(() => {
      step++;
      this.mouth?.set(step % 7 === 0 ? 0.05 : 0.25 + Math.abs(Math.sin(step * 1.9)) * 0.75);
    }, 95);
  }

  stop() {
    this.generation++;
    this.queue = Promise.resolve();
    this.moveMouth(false);
    if (typeof speechSynthesis !== "undefined") speechSynthesis.cancel();
  }
}

let shared: Speaker | undefined;
const NARRATOR: SpeakerPerson = { gender: "female", age: 40, seed: 0 };

/** One sentence, right now: a word, an example, a dictation. */
export async function sayGerman(text: string, rate = 0.95): Promise<boolean> {
  shared ??= new Speaker();
  shared.stop();
  if (!shared.canSpeak) await shared.wake();
  if (!shared.canSpeak) return false;
  shared.rate = rate;
  await shared.say(text, NARRATOR);
  return true;
}

export function hush() {
  shared?.stop();
}
