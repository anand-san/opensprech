/** "What happened next": somebody you've talked to is back. In the review, and on Today. */
import { DoorOpen, Phone, PhoneIncoming } from "lucide-react";
import { Link } from "react-router";

import { Button, Card, Text } from "@/design-system";
import type { Next, Talk, Today } from "@/shared/api.ts";

import { weekday } from "../lib/dates.ts";
import { Portrait } from "../art/Portrait.tsx";
import { StartError, useStartTalk } from "./scenes.tsx";

const ACTION = {
  "incoming-call": { text: "Take the call", icon: <PhoneIncoming /> },
  "outgoing-call": { text: "Make the call", icon: <Phone /> },
  "in-person": { text: "Go and talk", icon: <DoorOpen /> },
};

function Again({ next, guest, resume }: { next: Next; guest: boolean; resume?: string }) {
  const start = useStartTalk();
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
              {guest && " Your corrections and cards come with you."}
            </Text>
          </div>
          {resume ? (
            <Text variant="headline">Continue on {weekday(resume)}</Text>
          ) : guest ? (
            <Button size="lg" asChild>
              <Link to="/sign-in">Go on with a free account</Link>
            </Button>
          ) : (
            <Button
              size="lg"
              loading={start.isPending}
              onClick={() => start.mutate({ kind: "next", talkId: next.talkId })}
            >
              {icon}
              {text}
            </Button>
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
