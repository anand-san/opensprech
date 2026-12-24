/** The best proof there is of getting better: wrong the last time, right today. */
import { Text } from "@/design-system";
import type { GotRight as Pair } from "@/shared/api.ts";

import { SentencePoster } from "../art/SentencePoster.tsx";
import { SectionTitle } from "../components/bits.tsx";
import { daysBetween, inDays, shortDay, today, weekday } from "../lib/dates.ts";

function when(at: string): string {
  const day = today(new Date(at));
  const days = daysBetween(day, today());
  if (days === 0) return "Earlier today";
  if (days === 1) return "Yesterday";
  return days < 7 ? `On ${weekday(day)}` : days < 60 ? `On ${shortDay(day)}` : inDays(today(), day);
}

export function GotRight({ pair }: { pair: Pair }) {
  return (
    <section className="flex flex-col gap-4">
      <SectionTitle>Better than last time</SectionTitle>
      <SentencePoster text={pair.now} />
      <Text variant="subhead" tone="secondary">
        {when(pair.at)}:{" "}
        <s lang="de" className="decoration-die decoration-1">
          {pair.wrong}
        </s>
        .{" "}
        {pair.times
          ? `This time the verb went to the end, ${pair.times === 2 ? "twice" : `${pair.times} times`}.`
          : "This time you said it right."}
      </Text>
    </section>
  );
}
