/**
 * The microphone: listens, notices when somebody speaks, and hands over each
 * turn as a WAV. Nothing is recorded while it isn't listening, and nothing is
 * kept.
 */
import { Ears, loudness, LOUDEST } from "./ears.ts";
import { downsample, RATE, toWav } from "./wav.ts";

const BLOCK = 0.032;
/** Kept from before speech was noticed, so the first syllable isn't cut off. */
const PREROLL = Math.round(0.35 / BLOCK);
/** One upload is at most this long; longer speech arrives in parts. */
const MAX_SECONDS = 28;

export interface Heard {
  wav: Blob;
  /** Seconds between being allowed to speak and speaking. */
  thinking: number | null;
  /** The speaker hasn't finished: this is only a part. */
  more: boolean;
}

export interface MicHandlers {
  onLevel?: (level: number) => void;
  onStart?: () => void;
  onTurn: (heard: Heard) => void;
}

export type MicProblem = "denied" | "missing" | "unsupported";
export class MicError extends Error {
  constructor(readonly problem: MicProblem) {
    super(problem);
  }
}

/** Asks for the microphone. Throws a MicError that says why there isn't one. */
export async function openMicrophone(): Promise<MediaStream> {
  if (!navigator.mediaDevices?.getUserMedia) throw new MicError("unsupported");
  try {
    return await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
    });
  } catch (error) {
    const name = error instanceof DOMException ? error.name : "";
    throw new MicError(name === "NotFoundError" ? "missing" : "denied");
  }
}

/** Reports how loud a microphone is, 0 to 1, until it's stopped. */
export function watchLevel(stream: MediaStream, onLevel: (level: number) => void): () => void {
  const context = new AudioContext();
  const analyser = context.createAnalyser();
  analyser.fftSize = 1024;
  context.createMediaStreamSource(stream).connect(analyser);
  const samples = new Float32Array(analyser.fftSize);
  const timer = setInterval(() => {
    analyser.getFloatTimeDomainData(samples);
    onLevel(Math.min(1, loudness(samples) * LOUDEST));
  }, 50);
  return () => {
    clearInterval(timer);
    onLevel(0);
    void context.close();
  };
}

export class Mic {
  private ears: Ears;
  private before: Float32Array[] = [];
  private taking: Float32Array[] = [];
  private mode: "off" | "auto" | "held" = "off";
  private listeningSince = 0;
  private thinking: number | null = null;

  private constructor(
    private context: AudioContext,
    private stream: MediaStream,
    private handlers: MicHandlers,
    patience: number,
  ) {
    this.ears = new Ears({ patience, blockSeconds: BLOCK });
  }

  static async open(handlers: MicHandlers, patience: number): Promise<Mic> {
    if (typeof AudioWorkletNode === "undefined") throw new MicError("unsupported");
    const stream = await openMicrophone();
    const context = new AudioContext();
    try {
      await context.audioWorklet.addModule("/mic-worklet.js");
      if (context.state === "suspended") await context.resume();
    } catch {
      for (const track of stream.getTracks()) track.stop();
      void context.close();
      throw new MicError("unsupported");
    }
    const mic = new Mic(context, stream, handlers, patience);
    const node = new AudioWorkletNode(context, "mic");
    node.port.onmessage = (event: MessageEvent<Float32Array>) => mic.block(event.data);
    context.createMediaStreamSource(stream).connect(node);
    // Without a destination some browsers never run the worklet; silence keeps it going
    const silence = context.createGain();
    silence.gain.value = 0;
    node.connect(silence).connect(context.destination);
    return mic;
  }

  set patience(seconds: number) {
    this.ears.patience = seconds;
  }

  /** Hands-free: turns begin and end by themselves. */
  listen() {
    if (this.mode === "auto") return;
    this.mode = "auto";
    this.ears.reset();
    this.taking = [];
    this.thinking = null;
    this.listeningSince = performance.now();
  }

  /** Push to talk: everything between hold and release is one turn. */
  hold() {
    this.mode = "held";
    this.taking = [...this.before];
    this.thinking = this.listeningSince ? (performance.now() - this.listeningSince) / 1000 : null;
    this.handlers.onStart?.();
  }

  release() {
    if (this.mode === "off") return;
    this.mode = "off";
    this.ears.reset();
    this.deliver(false);
  }

  /** Marks the moment it became the learner's turn, for push to talk. */
  yourTurn() {
    this.listeningSince = performance.now();
  }

  pause() {
    this.mode = "off";
    this.taking = [];
    this.ears.reset();
    this.handlers.onLevel?.(0);
  }

  close() {
    this.mode = "off";
    for (const track of this.stream.getTracks()) track.stop();
    void this.context.close();
  }

  private block(samples: Float32Array) {
    this.before.push(samples);
    if (this.before.length > PREROLL) this.before.shift();
    if (this.mode === "off") return;
    const rms = loudness(samples);
    this.handlers.onLevel?.(Math.min(1, rms * LOUDEST));

    if (this.mode === "held") {
      this.taking.push(samples);
      if (this.taking.length * BLOCK >= MAX_SECONDS) this.deliver(true);
      return;
    }
    const event = this.ears.hear(rms);
    if (event === "start") {
      this.taking = [...this.before];
      this.thinking = Math.max(0, (performance.now() - this.listeningSince) / 1000 - 0.15);
      this.handlers.onStart?.();
      return;
    }
    if (this.ears.speaking) this.taking.push(samples);
    if (event === "end") {
      this.mode = "off";
      this.deliver(false);
    } else if (this.ears.speaking && this.taking.length * BLOCK >= MAX_SECONDS) {
      this.deliver(true);
    }
  }

  private deliver(more: boolean) {
    const blocks = this.taking;
    this.taking = [];
    const length = blocks.reduce((sum, b) => sum + b.length, 0);
    const all = new Float32Array(length);
    let at = 0;
    for (const b of blocks) {
      all.set(b, at);
      at += b.length;
    }
    this.handlers.onLevel?.(0);
    this.handlers.onTurn({
      wav: toWav(downsample(all, this.context.sampleRate, RATE)),
      thinking: this.thinking,
      more,
    });
    this.thinking = null;
  }
}
