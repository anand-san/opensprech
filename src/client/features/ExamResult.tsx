import { Card, Text, cn } from "@/design-system";
import type { ExamFeedback } from "@/shared/api.ts";
import {
  type Band,
  BAND_POINTS,
  CRITERIA,
  type Criterion,
  findPart,
} from "@/shared/content/exams.ts";

import { Explained } from "../components/bits.tsx";

const BAND_WORDS: Record<Band, string> = {
  A: "Fully there",
  B: "Mostly there",
  C: "Partly there",
  D: "Barely there",
  E: "Not yet",
};

export function ExamResult({ feedback }: { feedback: ExamFeedback }) {
  const found = findPart(feedback.examId, feedback.partId);
  return (
    <Card className="gap-6">
      <div className="flex flex-col gap-3">
        <Text variant="title-2">Estimate for this task</Text>
        <Text as="p" variant="display" numeric>
          {feedback.low}–{feedback.high}%
        </Text>
        <Text variant="caption">
          {found?.exam.rule}{" "}
          {found?.part.skill === "speaking" &&
            "Pronunciation counts in the real exam. This estimate doesn't include it."}
        </Text>
      </div>
      <Explained variant="headline" className="border-l-4 border-das pl-4">
        {feedback.priority}
      </Explained>
      <ul className="grid gap-x-8 gap-y-6 md:grid-cols-2">
        {(Object.keys(CRITERIA) as Criterion[]).map((id) => (
          <li key={id} className="flex flex-col gap-1.5">
            <div className="flex items-baseline justify-between gap-3">
              <Text variant="headline">
                <span lang="de">{CRITERIA[id].de}</span>{" "}
                <Text as="span" variant="caption">
                  {CRITERIA[id].name}
                </Text>
              </Text>
              <Text variant="caption">{BAND_WORDS[feedback.bands[id]]}</Text>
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
