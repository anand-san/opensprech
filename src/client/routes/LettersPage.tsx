import { useMutation, useQuery } from "@tanstack/react-query";
import { Camera, CheckCheck, FileText, MailOpen } from "lucide-react";
import { type DragEvent, useRef, useState } from "react";
import { Link, useNavigate } from "react-router";

import {
  Alert,
  AlertDescription,
  Badge,
  Button,
  Card,
  Field,
  List,
  ListItem,
  ListSection,
  PageHeader,
  Text,
  Textarea,
  cn,
} from "@/design-system";
import type { Letter } from "@/shared/api.ts";

import { AllowanceNote, LoadError } from "../components/bits.tsx";
import { StartError } from "../features/scenes.tsx";
import { api, ApiRequestError } from "../lib/api.ts";
import { daysBetween, inDays, shortDay, today as localToday } from "../lib/dates.ts";
import { shrinkPhoto } from "../lib/photo.ts";
import { letterQuery, lettersQuery, practised, queryClient, todayQuery } from "../lib/queries.ts";

export function LettersPage() {
  const navigate = useNavigate();
  const { data, error, refetch } = useQuery(lettersQuery);
  const { data: today } = useQuery(todayQuery);
  const [text, setText] = useState("");
  const [pasting, setPasting] = useState(false);
  const [over, setOver] = useState(false);
  const picker = useRef<HTMLInputElement>(null);
  const explain = useMutation({
    mutationFn: async (input: string | Blob) => {
      if (typeof input === "string") return api.explainLetter(input);
      let photo: Blob;
      try {
        photo = await shrinkPhoto(input);
      } catch {
        throw new ApiRequestError(
          415,
          "unsupported_image",
          "This isn't a photo the browser can open. For a PDF, copy its text and paste it.",
        );
      }
      return api.explainLetter(photo);
    },
    onSuccess: (letter) => {
      queryClient.setQueryData(letterQuery(letter.id).queryKey, letter);
      practised("letters");
      void navigate(`/app/letters/${letter.id}`);
    },
  });

  function drop(event: DragEvent) {
    event.preventDefault();
    setOver(false);
    const file = event.dataTransfer.files[0];
    if (file && !explain.isPending) explain.mutate(file);
  }

  const letters = data?.letters ?? [];
  const open = letters.filter((l) => !l.done);
  const done = letters.filter((l) => l.done);
  return (
    <>
      <PageHeader
        title="Letters"
        description="What the letter wants from you, by when, and how to answer it."
      />
      <Card
        className={cn(
          "items-center gap-5 border-2 border-dashed border-separator px-6 py-10 text-center md:py-14",
          over && "border-accent bg-accent-soft",
        )}
        onDragOver={(event) => {
          event.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={drop}
      >
        {explain.isPending ? (
          <div className="flex flex-col items-center gap-4 py-6" role="status">
            <OpeningLetter />
            <Text variant="title-3">Reading your letter</Text>
          </div>
        ) : pasting ? (
          <form
            className="flex w-full flex-col gap-4 text-left"
            onSubmit={(event) => {
              event.preventDefault();
              explain.mutate(text);
            }}
          >
            <Field label="The letter, as text" id="letter-text">
              <Textarea
                rows={9}
                lang="de"
                maxLength={12_000}
                value={text}
                placeholder="Sehr geehrte Damen und Herren …"
                onChange={(event) => setText(event.target.value)}
              />
            </Field>
            <div className="flex gap-2">
              <Button type="submit" disabled={text.trim().length < 40}>
                Explain it
              </Button>
              <Button variant="plain" tone="neutral" onClick={() => setPasting(false)}>
                Take a photo instead
              </Button>
            </div>
          </form>
        ) : (
          <>
            <LetterArt />
            <Text className="max-w-md text-balance">
              Take a photo of a letter from an office, your landlord, your insurance. It gets read,
              explained and deleted. Only the text stays, and only you see it.
            </Text>
            <div className="flex flex-wrap justify-center gap-2">
              <Button size="lg" onClick={() => picker.current?.click()}>
                <Camera />
                Photo of a letter
              </Button>
              <Button size="lg" variant="tinted" tone="neutral" onClick={() => setPasting(true)}>
                <FileText />
                Paste the text
              </Button>
            </div>
          </>
        )}
        <input
          ref={picker}
          type="file"
          accept="image/*"
          aria-label="Photo of a letter"
          className="hidden"
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) explain.mutate(file);
            event.target.value = "";
          }}
        />
        {today && <AllowanceNote allowance={today.allowance.letter} one="letter" many="letters" />}
      </Card>
      <StartError error={explain.error} />
      {error && !data && <LoadError error={error} retry={() => void refetch()} />}
      {open.length > 0 && <LetterList title="To do" letters={open} day={today?.day} />}
      {done.length > 0 && <LetterList title="Done" letters={done} day={today?.day} />}
      {!error && data && !letters.length && (
        <Alert tone="neutral">
          <MailOpen />
          <AlertDescription>
            Black out names and numbers first if you'd rather not share them. It works without them.
          </AlertDescription>
        </Alert>
      )}
    </>
  );
}

function LetterList({
  title,
  letters,
  day = localToday(),
}: {
  title: string;
  letters: Letter[];
  day: string | undefined;
}) {
  return (
    <ListSection title={title}>
      <List>
        {letters.map((letter) => (
          <ListItem
            key={letter.id}
            asChild
            title={<span dir="auto">{letter.title}</span>}
            description={letter.sender || shortDay(letter.createdAt)}
            trailing={
              letter.done ? (
                <CheckCheck aria-label="Done" className="size-5 text-success" />
              ) : (
                letter.deadline && (
                  <Badge tone={daysBetween(day, letter.deadline) <= 7 ? "danger" : "neutral"}>
                    {letter.analysis.deadlineSource === "counted" && "Estimated · "}
                    {inDays(day, letter.deadline)}
                  </Badge>
                )
              )
            }
            chevron
          >
            <Link to={`/app/letters/${letter.id}`} />
          </ListItem>
        ))}
      </List>
    </ListSection>
  );
}

function LetterArt() {
  return (
    <svg viewBox="0 0 160 100" aria-hidden className="h-28">
      <rect x="20" y="14" width="120" height="76" className="fill-das" />
      <path d="M20 14h120L80 62Z" className="fill-die" />
      <circle cx="80" cy="60" r="12" className="fill-der" />
    </svg>
  );
}

function OpeningLetter() {
  return (
    <svg viewBox="0 0 160 100" aria-hidden className="h-24 animate-pulse">
      <rect x="36" y="4" width="88" height="70" className="fill-fill-strong" />
      <path d="M50 20h60M50 32h60M50 44h38" className="stroke-ink" strokeWidth="5" />
      <path d="M20 40 80 78l60-38v56H20Z" className="fill-das" />
    </svg>
  );
}
