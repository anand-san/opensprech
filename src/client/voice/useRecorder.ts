import { useCallback, useEffect, useRef, useState } from "react";

import { settings } from "../lib/settings.ts";
import { Mic, MicError } from "./mic.ts";
import { hush } from "./speaker.ts";

type RecorderState = "idle" | "opening" | "listening" | "hearing";

/** Long enough to remember a sentence, short enough to notice a dead microphone. */
const SILENT_MS = 8000;

/** Records one sentence: listens until the speaker has finished, then lets the microphone go. */
export function useRecorder(onDone: (wav: Blob) => void) {
  const [state, setState] = useState<RecorderState>("idle");
  const [problem, setProblem] = useState<string>();
  const mic = useRef<Mic | null>(null);
  /** Goes up with every stop, so a microphone that opens too late is closed again. */
  const stops = useRef(0);
  const silence = useRef<ReturnType<typeof setTimeout>>(undefined);
  const done = useRef(onDone);
  useEffect(() => {
    done.current = onDone;
  });

  const stop = useCallback(() => {
    stops.current++;
    clearTimeout(silence.current);
    mic.current?.close();
    mic.current = null;
    setState("idle");
  }, []);
  useEffect(() => stop, [stop]);

  const start = useCallback(async () => {
    setProblem(undefined);
    setState("opening");
    hush();
    const before = stops.current;
    try {
      const opened = await Mic.open(
        {
          onStart: () => {
            clearTimeout(silence.current);
            setState("hearing");
          },
          onTurn: ({ wav }) => {
            stop();
            done.current(wav);
          },
        },
        Math.min(settings.get().patience, 1.6),
      );
      if (stops.current !== before) {
        opened.close();
        return;
      }
      mic.current = opened;
      opened.listen();
      setState("listening");
      silence.current = setTimeout(() => {
        stop();
        setProblem("Nothing came through. A little louder?");
      }, SILENT_MS);
    } catch (error) {
      if (stops.current !== before) return;
      setState("idle");
      setProblem(
        error instanceof MicError && error.problem === "denied"
          ? "The microphone is blocked. Allow it in the browser's address bar."
          : "No microphone that this browser can use.",
      );
    }
  }, [stop]);

  return { state, problem, start, stop };
}
