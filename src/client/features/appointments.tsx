/** The real conversation behind a rehearsal: when it is, and what's ready for it. */
import { useMutation, useQuery } from "@tanstack/react-query";
import { Pencil, RotateCcw, ScrollText } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router";
import { toast } from "sonner";

import {
  Alert,
  AlertDescription,
  Button,
  type ButtonProps,
  DatePicker,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Field,
  Input,
  List,
  ListItem,
  ListSection,
  Text,
  cn,
  focusRing,
} from "@/design-system";
import type { Appointment, ComingUp, Today } from "@/shared/api.ts";
import { appointmentEvent } from "@/shared/calendar.ts";

import { DateLeaf } from "../art/DateLeaf.tsx";
import { AllowanceNote } from "../components/bits.tsx";
import { api, messageOf } from "../lib/api.ts";
import { daysBetween, inDays, whenText } from "../lib/dates.ts";
import { practised, todayQuery } from "../lib/queries.ts";
import { AddToCalendar } from "./calendar.tsx";
import { StartError, useStartTalk } from "./scenes.tsx";

export type When = Pick<Appointment, "day" | "time">;
type Dated<T extends When> = T & { day: string };

export const hasDay = <T extends When>(it: T): it is Dated<T> => it.day !== null;

/* ── saying when ───────────────────────────────────────────────────────── */

/** A day, and the time if they know it. */
export function WhenFields({
  value,
  onChange,
  label,
  hint,
}: {
  value: When;
  onChange: (value: When) => void;
  label: string;
  hint?: string;
}) {
  return (
    <div className="grid grid-cols-[1fr_8rem] gap-3">
      <Field label={label} id="when-day" hint={hint}>
        <DatePicker
          value={value.day ? `${value.day}T00:00:00.000Z` : ""}
          minDate={new Date()}
          placeholder="Pick a day"
          onChange={(date) =>
            onChange(date ? { ...value, day: date.slice(0, 10) } : { day: null, time: null })
          }
        />
      </Field>
      <Field label="Time" id="when-time">
        <Input
          type="time"
          disabled={!value.day}
          value={value.time ?? ""}
          onChange={(event) => onChange({ ...value, time: event.target.value || null })}
        />
      </Field>
    </div>
  );
}

