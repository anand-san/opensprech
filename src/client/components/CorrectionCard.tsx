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
import type { Correction } from "@/shared/api.ts";
import { isTopicId, topicTitle } from "@/shared/content/topics.ts";

import { Morph } from "../art/Morph.tsx";
import { Explained } from "./bits.tsx";
import { SayButton } from "./SayButton.tsx";
import { SpeakIt } from "./SpeakIt.tsx";

const WEIGHTS: Record<
  Correction["weight"],
  { tone: "danger" | "warning" | "neutral"; text: string }
> = {
  blocks: { tone: "danger", text: "People may misunderstand" },
  noticeable: { tone: "warning", text: "People notice" },
  small: { tone: "neutral", text: "A detail" },
};

/**
 * One mistake. It shows what was said, then puts it right in front of you:
 * watching the verb move to the end explains more than a rule does.
 */
export function CorrectionCard({
  correction,
  speech = true,
}: {
  correction: Correction;
  /** Offer to say it right. Not for writing. */
  speech?: boolean;
}) {
  const ref = useRef<HTMLLIElement>(null);
  const seen = useInView(ref, { once: true, amount: 0.7 });
  const [corrected, setCorrected] = useState(false);
  useEffect(() => {
    if (!seen) return;
    const timer = setTimeout(() => setCorrected(true), 1100);
    return () => clearTimeout(timer);
  }, [seen]);
  const { wrong, right, topic, why, weight } = correction;
  return (
    <Card asChild className="gap-4 md:flex-row md:items-start md:gap-6 md:p-6">
      <li ref={ref}>
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <Text as="p" variant="title-1" className="font-medium">
            <Morph wrong={wrong} right={right} corrected={corrected} />
          </Text>
          <Explained tone="secondary">{why}</Explained>
          <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-2">
            <Badge tone={WEIGHTS[weight].tone}>{WEIGHTS[weight].text}</Badge>
            {isTopicId(topic) && (
              <Button variant="link" className="text-subhead" asChild>
                <Link to={`/app/train/${topic}`}>{topicTitle(topic)}</Link>
              </Button>
            )}
          </div>
        </div>
        <div className="flex flex-wrap items-start gap-x-1 gap-y-2 md:max-w-64 md:justify-end">
          {speech && <SpeakIt target={right} label="Say it right" />}
          <SayButton text={right} />
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                size="sm"
                variant="plain"
                tone="neutral"
                icon
                aria-pressed={!corrected}
                aria-label="Show what I said"
                className={corrected ? "text-ink-secondary" : "text-die-ink"}
                onClick={() => setCorrected(!corrected)}
              >
                <Undo2 />
              </Button>
            </TooltipTrigger>
            <TooltipContent>{corrected ? "What I said" : "Corrected"}</TooltipContent>
          </Tooltip>
        </div>
      </li>
    </Card>
  );
}
