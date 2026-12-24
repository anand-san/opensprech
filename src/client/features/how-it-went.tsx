/** After the real conversation: how it went, and what comes of what they didn't understand there. */
import { useMutation } from "@tanstack/react-query";
import { RotateCcw } from "lucide-react";
import { type ReactNode, useRef, useState } from "react";
import { Link } from "react-router";

import { Alert, AlertDescription, Button, Card, Field, Text, Textarea } from "@/design-system";
import type { Appointment, ComingUp, Today } from "@/shared/api.ts";

import { SayButton } from "../components/SayButton.tsx";
import { api, messageOf } from "../lib/api.ts";
import { practised } from "../lib/queries.ts";
import { WhenDialog } from "./appointments.tsx";
import { StartError, useStartTalk } from "./scenes.tsx";

type Outcome = NonNullable<Appointment["outcome"]>;

const ANSWERS: { outcome: Outcome; label: string; reply: string }[] = [
  { outcome: "german", label: "In German", reply: "You did it, all in German." },
  {
    outcome: "partly",
    label: "Partly in German",
    reply: "That was real German, with a real person.",
  },
  {
    outcome: "english",
    label: "They switched to English",
    reply: "Most people do that to be nice, not because your German is bad. Next time, say this:",
  },
];
const BACK_TO_GERMAN = "Können wir bitte Deutsch sprechen? Ich möchte üben.";

export const answerOf = (outcome: Outcome) => ANSWERS.find((a) => a.outcome === outcome)!;

interface Asked {
  today: Today;
  title: string;
  talkId: string;
  appointment: Appointment;
}

function useSave({ appointment }: Asked, onSaved?: () => void) {
  return useMutation({
    mutationFn: (input: { outcome: Outcome; missed: string }) =>
      api.saveWent(appointment.id, input),
    onSuccess: () => {
      practised("talks");
      onSaved?.();
    },
  });
}

/** A second tap changes nothing, unless the first one failed. */
function useOnce() {
  const busy = useRef(false);
  return async (run: () => Promise<unknown>) => {
    if (busy.current) return;
    busy.current = true;
    try {
      await run();
    } catch {
      // The mutations themselves show what went wrong
      busy.current = false;
    }
  };
}

/**
 * Asks both questions. The answer to the first one changes what the page around it
 * knows, so that has to keep this open: from onAnswer until onDone.
 */
export function HowDidItGo({
  onAnswer,
  onDone,
  ...asked
}: Asked & { onAnswer: () => void; onDone: () => void }) {
  const { title, talkId, appointment } = asked;
  const [outcome, setOutcome] = useState<Outcome>();
  const [moving, setMoving] = useState(false);
  const save = useSave(asked);
  if (outcome) return <AndWhatNot {...asked} outcome={outcome} onDone={onDone} />;
  return (
    <Frame title="How did it go?" label={<span lang="de">{title}</span>}>
      <div className="flex flex-wrap gap-2">
        {ANSWERS.map((answer) => (
          <Button
            key={answer.outcome}
            variant="tinted"
            disabled={save.isPending}
            loading={save.isPending && save.variables.outcome === answer.outcome}
            onClick={() =>
              save.mutate(
                { outcome: answer.outcome, missed: appointment.missed },
                {
                  onSuccess: () => {
                    onAnswer();
                    setOutcome(answer.outcome);
                  },
                },
              )
            }
          >
            {answer.label}
          </Button>
        ))}
        <Button variant="plain" tone="neutral" onClick={() => setMoving(true)}>
          It hasn't happened yet
        </Button>
        {appointment.outcome && (
          <Button variant="plain" tone="neutral" onClick={onDone}>
            Cancel
          </Button>
        )}
      </div>
      {save.error && <Problem error={save.error} />}
      <WhenDialog
        talkId={talkId}
        title="When is it now?"
        when={moving ? appointment : null}
        onSaved={onDone}
        onClose={() => setMoving(false)}
      />
    </Frame>
  );
}

