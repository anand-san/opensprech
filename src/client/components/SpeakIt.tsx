/** Say a sentence, and see which words came across. */
import { useMutation } from "@tanstack/react-query";
import { Check, Mic, Square } from "lucide-react";
import { motion } from "motion/react";

import { Button, Text, cn, springs } from "@/design-system";
import type { SpeechCheck } from "@/shared/api.ts";

import { api, messageOf } from "../lib/api.ts";
import { settings } from "../lib/settings.ts";
import { right } from "../voice/sounds.ts";
import { useRecorder } from "../voice/useRecorder.ts";

export function SpeakIt({
  target,
  label = "Say it",
  onResult,
  size = "sm",
  variant = "tinted",
}: {
  target: string;
  label?: string;
  onResult?: (result: SpeechCheck) => void;
  size?: "sm" | "md" | "lg";
  /** Filled where saying it is what the page is for. */
  variant?: "tinted" | "filled";
}) {
  const check = useMutation({
    mutationFn: (wav: Blob) => api.checkSpeech(target, wav),
    onSuccess: (result) => {
      if (result.correct && settings.get().sounds) right();
      onResult?.(result);
    },
  });
  const recorder = useRecorder((wav) => check.mutate(wav));
  const recording = recorder.state === "listening" || recorder.state === "hearing";
  const result = check.data;
  return (
    <div className="flex flex-col items-start gap-2">
      <Button
        size={size}
        variant={variant}
        tone={recording ? "danger" : "accent"}
        loading={recorder.state === "opening" || check.isPending}
        aria-label={recording ? "Listening. Stop" : undefined}
        onClick={() => {
          if (recording) recorder.stop();
          else {
            check.reset();
            void recorder.start();
          }
        }}
      >
        {recording ? <Square /> : result?.correct ? <Check /> : <Mic />}
        {recording
          ? recorder.state === "hearing"
            ? "Listening"
            : "Speak now"
          : result
            ? result.correct
              ? "Again"
              : "Try again"
            : label}
      </Button>
      {result && (
        <div role="status">
          {result.correct ? (
            <Text variant="subhead" tone="success">
              Every word came across.
            </Text>
          ) : result.heard ? (
            <p lang="de" className="flex flex-wrap gap-x-[0.3em] text-subhead">
              {result.words.map(({ word, ok }, i) => (
                <motion.span
                  key={i}
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ ...springs.default, delay: i * 0.04 }}
                  className={cn(ok ? "text-success" : "text-danger underline decoration-dotted")}
                >
                  {word}
                  {!ok && <span className="sr-only"> (not heard)</span>}
                </motion.span>
              ))}
            </p>
          ) : (
            <Text variant="subhead" tone="secondary">
              Nothing came through. A little louder?
            </Text>
          )}
        </div>
      )}
      {(recorder.problem || check.error) && (
        <Text variant="subhead" tone="danger" role="alert">
          {recorder.problem ?? messageOf(check.error)}
        </Text>
      )}
    </div>
  );
}
