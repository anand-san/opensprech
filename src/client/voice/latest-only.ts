/**
 * Somebody pauses, their answer is written, and then they add something. If they began
 * to before the answer was there, Vapi says that answer and then a second one, one after
 * the other. No setting prevents it, and the first one can't be stopped before it begins.
 * So it begins without sound and is stopped at once. The second one goes with it, because
 * it isn't written yet, and they're asked for one answer to everything.
 */
import type { Dial, Line, LineEvent } from "./line.ts";

/** An answer is planned in pieces that come right after each other. */
const SAME_PLAN = 350;
/** Until the line has dropped everything. */
const SETTLED = 300;
/** The second answer was just being written after all: until it's far enough to be dropped too. */
const WRITTEN = 800;
/** Now and then the line ignores the question. By now it would have answered. */
const ASK_AGAIN = 2800;
const ASK_AT_MOST = 3;
/** Talk that never stops is the next table's, and nobody should wait for its end without a sound. */
const TALKING_AT_MOST = 5;
/** However much they add or the next table says: after this, whatever comes is heard. */
const SILENT_AT_MOST = 20_000;
/** Between writing an answer and beginning to say it. In test calls it was more for 1190 of 1200 answers. */
const VOICE_TAKES = 700;

/** What's understood of them this soon was still the answer before. */
const LATE_WORDS = 800;

const wordsOf = (text: string): string[] => text.toLowerCase().match(/[\p{L}\d]+/gu) ?? [];

/** Whether there's anything in these words that wasn't in the ones before. */
const saysMore = (text: string, known: string): boolean => {
  const had = new Set(wordsOf(known));
  return wordsOf(text).some((word) => !had.has(word));
};

/** answerAll: tells the character to answer everything that was said last. */
export const latestOnly =
  (dial: Dial, answerAll: string): Dial =>
  async (url, on) => {
    let line: Line | undefined;
    /** Written, but not begun yet. */
    let planned: { turn: number; since: number; at: number; second: boolean } | null = null;
    /** The learner has said more since. */
    let outdated = false;
    /** What the learner was understood to say, not final yet. The planned answer knows about it. */
    let unsure = "";
    let known = "";
    let heardAt = 0;
    /** An answer was stopped, and the next one hasn't begun. */
    let waiting = false;
    let waitingSince = 0;
    let stopped: number | null = null;
    /** What's planned from now on is the answer to everything. */
    let asked = false;
    /** They're speaking, as far as anybody else knows. */
    let speaking = false;
    /** When an answer began that came in place of another. */
    let began = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const after = (ms: number, run: () => void) => {
      clearTimeout(timer);
      timer = setTimeout(run, ms);
    };

    const giveUp = () => {
      waiting = false;
      stopped = null;
      line?.silence(false);
    };

    /** One answer to everything. Unless they're still speaking: then the line answers by itself, usually. */
    const ask = (times = 1, talked = 0) => {
      asked = true;
      const talking = unsure !== "" && Date.now() - heardAt < ASK_AGAIN && talked < TALKING_AT_MOST;
      if (!talking) line?.tell(answerAll, "aside", true);
      after(ASK_AGAIN, () => {
        if (talking) ask(times, talked + 1);
        else if (times < ASK_AT_MOST) ask(times + 1, talked);
        else giveUp();
      });
    };

    const cut = () => {
      line?.say(" ", true);
      after(SETTLED, () => ask());
    };

    const stop = (turn: number, second = false) => {
      stopped = turn;
      if (!waiting) waitingSince = Date.now();
      waiting = true;
      asked = false;
      planned = null;
      outdated = false;
      line?.silence(true);
      cut();
      if (second) after(WRITTEN, cut);
    };

    const begins = (event: LineEvent) => {
      const enough = waiting && Date.now() - waitingSince > SILENT_AT_MOST;
      if (planned && outdated && !enough) return stop(planned.turn);
      // Too soon for the second one: it's the first that begins
      if (!enough && planned?.second && Date.now() - planned.since < VOICE_TAKES)
        return stop(planned.turn, true);
      if (waiting) {
        // Only the end of what was stopped
        if (!planned) return;
        clearTimeout(timer);
        waiting = false;
        began = Date.now();
        line?.silence(false);
      }
      planned = null;
      outdated = false;
      speaking = true;
      on(event);
    };

    line = await dial(url, (event) => {
      switch (event.type) {
        case "plans": {
          const now = Date.now();
          if (waiting && !planned && (!asked || event.turn === stopped)) {
            if (!asked) after(WRITTEN, cut);
            return;
          }
          if (!speaking) {
            // Now it only has to begin
            if (waiting) after(2 * ASK_AGAIN, giveUp);
            if (planned?.turn === event.turn && now - planned.at < SAME_PLAN) planned.at = now;
            else {
              // The one before may have been about to begin
              planned = { turn: event.turn, since: now, at: now, second: outdated };
              outdated = false;
              known = unsure;
            }
          }
          return on(event);
        }
        case "says":
          if (!waiting && event.turn !== stopped) on(event);
          return;
        case "loudness":
          return on(waiting ? { ...event, level: 0 } : event);
        case "speech":
          if (event.role === "learner") return on(event);
          if (event.on) return begins(event);
          if (!speaking) return;
          speaking = false;
          return on(event);
        case "heard":
          if (event.role === "partner") {
            if (!waiting && Date.now() - began > LATE_WORDS) on(event);
            return;
          }
          if (planned && saysMore(event.text, known)) outdated = true;
          unsure = event.final ? "" : event.text;
          heardAt = Date.now();
          return on(event);
        case "interrupted":
          // That was us
          if (!waiting) on(event);
          return;
        case "over":
          clearTimeout(timer);
          return on(event);
      }
    });
    const inner = line;
    return {
      ...inner,
      hangUp: () => {
        clearTimeout(timer);
        inner.hangUp();
      },
    };
  };
