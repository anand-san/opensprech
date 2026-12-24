import { useMutation, useQuery } from "@tanstack/react-query";
import { ArrowLeft, Check, Copy, MessageCircle, PenLine, Trash2 } from "lucide-react";
import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { toast } from "sonner";

import {
  Alert,
  AlertDescription,
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
  Button,
  Card,
  Field,
  Text,
  Textarea,
  cn,
} from "@/design-system";
import type { Letter } from "@/shared/api.ts";

import { German } from "../art/gender.tsx";
import { Explained, LoadError, PageSkeleton, SectionTitle } from "../components/bits.tsx";
import { SayButton } from "../components/SayButton.tsx";
import { KeepButton, Words } from "../components/Words.tsx";
import { RehearseDialog } from "../features/rehearse.tsx";
import { api, messageOf } from "../lib/api.ts";
import { daysBetween, inDays, longDay, today } from "../lib/dates.ts";
import { letterQuery, practised, queryClient } from "../lib/queries.ts";

export function LetterPage() {
  const { id = "" } = useParams();
  const { data: letter, error, refetch } = useQuery(letterQuery(id));
  if (error) return <LoadError error={error} retry={() => void refetch()} />;
  if (!letter) return <PageSkeleton />;
  return <Explanation letter={letter} />;
}

