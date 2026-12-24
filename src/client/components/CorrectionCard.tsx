import { useMutation } from "@tanstack/react-query";
import { Undo2 } from "lucide-react";
import { useInView } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router";

import {
  Badge,
  Button,
  Card,
  Text,
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/design-system";
import type { Card as Flashcard, Correction, SpeechCheck } from "@/shared/api.ts";
import { isTopicId, topicTitle } from "@/shared/content/topics.ts";

import { Morph } from "../art/Morph.tsx";
import { api } from "../lib/api.ts";
import { practised } from "../lib/queries.ts";
import { Explained } from "./bits.tsx";
import { SayButton } from "./SayButton.tsx";
import { SpeakIt } from "./SpeakIt.tsx";

/**
 * One mistake. It shows what was said, then puts it right in front of you:
 * watching the verb move to the end explains more than a rule does.
 */
export function CorrectionCard({
  correction,
  speech = true,
  card,
  onDismiss,
}: {
  correction: Correction;
  /** Offer to say it right. Not for writing. */
  speech?: boolean;
  /** The card it's on. With one, saying it right leads to saying it from memory. */
  card?: Flashcard;
  onDismiss?: () => void;
}) {
  const ref = useRef<HTMLLIElement>(null);
  const seen = useInView(ref, { once: true, amount: 0.7 });
  const [corrected, setCorrected] = useState(false);
  useEffect(() => {
    if (!seen) return;
    const timer = setTimeout(() => setCorrected(true), 1100);
    return () => clearTimeout(timer);
  }, [seen]);
  // Said right once, with the answer in view. That's reading: now from memory
  const [step, setStep] = useState<"look" | "recall" | "known">("look");
  const [tries, setTries] = useState(0);
  const save = useMutation({
    mutationFn: (id: string) => api.reviewCard(id, "good"),
    onSuccess: () => practised("cards"),
  });
  const { topic, why, weight } = correction;
  const { wrong, right } =
    step === "look" || !card ? correction : { wrong: card.wrong!, right: card.front };

  function said({ correct }: SpeechCheck) {
    if (!correct) {
      setTries(tries + 1);
      return;
    }
    if (step === "look" && card) {
      setTries(0);
      setCorrected(false);
      setStep("recall");
    }
    if (step === "recall") {
      setCorrected(true);
      setStep("known");
      // A wrong try shows the sentence. After that it's reading again
      if (!tries && card && card.reps === 0) save.mutate(card.id);
    }
  }
  return (
    <Card
      asChild
      className="gap-4 md:grid md:grid-cols-[1fr_auto] md:items-start md:gap-x-6 md:gap-y-3 md:p-6"
    >
      <li ref={ref}>
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          {step !== "look" && (
            <Text variant="subhead" tone="secondary" className="font-medium" role="status">
              {step === "recall"
                ? "Now without looking. How does it go?"
                : "From memory. That one is yours."}
            </Text>
          )}
          <Text as="div" variant="title-1" className="font-medium">
            {/* A new sentence, not the old one with its words on the move */}
            <Morph key={wrong} wrong={wrong} right={right} corrected={corrected} />
          </Text>
          {step !== "recall" && <Explained tone="secondary">{why}</Explained>}
        </div>
        <div className="flex flex-wrap items-start gap-x-1 gap-y-2 md:max-w-64 md:justify-end">
          {speech && (
            <SpeakIt
              key={step === "look" ? "look" : "recall"}
              target={right}
              label={step === "look" ? "Say it right" : "Say it"}
              onResult={said}
            />
          )}
          {step !== "recall" && <SayButton text={right} />}
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                size="sm"
                variant="plain"
                tone="neutral"
                icon
                aria-pressed={!corrected}
                aria-label={step === "recall" ? "Show me" : "Show what I said"}
                className={corrected ? "text-ink-secondary" : "text-die-ink"}
                onClick={() => {
                  // Peeking is fine, it just doesn't count as remembering
                  if (step === "recall") setTries(tries + 1);
                  setCorrected(!corrected);
                }}
              >
                <Undo2 />
              </Button>
            </TooltipTrigger>
            <TooltipContent>{corrected ? "What I said" : "Corrected"}</TooltipContent>
          </Tooltip>
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          {weight === "blocks" && <Badge tone="danger">People may misunderstand</Badge>}
          {isTopicId(topic) && (
            <Button variant="link" className="text-subhead" asChild>
              <Link to={`/app/train/${topic}`}>{topicTitle(topic)}</Link>
            </Button>
          )}
          {onDismiss && step === "look" && (
            <Button
              variant="link"
              tone="neutral"
              className="text-subhead text-ink-secondary"
              onClick={onDismiss}
            >
              I didn't say that
            </Button>
          )}
        </div>
      </li>
    </Card>
  );
}
