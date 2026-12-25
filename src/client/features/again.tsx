/** "What happened next": somebody you've talked to is back. In the review, and on Today. */
import { useQuery } from "@tanstack/react-query";
import { CalendarPlus, DoorOpen, Phone, PhoneIncoming } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router";

import {
  Button,
  Card,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Text,
} from "@/design-system";
import type { Next, Talk, Today } from "@/shared/api.ts";
import { dayAfter, nextEvent } from "@/shared/calendar.ts";

import { weekday } from "../lib/dates.ts";
import { Portrait } from "../art/Portrait.tsx";
import { profileQuery, todayQuery } from "../lib/queries.ts";
import { hasDay, type When, WhenFields } from "./appointments.tsx";
import { AddToCalendar } from "./calendar.tsx";
import { StartError, useStartTalk } from "./scenes.tsx";

export const ACTION = {
  "incoming-call": { text: "Take the call", icon: <PhoneIncoming /> },
  "outgoing-call": { text: "Make the call", icon: <Phone /> },
  "in-person": { text: "Go and talk", icon: <DoorOpen /> },
};

function Again({ next, guest, resume }: { next: Next; guest: boolean; resume?: string }) {
  const start = useStartTalk();
  const { data: today } = useQuery(todayQuery);
  const { text, icon } = ACTION[next.mode];
  return (
    <section aria-label="What happened next">
      <Card className="gap-5 border-2 border-accent p-6 md:flex-row md:items-center md:gap-8 md:p-8">
        <Portrait person={next.person} className="size-24 shrink-0 rounded-card md:size-40" />
        <div className="flex flex-1 flex-col items-start gap-4">
          <div className="flex flex-col gap-2">
            <Text variant="subhead" tone="secondary" className="font-medium">
              What happened next
            </Text>
            <Text variant="title-1" as="h2" lang="de">
              {next.title}
            </Text>
            <Text tone="secondary">
              {next.teaser}
              {guest &&
                (today?.learningPlan
                  ? " Your learning plan, corrections and cards come with you."
                  : " Your corrections and cards come with you.")}
            </Text>
          </div>
          {resume ? (
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              <Text variant="headline">Your next free conversation: {weekday(resume)}</Text>
              <Remind next={next} from={resume} />
            </div>
          ) : guest ? (
            <Button size="lg" asChild>
              <Link to="/sign-in">Go on with a free account</Link>
            </Button>
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              <Button
                size="lg"
                loading={start.isPending}
                onClick={() => start.mutate({ kind: "next", talkId: next.talkId })}
              >
                {icon}
                {text}
              </Button>
              <Remind next={next} />
            </div>
          )}
          <StartError error={start.error} />
        </div>
      </Card>
    </section>
  );
}

export function Onward({ talk, guest }: { talk: Talk; guest: boolean }) {
  return talk.next && <Again next={talk.next} guest={guest} />;
}

export function Return({ today, resume }: { today: Today; resume?: string }) {
  return today.next && <Again next={today.next} guest={today.guest} resume={resume} />;
}

/** Not now, but at a time they pick. Only their calendar knows it. */
function Remind({ next, from }: { next: Next; from?: string }) {
  const [open, setOpen] = useState(false);
  const { data: profile } = useQuery(profileQuery);
  const { data: today } = useQuery(todayQuery);
  const [picked, setPicked] = useState<When>();
  if (!profile || !today) return null;
  const when = picked ?? { day: from ?? dayAfter(today.day), time: "18:00" };
  const file = new URLSearchParams({ day: when.day ?? "", ...(when.time && { time: when.time }) });
  return (
    <>
      <Button size="lg" variant="plain" tone="neutral" onClick={() => setOpen(true)}>
        <CalendarPlus />
        Later
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>When would you like to go on?</DialogTitle>
            <DialogDescription>
              It goes into your own calendar, with the link back here.
            </DialogDescription>
          </DialogHeader>
          <WhenFields label="Day" value={when} onChange={setPicked} />
          <DialogFooter>
            {hasDay(when) && (
              <AddToCalendar
                variant="filled"
                event={nextEvent({ ...next, ...when }, profile.timezone, location.origin)}
                file={`${next.file}&${file.toString()}`}
              />
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