function Explanation({ letter }: { letter: Letter }) {
  const { analysis, deadline } = letter;
  const [rehearsing, setRehearsing] = useState(false);
  const passed = deadline && daysBetween(today(), deadline) < 0 && !letter.done;
  const done = useMutation({
    mutationFn: (value: boolean) => api.setLetterDone(letter.id, value),
    onSuccess: (saved) => {
      queryClient.setQueryData(letterQuery(letter.id).queryKey, saved);
      practised("letters");
    },
    onError: (error) => toast.error(messageOf(error)),
  });
  return (
    <>
      <div className="flex items-center justify-between gap-4">
        <Button variant="plain" tone="neutral" size="sm" asChild className="-ml-3">
          <Link to="/app/letters">
            <ArrowLeft />
            Letters
          </Link>
        </Button>
        <DeleteLetter id={letter.id} />
      </div>
      <header className="flex max-w-prose flex-col gap-2">
        <Text variant="subhead" tone="secondary">
          {letter.sender}
        </Text>
        <Explained variant="title-1" as="h1">
          {letter.title}
        </Explained>
        <Explained>{analysis.gist}</Explained>
      </header>

      <div
        className={cn(
          "grid gap-4 md:items-start",
          analysis.facts.length > 0 && "md:grid-cols-[3fr_2fr]",
        )}
      >
        <Card variant={letter.done ? "surface" : "accent"} className="gap-4 p-6">
          {deadline ? (
            <div className="flex flex-col">
              <Text variant="display" as="p">
                {inDays(today(), deadline).replace(/^./, (c) => c.toUpperCase())}
              </Text>
              <Text>{longDay(deadline)}</Text>
              {analysis.deadlineSource === "counted" && !passed && (
                <Text variant="subhead">
                  Counted from the date on the letter. If it reached you later, you may have a few
                  days more.
                </Text>
              )}
            </div>
          ) : (
            <Text variant="title-1" as="p">
              {analysis.actions.length ? "No fixed date" : "Nothing to do"}
            </Text>
          )}
          {analysis.actions.length > 0 && (
            <ul className="flex flex-col gap-2">
              {analysis.actions.map((action) => (
                <li key={action.what} className="flex gap-2.5">
                  <span aria-hidden className="mt-[0.45em] size-2 shrink-0 bg-current" />
                  <div className="flex flex-1 flex-wrap items-baseline justify-between gap-x-3">
                    <Explained as="span">{action.what}</Explained>
                    {action.by && action.by !== deadline && (
                      <Text variant="subhead">By {longDay(action.by)}</Text>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
          <Button
            variant={letter.done ? "tinted" : "filled"}
            tone={letter.done ? "neutral" : "accent"}
            className="self-start"
            loading={done.isPending}
            onClick={() => done.mutate(!letter.done)}
          >
            <Check />
            {letter.done ? "Done. Open it again" : "Mark as done"}
          </Button>
        </Card>
        {analysis.facts.length > 0 && (
          <Card asChild className="gap-0 p-6">
            <dl>
              {analysis.facts.map((fact) => (
                <div
                  key={fact.label}
                  className="flex items-baseline justify-between gap-4 border-b border-separator py-2 last:border-0"
                >
                  <Text as="dt" variant="subhead" tone="secondary">
                    {fact.label}
                  </Text>
                  <Text as="dd" variant="headline" numeric className="text-right">
                    {fact.value}
                  </Text>
                </div>
              ))}
            </dl>
          </Card>
        )}
      </div>

      {passed && (
        <Alert tone="warning">
          <AlertDescription>
            {analysis.deadlineSource === "counted"
              ? "Counted from the date on the letter, this has passed. If it reached you later, you may still have time. Contact them today."
              : "This date has passed. Contact them today and ask what you can still do."}
          </AlertDescription>
        </Alert>
      )}

      <section className="flex flex-col gap-4">
        <SectionTitle>Answer</SectionTitle>
        <div className="grid gap-4 md:grid-cols-2 md:items-start">
          <Reply letter={letter} />
          <Card className="gap-3 p-6">
            <Text variant="title-3" className="flex items-center gap-2">
              <MessageCircle aria-hidden className="size-5 text-ink-secondary" />
              By phone
            </Text>
            <Text tone="secondary">
              Rehearse the call first. The person on the other end has read this letter.
            </Text>
            <Button variant="tinted" className="self-start" onClick={() => setRehearsing(true)}>
              Rehearse the call
            </Button>
          </Card>
        </div>
      </section>

      {analysis.passages.length > 0 && (
        <section className="flex flex-col gap-4">
          <SectionTitle>The sentences that matter</SectionTitle>
          <ul className="flex flex-col gap-5">
            {analysis.passages.map((passage) => (
              <li key={passage.german} className="flex flex-col gap-1 border-l-4 border-das pl-4">
                <Words text={passage.german} source={`letter:${letter.id}`} className="text-body" />
                <Explained tone="secondary">{passage.meaning}</Explained>
              </li>
            ))}
          </ul>
        </section>
      )}

      {analysis.words.length > 0 && (
        <section className="flex flex-col gap-4">
          <SectionTitle>Words you'll see again</SectionTitle>
          <ul className="grid gap-4 md:grid-cols-2">
            {analysis.words.map((word) => (
              <Card key={word.de} asChild className="flex-row items-start gap-3">
                <li>
                  <div className="flex min-w-0 flex-1 flex-col">
                    <Text variant="title-3" as="p">
                      <German text={word.de} />
                    </Text>
                    <Explained variant="subhead">{word.meaning}</Explained>
                  </div>
                  <SayButton text={word.de} />
                  <KeepButton entry={word} source={`letter:${letter.id}`} />
                </li>
              </Card>
            ))}
          </ul>
        </section>
      )}

      <section className="flex flex-col gap-4">
        <SectionTitle>The letter</SectionTitle>
        <Card className="p-6">
          <div className="whitespace-pre-wrap text-body">
            <Words text={letter.text} source={`letter:${letter.id}`} />
          </div>
        </Card>
        <Text variant="caption">
          An AI explained this. It isn't legal advice. If money, your residence permit or a court is
          involved, have a person look at it too: a Migrationsberatung is free.
        </Text>
      </section>

      <RehearseDialog
        open={rehearsing}
        onClose={() => setRehearsing(false)}
        letterId={letter.id}
        initial={`I'm calling ${letter.sender || "them"} about this letter: ${letter.title}.`}
      />
    </>
  );
}

function Reply({ letter }: { letter: Letter }) {
  const [intent, setIntent] = useState("");
  const draft = useMutation({ mutationFn: () => api.draftReply(letter.id, intent) });
  const reply = draft.data;
  return (
    <Card className="gap-4 p-6">
      <Text variant="title-3" className="flex items-center gap-2">
        <PenLine aria-hidden className="size-5 text-ink-secondary" />
        In writing
      </Text>
      <form
        className="flex flex-col gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          draft.mutate();
        }}
      >
        <Field
          label="What do you want to say?"
          id="reply-intent"
          error={draft.error ? messageOf(draft.error) : undefined}
        >
          <Textarea
            rows={2}
            maxLength={600}
            value={intent}
            placeholder="I already paid. Or: I need two more weeks."
            onChange={(event) => setIntent(event.target.value)}
          />
        </Field>
        <Button
          type="submit"
          variant="tinted"
          className="self-start"
          loading={draft.isPending}
          disabled={intent.trim().length < 5}
        >
          {reply ? "Write it again" : "Write it in German"}
        </Button>
      </form>
      {reply && (
        <div className="flex flex-col gap-3 border-t border-separator pt-4">
          <Text variant="headline" lang="de">
            {reply.subject}
          </Text>
          <Text className="whitespace-pre-wrap" lang="de">
            {reply.body}
          </Text>
          <Explained variant="subhead" tone="secondary" className="border-l-4 border-das pl-3">
            {reply.meaning}
          </Explained>
          {reply.note && (
            <Alert tone="info">
              <AlertDescription dir="auto">{reply.note}</AlertDescription>
            </Alert>
          )}
          <Button
            variant="tinted"
            tone="neutral"
            size="sm"
            className="self-start"
            onClick={() =>
              void navigator.clipboard
                .writeText(`${reply.subject}\n\n${reply.body}`)
                .then(() => toast("Copied"))
            }
          >
            <Copy />
            Copy
          </Button>
        </div>
      )}
    </Card>
  );
}

function DeleteLetter({ id }: { id: string }) {
  const navigate = useNavigate();
  const remove = useMutation({
    mutationFn: () => api.deleteLetter(id),
    onSuccess: () => {
      practised("letters");
      void navigate("/app/letters", { replace: true });
    },
    onError: (error) => toast.error(messageOf(error)),
  });
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button size="sm" variant="plain" tone="neutral">
          <Trash2 />
          Delete
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete this letter?</AlertDialogTitle>
          <AlertDialogDescription>
            Its text and the explanation go for good. Words you kept stay on your cards.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Keep it</AlertDialogCancel>
          <AlertDialogAction onClick={() => remove.mutate()}>Delete</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