/** Sets the date, changes it, or takes it away. */
export function WhenDialog({
  talkId,
  when,
  title = "When is it?",
  onClose,
  onSaved,
}: {
  talkId: string;
  /** What's known. null: the dialog is closed. */
  when: When | null;
  title?: string;
  onClose: () => void;
  onSaved?: () => void;
}) {
  return (
    <Dialog open={when !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        {when && (
          <WhenForm
            talkId={talkId}
            when={when}
            title={title}
            onDone={() => {
              onClose();
              onSaved?.();
            }}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

function WhenForm({
  talkId,
  when,
  title,
  onDone,
}: {
  talkId: string;
  when: When;
  title: string;
  onDone: () => void;
}) {
  const { data: today } = useQuery(todayQuery);
  // A day that's gone is no use as a suggestion
  const known = when.day && today && when.day >= today.day ? when : { day: null, time: null };
  const [value, setValue] = useState<When>(known);
  const save = useMutation({
    mutationFn: (next: When) => api.setAppointment({ talkId, ...next }),
    onSuccess: (_, next) => {
      practised("talks");
      onDone();
      if (!next.day) toast("No date any more. Add one when you know it.");
      else if (known.day) toast("Changed. If it's in your calendar, change it there too.");
    },
  });
  return (
    <form
      className="flex flex-col gap-5"
      onSubmit={(event) => {
        event.preventDefault();
        save.mutate(value);
      }}
    >
      <DialogHeader>
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription>
          The day before, you'll find your sheet and this rehearsal under Today.
        </DialogDescription>
      </DialogHeader>
      <WhenFields label="Day" value={value} onChange={setValue} />
      {save.error && (
        <Alert tone="danger">
          <AlertDescription>{messageOf(save.error)}</AlertDescription>
        </Alert>
      )}
      <DialogFooter>
        {when.day && (
          <Button
            variant="plain"
            tone="neutral"
            disabled={save.isPending}
            onClick={() => save.mutate({ day: null, time: null })}
          >
            I don't know yet
          </Button>
        )}
        <Button type="submit" disabled={!value.day} loading={save.isPending}>
          Save
        </Button>
      </DialogFooter>
    </form>
  );
}

/** Nothing without a day, or when it's too late for that. */
export function Calendar({
  today,
  title,
  appointment,
  ...button
}: {
  today: Today;
  title: string;
  appointment: Appointment;
} & Pick<ButtonProps, "variant" | "tone" | "size">) {
  if (!hasDay(appointment) || appointment.over) return null;
  const { id, day, time, file } = appointment;
  return (
    <AddToCalendar
      event={appointmentEvent({ id, title, day, time }, today.profile.timezone, location.origin)}
      file={file}
      {...button}
    />
  );
}

/* ── on Today ──────────────────────────────────────────────────────────── */

/** The one that leads: it's today or tomorrow. */
export const soonest = ({ appointments, day }: Today) =>
  appointments.filter(hasDay).find((a) => !a.over && daysBetween(day, a.day) <= 1);

/** One more rehearsal, or the one that's waiting to be finished. */
function Rehearse({ today, appointment }: { today: Today; appointment: ComingUp }) {
  const start = useStartTalk();
  const { talkId, talk, sheetId } = appointment;
  const { used, limit } = today.allowance.talk;
  const look = { size: "lg", variant: sheetId ? "tinted" : "filled" } as const;
  const again = sheetId ? "Rehearse it again" : "Rehearse it";
  if (talk !== "over") {
    return (
      <Button {...look} asChild>
        <Link to={`/talk/${talkId}`}>{talk === "begun" ? "Carry on" : again}</Link>
      </Button>
    );
  }
  if (used >= limit) {
    return (
      today.guest && (
        <Button {...look} asChild>
          <Link to="/sign-in">{again} with a free account</Link>
        </Button>
      )
    );
  }
  return (
    <>
      <Button
        {...look}
        loading={start.isPending}
        onClick={() => start.mutate({ kind: "again", talkId })}
      >
        <RotateCcw />
        {again}
      </Button>
      <StartError error={start.error} />
    </>
  );
}

/** What the big card says about it. */
export function Soon({
  today,
  appointment,
  onOver,
}: {
  today: Today;
  appointment: Dated<ComingUp>;
  onOver: () => void;
}) {
  const [changing, setChanging] = useState(false);
  const { sheetId, talk, talkId } = appointment;
  return (
    <>
      <div className="flex flex-col gap-2">
        <div className="flex items-start justify-between gap-2">
          <Text variant="title-1" as="h2">
            {whenText(today.day, appointment)}
          </Text>
          <Button
            size="sm"
            variant="plain"
            tone="neutral"
            icon
            aria-label="Change the date"
            onClick={() => setChanging(true)}
          >
            <Pencil />
          </Button>
        </div>
        <Text tone="secondary">
          {talk === "begun"
            ? "You left in the middle. They'll pick up where you stopped."
            : sheetId
              ? "Your sentences are ready."
              : "You haven't rehearsed it yet. Five minutes are enough."}
        </Text>
      </div>
      <div className="mt-auto flex flex-wrap items-center gap-2 pt-2">
        {sheetId && (
          <Button size="lg" asChild>
            <Link to={`/app/talk/${sheetId}/sheet`}>
              <ScrollText />
              Open your sheet
            </Link>
          </Button>
        )}
        <Rehearse today={today} appointment={appointment} />
        {appointment.day > today.day ? (
          <Calendar
            today={today}
            title={appointment.title}
            appointment={appointment}
            size="lg"
            variant="plain"
            tone="neutral"
          />
        ) : (
          <Button size="lg" variant="plain" tone="neutral" onClick={onOver}>
            It's behind me
          </Button>
        )}
      </div>
      {talk === "over" && (
        <AllowanceNote allowance={today.allowance.talk} one="conversation" many="conversations" />
      )}
      <WhenDialog
        talkId={talkId}
        when={changing ? appointment : null}
        onClose={() => setChanging(false)}
      />
    </>
  );
}

/** Those with more time left. */
export function Later({ today }: { today: Today }) {
  const lead = soonest(today);
  const later = today.appointments.filter(hasDay).filter((a) => !a.over && a !== lead);
  const [changing, setChanging] = useState<ComingUp>();
  if (!later.length) return null;
  return (
    <ListSection title="Coming up">
      <List>
        {later.map((appointment) => {
          const { id, day, title, sheetId, talk, talkId } = appointment;
          const far = daysBetween(today.day, day) > 1;
          const to = sheetId ? `/app/talk/${sheetId}` : talk === "over" ? null : `/talk/${talkId}`;
          return (
            <ListItem
              key={id}
              leading={<DateLeaf day={day} className="size-9! rounded-xs" />}
              title={
                // Without a link nothing was said in it, so there's no page to open
                to ? (
                  <Link to={to} lang="de" className={cn("block rounded-xs", focusRing)}>
                    {title}
                  </Link>
                ) : (
                  <span lang="de">{title}</span>
                )
              }
              description={`${whenText(today.day, appointment)}${far ? `, ${inDays(today.day, day)}` : ""}`}
              trailing={
                <Button
                  variant="plain"
                  tone="neutral"
                  icon
                  aria-label={`Change the date: ${title}`}
                  onClick={() => setChanging(appointment)}
                >
                  <Pencil />
                </Button>
              }
            />
          );
        })}
      </List>
      <WhenDialog
        talkId={changing?.talkId ?? ""}
        when={changing ?? null}
        onClose={() => setChanging(undefined)}
      />
    </ListSection>
  );
}
