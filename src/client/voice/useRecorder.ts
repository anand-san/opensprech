import { useCallback, useEffect, useRef, useState } from "react";

import { settings } from "../lib/settings.ts";
import { Mic, MicError } from "./mic.ts";
import { hush } from "./speaker.ts";

type RecorderState = "idle" | "opening" | "listening" | "hearing";

/** Records one sentence: listens until the speaker has finished, then lets the microphone go. */
export function useRecorder(onDone: (wav: Blob) => void) {
  const [state, setState] = useState<RecorderState>("idle");
  const [problem, setProblem] = useState<string>();
  const mic = useRef<Mic | null>(null);
  const done = useRef(onDone);
  useEffect(() => {
    done.current = onDone;
  });

  const stop = useCallback(() => {
    mic.current?.close();
    mic.current = null;
    setState("idle");
  }, []);
  useEffect(() => stop, [stop]);

  const start = useCallback(async () => {
    setProblem(undefined);
    setState("opening");
    hush();
    try {
      const opened = await Mic.open(
        {
          onStart: () => setState("hearing"),
          onTurn: ({ wav }) => {
            stop();
            done.current(wav);
          },
        },
        Math.min(settings.get().patience, 1.6),
      );
      mic.current = opened;
      opened.listen();
      setState("listening");
    } catch (error) {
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
