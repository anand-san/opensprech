/** Generalprobe: the conversation you're dreading, before it counts. */
import { useQuery } from "@tanstack/react-query";
import { Phone, UserRound } from "lucide-react";
import { useState } from "react";

import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Field,
  Tabs,
  TabsList,
  TabsTrigger,
  Text,
  Textarea,
} from "@/design-system";
import type { Pace } from "@/shared/api.ts";
import { FRONT_PAGE } from "@/shared/content/front.ts";

import { AllowanceNote } from "../components/bits.tsx";
import { authClient } from "../lib/auth.ts";
import { todayQuery } from "../lib/queries.ts";
import { type When, WhenFields } from "./appointments.tsx";
import { PaceChoice, StartError, useStartTalk } from "./scenes.tsx";

const IDEAS = [
  "I have to call my landlord because there's mould in the bathroom and he hasn't answered my emails.",
  "On Tuesday I have a parent-teacher talk at my son's school. He's good at maths but doesn't speak much in class.",
  "I want to ask my boss for a raise. I've been there for two years and took over the training of new people.",
];

const WORK_IDEAS = [
  "Tomorrow I give my first update in the standup in German. The release is two days late because tests failed.",
  "I have a one-on-one with my manager. I want to say that I have too much on my plate.",
  IDEAS[2]!,
];

const LOVE_IDEAS = [
  "On Sunday I meet my girlfriend's parents for the first time. Her father only speaks German.",
  "I want to tell my husband in German that I'd like us to spend more evenings together.",
  "We're planning our holiday. I want two weeks at the sea, my partner wants to visit family.",
];

type Mode = "in-person" | "outgoing-call";

export function RehearseDialog({
  open,
  onClose,
  letterId,
  initial = "",
  mode = letterId ? "outgoing-call" : "in-person",
  day = null,
}: {
  open: boolean;
  onClose: () => void;
  letterId?: string;
  initial?: string;
  mode?: Mode;
  /** When it is, if they've said so already. */
  day?: string | null;
}) {
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent>
        <Rehearse letterId={letterId} initial={initial} by={mode} day={day} />
      </DialogContent>
    </Dialog>
  );
}

function Rehearse({
  letterId,
  initial,
  by,
  day,
}: {
  letterId: string | undefined;
  initial: string;
  by: Mode;
  day: string | null;
}) {
  // On the front page, nobody may be signed in
  const { data: session, isPending } = authClient.useSession();
  const { data: today } = useQuery({ ...todayQuery, enabled: Boolean(session) });
  const [situation, setSituation] = useState(initial);
  const [mode, setMode] = useState(by);
  const [when, setWhen] = useState<When>({ day, time: null });
  const [chosen, setChosen] = useState<Pace>();
  const pace = chosen ?? today?.profile.pace ?? "patient";
  const start = useStartTalk();
  const goal = today?.profile.goal;
  const ideas = goal === "work" ? WORK_IDEAS : goal === "love" ? LOVE_IDEAS : IDEAS;
  const tooShort = situation.trim().length < 15;
  return (
    <form
      className="flex flex-col gap-5"
      onSubmit={(event) => {
        event.preventDefault();
        if (tooShort) return;
        start.mutate({
          kind: "rehearsal",
          situation: situation.trim(),
          mode,
          pace,
          ...(letterId && { letterId }),
          ...when,
        });
      }}
    >
      <DialogHeader>
        <DialogTitle>Rehearse a real conversation</DialogTitle>
        <DialogDescription>
          Say who you'll talk to, what you want, and what worries you. In any language.
        </DialogDescription>
      </DialogHeader>
      <Field label="What's coming up?" id="rehearse-situation">
        <Textarea
          rows={5}
          maxLength={1200}
          placeholder={ideas[new Date().getDate() % ideas.length]}
          value={situation}
          onChange={(event) => setSituation(event.target.value)}
        />
      </Field>
      <Tabs value={mode} onValueChange={(value) => setMode(value as typeof mode)}>
        <TabsList aria-label="How you'll talk" className="w-full">
          <TabsTrigger value="in-person">
            <UserRound />
            Face to face
          </TabsTrigger>
          <TabsTrigger value="outgoing-call">
            <Phone />
            On the phone
          </TabsTrigger>
        </TabsList>
      </Tabs>
      <WhenFields
        label="When is it?"
        value={when}
        onChange={setWhen}
        hint="If you know it already. You can practise right away either way."
      />
      <PaceChoice value={pace} onChange={setChosen} />
      <StartError error={start.error} />
      <DialogFooter className="sm:items-center">
        {today && (
          <AllowanceNote
            allowance={today.allowance.talk}
            one="conversation"
            many="conversations"
            className="mr-auto"
          />
        )}
        {!session && !isPending && (
          <Text variant="caption" className="mr-auto">
            {FRONT_PAGE.free}
          </Text>
        )}
        <Button type="submit" size="lg" disabled={tooShort} loading={start.isPending}>
          {start.isPending ? "Setting the scene" : "Set the scene"}
        </Button>
      </DialogFooter>
    </form>
  );
}