function AndWhatNot({
  outcome,
  onDone,
  ...asked
}: Asked & { outcome: Outcome; onDone: () => void }) {
  const [missed, setMissed] = useState(asked.appointment.missed);
  const start = useStartTalk();
  const save = useSave(asked);
  const once = useOnce();
  const room = hasRoom(asked.today);
  const text = missed.trim();
  return (
    <Frame title={answerOf(outcome).reply}>
      {outcome === "english" && (
        <div className="flex items-start gap-2">
          <Text variant="title-3" as="p" lang="de">
            {BACK_TO_GERMAN}
          </Text>
          <SayButton text={BACK_TO_GERMAN} />
        </div>
      )}
      <form
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          void once(async () => {
            await save.mutateAsync({ outcome, missed: text });
            if (!room) return onDone();
            await start.mutateAsync({ kind: "missed", appointmentId: asked.appointment.id });
          });
        }}
      >
        <Field
          id="missed"
          label="What did they say that you didn't get?"
          hint={
            room
              ? "In any language, the way you remember it. You'll hear it again, from the same person."
              : "In any language, the way you remember it. You can rehearse it as soon as you have a conversation left."
          }
        >
          <Textarea
            rows={3}
            maxLength={600}
            value={missed}
            onChange={(event) => setMissed(event.target.value)}
          />
        </Field>
        {save.error && <Problem error={save.error} />}
        <StartError error={start.error} />
        <div className="flex flex-wrap gap-2">
          <Button
            type="submit"
            variant="tinted"
            disabled={!text}
            loading={save.isPending || start.isPending}
          >
            {room ? "Rehearse that" : "Keep it"}
          </Button>
          <Button
            variant="plain"
            tone="neutral"
            disabled={save.isPending || start.isPending}
            onClick={() =>
              void once(async () => {
                // What they wrote down before isn't true any more
                if (asked.appointment.missed || save.isSuccess) {
                  await save.mutateAsync({ outcome, missed: "" });
                }
                onDone();
              })
            }
          >
            I got everything
          </Button>
        </div>
      </form>
    </Frame>
  );
}

const hasRoom = ({ allowance }: Today) => allowance.talk.used < allowance.talk.limit;

/** What they wrote down and haven't rehearsed yet. */
export function StillOpen(asked: Asked) {
  const { today, appointment } = asked;
  const start = useStartTalk();
  const save = useSave(asked);
  const once = useOnce();
  if (!appointment.outcome || !appointment.missed) return null;
  const { id, outcome, missed } = appointment;
  return (
    <Frame title="What you didn't get" label={<span lang="de">{asked.title}</span>}>
      <Text dir="auto">{missed}</Text>
      <div className="flex flex-wrap items-center gap-2">
        {hasRoom(today) ? (
          <Button
            variant="tinted"
            loading={start.isPending}
            disabled={save.isPending}
            onClick={() =>
              void once(() => start.mutateAsync({ kind: "missed", appointmentId: id }))
            }
          >
            <RotateCcw />
            Rehearse that
          </Button>
        ) : (
          today.guest && (
            <Button variant="tinted" asChild>
              <Link to="/sign-in">Rehearse that with a free account</Link>
            </Button>
          )
        )}
        <Button
          variant="plain"
          tone="neutral"
          disabled={start.isPending}
          loading={save.isPending}
          onClick={() => save.mutate({ outcome, missed: "" })}
        >
          I know it now
        </Button>
      </div>
      <StartError error={start.error} />
      {save.error && <Problem error={save.error} />}
    </Frame>
  );
}

/** On Today, on top: one question at a time, then what's still open. */
export function Afterwards({ today, onDone }: { today: Today; onDone: () => void }) {
  // Once it's answered, Today doesn't list it any more. The second question still comes
  const [answering, setAnswering] = useState<ComingUp>();
  const asked = answering ?? today.appointments.find((a) => a.over && !a.outcome);
  if (asked) {
    return (
      <HowDidItGo
        key={asked.id}
        {...{ today, title: asked.title, talkId: asked.talkId, appointment: asked }}
        onAnswer={() => setAnswering(asked)}
        onDone={() => {
          setAnswering(undefined);
          onDone();
        }}
      />
    );
  }
  const open = today.appointments.find((a) => a.outcome && a.missed);
  return (
    open && <StillOpen {...{ today, title: open.title, talkId: open.talkId, appointment: open }} />
  );
}

function Frame({
  title,
  label,
  children,
}: {
  title: string;
  label?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section aria-label="How it went">
      <Card className="gap-4">
        <div className="flex flex-col gap-0.5">
          {label && (
            <Text variant="subhead" tone="secondary" className="font-medium">
              {label}
            </Text>
          )}
          <Text variant="title-3" as="h2" aria-live="polite">
            {title}
          </Text>
        </div>
        {children}
      </Card>
    </section>
  );
}

function Problem({ error }: { error: Error }) {
  return (
    <Alert tone="danger">
      <AlertDescription>{messageOf(error)}</AlertDescription>
    </Alert>
  );
}
