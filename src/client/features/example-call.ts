/**
 * "Hear 20 seconds of a call": a recorded example for people who want to know
 * what it's like before they talk. The button is only there once the recording
 * is: src/client/assets/example-call.mp3. Both voices are AI, never a learner's.
 */
import { useEffect, useRef, useState } from "react";

import { track } from "../lib/analytics.ts";

/** What's said, and the second it starts at. Adjust `at` to the recording. */
export const EXAMPLE_CALL: { who: "them" | "you"; de: string; at: number }[] = [
  { who: "them", de: "Hausverwaltung, Neumann, guten Tag.", at: 0 },
  { who: "you", de: "Guten Tag. Ich rufe an, weil meine Heizung ist kaputt.", at: 2.6 },
  { who: "them", de: "Oh je. Seit wann denn?", at: 6.8 },
  { who: "you", de: "Seit … Moment …", at: 8.8 },
  { who: "them", de: "Kein Problem, lassen Sie sich Zeit.", at: 12.4 },
  { who: "you", de: "Seit Sonntag.", at: 14.8 },
  { who: "them", de: "Verstehe. Ist das nur bei Ihnen so oder im ganzen Haus?", at: 16.4 },
];

/** Looked up when the app is built, so nobody's browser asks for a file that isn't there. */
const RECORDING: string | undefined = Object.values(
  import.meta.glob<string>("../assets/example-call.mp3", {
    eager: true,
    query: "?url",
    import: "default",
  }),
)[0];

/** The line being said at that second. */
export const lineAt = (seconds: number) =>
  EXAMPLE_CALL.findLast((line) => line.at <= seconds) ?? EXAMPLE_CALL[0]!;

export function useExampleCall({ onEnd }: { onEnd: () => void }) {
  const audio = useRef<HTMLAudioElement>(null);
  const [line, setLine] = useState<(typeof EXAMPLE_CALL)[number]>();
  const [failed, setFailed] = useState(false);

  useEffect(
    () => () => {
      if (!audio.current) return;
      audio.current.onended = audio.current.onerror = audio.current.ontimeupdate = null;
      audio.current.pause();
    },
    [],
  );

  function stop() {
    audio.current?.pause();
    setLine(undefined);
  }

  function play() {
    if (!RECORDING) return;
    const sound = (audio.current ??= new Audio(RECORDING));
    sound.ontimeupdate = () => !sound.paused && setLine(lineAt(sound.currentTime));
    sound.onended = () => {
      setLine(undefined);
      onEnd();
    };
    const broken = () => {
      setLine(undefined);
      setFailed(true);
    };
    sound.onerror = broken;
    sound.currentTime = 0;
    setFailed(false);
    setLine(EXAMPLE_CALL[0]);
    track("example call played");
    sound.play().catch((error: unknown) => {
      // Stopped before it began
      if (error instanceof DOMException && error.name === "AbortError") return;
      broken();
    });
  }

  return { ready: RECORDING !== undefined, line, failed, play, stop };
}
