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

/** Other people, a café, a television: the call then needs a filter that costs quiet words at home. */
const LOUD_ROOM = 0.005;

/**
 * How loud it is around somebody who hasn't been asked anything yet. A click or
 * a cough doesn't make a loud room, a conversation at the next table does, also
 * with its pauses. 0: quiet.
 */
export function roomLevel(moments: number[]): number {
  const loud = moments.filter((level) => level > LOUD_ROOM);
  if (!loud.length || loud.length < moments.length * 0.4) return 0;
  return loud.reduce((sum, level) => sum + level, 0) / loud.length;
}

export function loudness(samples: Float32Array): number {
  let sum = 0;
  for (const s of samples) sum += s * s;
  return Math.sqrt(sum / samples.length);
}
