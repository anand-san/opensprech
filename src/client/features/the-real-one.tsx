/** In the review of a rehearsal: when the real one is, and afterwards how it went. */
import { useQuery } from "@tanstack/react-query";
import { CalendarHeart } from "lucide-react";
import { type ReactNode, useState } from "react";

import { Button, Card, Text } from "@/design-system";
import type { Talk } from "@/shared/api.ts";

import { DateLeaf } from "../art/DateLeaf.tsx";
import { daysBetween, whenText } from "../lib/dates.ts";
import { todayQuery } from "../lib/queries.ts";
import { Calendar, hasDay, WhenDialog } from "./appointments.tsx";
import { answerOf, HowDidItGo, StillOpen } from "./how-it-went.tsx";

export function TheRealOne({ talk }: { talk: Talk }) {
  const { data: today } = useQuery(todayQuery);
  const [changing, setChanging] = useState(false);
  const [answering, setAnswering] = useState(false);
  if (talk.kind !== "rehearsal" || !today) return null;

  const { id: talkId, appointment } = talk;
  const when = appointment ?? { day: null, time: null };
  const { title } = talk.briefing;
  if (appointment && (answering || (appointment.over && !appointment.outcome))) {
    return (
      <HowDidItGo
        {...{ today, title, talkId, appointment }}
        onAnswer={() => setAnswering(true)}
        onDone={() => setAnswering(false)}
      />
    );
  }
  if (appointment?.outcome) {
    return (
      <>
        <Dated
          day={when.day}
          title={answerOf(appointment.outcome).label}
          text={hasDay(when) ? whenText(today.day, when) : "The real one"}
        >
          <Button variant="plain" tone="neutral" onClick={() => setAnswering(true)}>
            Change
          </Button>
        </Dated>
        <StillOpen {...{ today, title, talkId, appointment }} />
      </>
    );
  }
  return (
    <>
      <Dated
        day={when.day}
        title={hasDay(when) ? whenText(today.day, when) : "When is the real one?"}
        text={
          hasDay(when)
            ? `You'll find your sheet under Today${daysBetween(today.day, when.day) > 1 ? " the day before" : ""}.`
            : "Add the date, and you'll find your sheet under Today the day before."
        }
      >
        {appointment && <Calendar {...{ today, title, appointment }} />}
        <Button
          variant={when.day ? "plain" : "tinted"}
          tone={when.day ? "neutral" : "accent"}
          onClick={() => setChanging(true)}
        >
          {when.day ? "Change" : "Add the date"}
        </Button>
      </Dated>
      <WhenDialog
        talkId={talkId}
        when={changing ? when : null}
        onClose={() => setChanging(false)}
      />
    </>
  );
}

function Dated({
  day,
  title,
  text,
  children,
}: {
  day: string | null;
  title: string;
  text: string;
  children: ReactNode;
}) {
  return (
    <section aria-label="The real one">
      <Card className="flex-row flex-wrap items-center gap-x-5 gap-y-4">
        {day ? (
          <DateLeaf day={day} className="size-14 rounded-xs" />
        ) : (
          <CalendarHeart aria-hidden className="size-9 shrink-0 text-ink-secondary" />
        )}
        <div className="flex min-w-48 flex-1 flex-col gap-0.5">
          <Text variant="title-3" as="h2">
            {title}
          </Text>
          <Text variant="subhead" tone="secondary">
            {text}
          </Text>
        </div>
        <div className="flex flex-wrap items-center gap-x-1 gap-y-2">{children}</div>
      </Card>
    </section>
  );
}
