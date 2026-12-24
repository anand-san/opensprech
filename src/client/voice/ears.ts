/**
 * Decides when somebody is speaking, from the loudness of 32 ms blocks. It
 * learns how loud the room is and waits for something clearly above that.
 * Pure logic, so it's tested without a microphone.
 */
export interface EarsOptions {
  /** Seconds of silence that end a turn. */
  patience: number;
  blockSeconds: number;
}

export type EarsEvent = "start" | "end" | null;

/** Speech has to last this long to count: a cough or a click doesn't. */
const ONSET = 0.13;

export class Ears {
  private floor = 0.006;
  private loud = 0;
  private quiet = 0;
  speaking = false;
  /** Seconds since speech began. */
  spoken = 0;

  constructor(private options: EarsOptions) {}

  set patience(seconds: number) {
    this.options.patience = seconds;
  }

  hear(rms: number): EarsEvent {
    const { blockSeconds, patience } = this.options;
    // Easier to stay "speaking" than to start: word endings are quiet
    const threshold = Math.max(
      this.floor * (this.speaking ? 2 : 3.2),
      this.speaking ? 0.007 : 0.012,
    );
    const isLoud = rms > threshold;
    if (!this.speaking) {
      // The room's level: falls fast, rises slowly
      this.floor += (rms - this.floor) * (rms < this.floor ? 0.2 : 0.02);
      this.floor = Math.min(0.05, Math.max(0.0008, this.floor));
      this.loud = isLoud ? this.loud + blockSeconds : Math.max(0, this.loud - blockSeconds * 2);
      if (this.loud >= ONSET) {
        this.speaking = true;
        this.spoken = this.loud;
        this.quiet = 0;
        return "start";
      }
      return null;
    }
    this.spoken += blockSeconds;
    this.quiet = isLoud ? 0 : this.quiet + blockSeconds;
    if (this.quiet >= patience) {
      this.reset();
      return "end";
    }
    return null;
  }

  reset() {
    this.speaking = false;
    this.loud = 0;
    this.quiet = 0;
    this.spoken = 0;
  }
}

/** On the screen, loudness goes from 0 to 1: this many times what's measured. */
export const LOUDEST = 9;

/** What's around somebody at one moment: everything, and only what's as high as voices. */
export interface Around {
  all: number;
  voices: number;
}
/** Even talk as faint as this ends up in the learner's mouth. */
const TALK = 0.0012;
/** Talk goes up and down by more than this. A fan hums along, and nobody takes it for words. */
const SWING = 0.17;
/** So many people at once that it hardly goes up and down any more. */
const CROWD = 0.02;

/**
 * How loud other people, a café or a television are, while nobody has been asked
 * anything yet. The call then gets a filter, which at home would cost quiet
 * words. A click or a cough isn't enough. 0: no talk.
 */
export function roomLevel(moments: Around[]): number {
  const mean = (values: number[]) => values.reduce((sum, v) => sum + v, 0) / values.length;
  const loud = moments.filter(({ voices }) => voices > TALK);
  if (!loud.length || loud.length < moments.length * 0.4) return 0;
  const voices = moments.map((moment) => moment.voices);
  const level = mean(voices);
  const swing = Math.sqrt(mean(voices.map((v) => (v - level) ** 2))) / level;
  return swing > SWING || level > CROWD ? mean(loud.map(({ all }) => all)) : 0;
}

export function loudness(samples: Float32Array): number {
  let sum = 0;
  for (const s of samples) sum += s * s;
  return Math.sqrt(sum / samples.length);
}
