/** Small sounds, made on the spot: a phone that rings, a line that opens and closes. */
let context: AudioContext | undefined;

function tone(frequencies: number[], at: number, length: number, volume = 0.05) {
  context ??= new AudioContext();
  const start = context.currentTime + at;
  const gain = context.createGain();
  gain.gain.setValueAtTime(0, start);
  gain.gain.linearRampToValueAtTime(volume, start + 0.02);
  gain.gain.setValueAtTime(volume, start + length - 0.04);
  gain.gain.linearRampToValueAtTime(0, start + length);
  gain.connect(context.destination);
  for (const frequency of frequencies) {
    const oscillator = context.createOscillator();
    oscillator.frequency.value = frequency;
    oscillator.connect(gain);
    oscillator.start(start);
    oscillator.stop(start + length);
  }
}

const pause = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** The German dial tone: 425 Hz, one second on. */
export async function dial(): Promise<void> {
  tone([425], 0, 1);
  await pause(1500);
}

export function ring(): () => void {
  const once = () => {
    for (let i = 0; i < 6; i++) tone([i % 2 ? 660 : 880], i * 0.09, 0.09, 0.04);
  };
  once();
  const timer = setInterval(once, 2200);
  return () => clearInterval(timer);
}

export function hangUp() {
  tone([425], 0, 0.16);
  tone([425], 0.28, 0.16);
}

export function right() {
  tone([660], 0, 0.09, 0.035);
  tone([880], 0.08, 0.14, 0.035);
}

export function wrong() {
  tone([220], 0, 0.18, 0.04);
}
