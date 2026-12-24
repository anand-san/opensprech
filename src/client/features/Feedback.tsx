import { useMutation } from "@tanstack/react-query";
import { useState } from "react";

import {
  Alert,
  AlertDescription,
  Button,
  Card,
  Dialog,
  DialogContent,
  DialogTitle,
  DialogTrigger,
  Field,
  Text,
  Textarea,
} from "@/design-system";
import type { Talk } from "@/shared/api.ts";

import { api, messageOf } from "../lib/api.ts";

function Message({
  id,
  label,
  talkId,
  onSent,
}: {
  id: string;
  label: string;
  talkId?: string;
  onSent: () => void;
}) {
  const [text, setText] = useState("");
  const send = useMutation({
    mutationFn: () =>
      api.sendFeedback({ text, ...(talkId !== undefined && { talkId, helped: false }) }),
    onSuccess: onSent,
  });
  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        send.mutate();
      }}
    >
      <Field label={label} id={id}>
        <Textarea
          rows={4}
          maxLength={2000}
          dir="auto"
          value={text}
          onChange={(event) => setText(event.target.value)}
        />
      </Field>
      {send.error && (
        <Alert tone="danger">
          <AlertDescription>{messageOf(send.error)}</AlertDescription>
        </Alert>
      )}
      <Button
        type="submit"
        className="self-start"
        loading={send.isPending}
        disabled={text.trim().length < 3}
      >
        Send
      </Button>
    </form>
  );
}

const FRESH = 60 * 60_000;

/** One tap, right after the conversation. Not again whenever somebody looks it up. */
export function DidItHelp({ talk }: { talk: Talk }) {
  const [asked] = useState(() => Date.now() - Date.parse(talk.endedAt ?? talk.startedAt) < FRESH);
  const [state, setState] = useState<"open" | "off" | "done">("open");
  const answer = useMutation({
    mutationFn: (helped: boolean) => api.sendFeedback({ talkId: talk.id, helped }),
    onSuccess: (_, helped) => setState(helped ? "done" : "off"),
  });
  if (!asked) return null;
  return (
    <Card>
      {state === "open" && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Text variant="title-3">Did this review help you?</Text>
          <div className="flex gap-2">
            {[true, false].map((helped) => (
              <Button
                key={String(helped)}
                size="sm"
                variant="tinted"
                tone="neutral"
                loading={answer.isPending && answer.variables === helped}
                disabled={answer.isPending}
                onClick={() => answer.mutate(helped)}
              >
                {helped ? "Yes" : "Not really"}
              </Button>
            ))}
          </div>
        </div>
      )}
      {answer.error && (
        <Text tone="danger" role="alert">
          {messageOf(answer.error)}
        </Text>
      )}
      {state === "off" && (
        <Message
          id="review-feedback"
          label="What was off?"
          talkId={talk.id}
          onSent={() => setState("done")}
        />
      )}
      {state === "done" && <Text role="status">Thank you. That makes OpenSprech better.</Text>}
    </Card>
  );
}

export function WriteToUs() {
  const [open, setOpen] = useState(false);
  const [sent, setSent] = useState(false);
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) setSent(false);
      }}
    >
      <DialogTrigger asChild>
        <Button size="sm" variant="tinted" tone="neutral">
          Write
        </Button>
      </DialogTrigger>
      <DialogContent aria-describedby={undefined}>
        <DialogTitle>Write to us</DialogTitle>
        {sent ? (
          <Text role="status">Thank you. That makes OpenSprech better.</Text>
        ) : (
          <Message
            id="feedback"
            label="What's wrong, what's missing, what helped?"
            onSent={() => setSent(true)}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}
