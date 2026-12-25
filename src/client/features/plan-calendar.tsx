/** The next conversation of the plan, as a note in their own Google Calendar. Nothing about it is stored. */
import { CalendarPlus } from "lucide-react";
import { useState } from "react";

import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  Text,
} from "@/design-system";
import type { PlanStep, Today } from "@/shared/api.ts";
import { dayAfter, googleLink, momentOf, planEvent, stillAhead } from "@/shared/calendar.ts";

import { track } from "../lib/analytics.ts";
import { settings, useSettings } from "../lib/settings.ts";
import { type When, WhenFields } from "./appointments.tsx";

const EVENING = "19:00";

export function PutInCalendar({ today, step }: { today: Today; step: PlanStep }) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" variant="plain" tone="neutral" className="-ml-3 self-start">
          <CalendarPlus />
          Put it in Google Calendar
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>When will you talk?</DialogTitle>
          <DialogDescription>
            Only a note to yourself. Nothing happens if you don't make it.
          </DialogDescription>
        </DialogHeader>
        <Pick today={today} step={step} onDone={() => setOpen(false)} />
      </DialogContent>
    </Dialog>
  );
}

function Pick({ today, step, onDone }: { today: Today; step: PlanStep; onDone: () => void }) {
  const { talkAt = EVENING } = useSettings();
  const { timezone } = today.profile;
  const { used, limit, nextWeek } = today.allowance.talk;
  // Nothing to put on a day when they have no conversation left
  const tomorrow = dayAfter(today.day);
  const from = step.kind !== "exam" && used >= limit && nextWeek ? nextWeek : tomorrow;
  const [when, setWhen] = useState<When>({ day: from, time: talkAt });
  const { day, time } = when;
  const over = day !== null && time !== null && momentOf(day, time, timezone) <= new Date();

  function change(next: When) {
    // Another day: 19:00 may be over today
    if (next.day && next.day !== day) setWhen(stillAhead(next.day, next.time ?? talkAt, timezone));
    else setWhen(next);
  }

  return (
    <>
      <WhenFields label="Day" value={when} onChange={change} />
      {over && (
        <Text variant="subhead" tone="danger" role="alert">
          That time is over. Pick a later one.
        </Text>
      )}
      <DialogFooter>
        <Button variant="plain" tone="neutral" onClick={onDone}>
          Cancel
        </Button>
        {day && time && !over ? (
          <Button asChild>
            <a
              href={googleLink(planEvent({ ...step, day, time }, timezone, location.origin))}
              target="_blank"
              rel="noreferrer"
              onClick={() => {
                track("added to calendar", { to: "google", from: "plan" });
                settings.set({ talkAt: time });
                // The link has to be there until the browser has followed it
                setTimeout(onDone, 0);
              }}
            >
              Open Google Calendar
            </a>
          </Button>
        ) : (
          <Button disabled>Open Google Calendar</Button>
        )}
      </DialogFooter>
    </>
  );
}
