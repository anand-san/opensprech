/** Scores, shown as what they are: an estimate with a range, and the reasons for it. */
import { motion } from "motion/react";

import { Card, Text, cn, springs } from "@/design-system";
import type { ExamFeedback } from "@/shared/api.ts";
import {
  type Band,
  BAND_POINTS,
  CRITERIA,
  type Criterion,
  EXAM_BY_ID,
} from "@/shared/content/exams.ts";

import { Explained } from "../components/bits.tsx";

/** 0 to 100 with the pass mark drawn in. The bar is a range, because the estimate is one. */
export function RangeBar({
  low,
  high,
  pass,
  className,
}: {
  low: number;
  high: number;
  pass: number;
  className?: string;
}) {
  return (
    <div
      role="img"
      aria-label={`Between ${low} and ${high} percent. You need ${pass}.`}
      className={cn("relative h-4 w-full bg-fill", className)}
    >
      <motion.div
        className={cn(
          "absolute inset-y-0",
          low >= pass ? "bg-success" : high < pass ? "bg-die" : "bg-das",
        )}
        initial={{ left: "0%", width: "0%" }}
        animate={{ left: `${low}%`, width: `${Math.max(3, high - low)}%` }}
        transition={{ ...springs.default, visualDuration: 0.8 }}
      />
      <span
        aria-hidden
        className="absolute -inset-y-1.5 w-0.5 bg-ink"
        style={{ left: `${pass}%` }}
      />
    </div>
  );
}

const BAND_WORDS: Record<Band, string> = {
  A: "Fully there",
  B: "Mostly there",
  C: "Partly there",
  D: "Barely there",
  E: "Not yet",
};

export function ExamResult({ feedback }: { feedback: ExamFeedback }) {
  const exam = EXAM_BY_ID.get(feedback.examId);
  const pass = exam?.pass ?? 60;
  const { low, high } = feedback;
  return (
    <Card className="gap-6">
      <div className="flex flex-col gap-3">
        <Text variant="title-2">
          {low >= pass
            ? "This would pass"
            : high < pass
              ? "This wouldn't pass yet"
              : "This could go either way"}
        </Text>
        <div className="flex items-baseline gap-2">
          <Text as="p" variant="display" numeric>
            {low}–{high}%
          </Text>
        </div>
        <RangeBar low={low} high={high} pass={pass} />
        <Text variant="caption">
          An estimate for this one task, made by an AI with the exam's criteria. You need {pass}% in
          the real one.
        </Text>
      </div>
      <Explained variant="headline" className="border-l-4 border-das pl-4">
        {feedback.priority}
      </Explained>
      <ul className="grid gap-x-8 gap-y-6 md:grid-cols-2">
        {(Object.keys(CRITERIA) as Criterion[]).map((id) => (
          <li key={id} className="flex flex-col gap-1.5">
            <div className="flex items-baseline justify-between gap-3">
              <Text variant="headline" lang="de">
                {CRITERIA[id].de}
              </Text>
              <Text as="span" variant="caption">
                {BAND_WORDS[feedback.bands[id]]}
              </Text>
            </div>
            <div aria-hidden className="grid grid-cols-4 gap-1">
              {[25, 50, 75, 100].map((step) => (
                <span
                  key={step}
                  className={cn(
                    "h-1.5",
                    BAND_POINTS[feedback.bands[id]] >= step ? "bg-accent" : "bg-fill-strong",
                  )}
                />
              ))}
            </div>
            <Explained variant="subhead" tone="secondary">
              {feedback.notes[id]}
            </Explained>
          </li>
        ))}
      </ul>
    </Card>
  );
}
