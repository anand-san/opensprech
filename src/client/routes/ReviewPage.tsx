/** What the conversation showed: what to fix, what sounds more natural, what to keep. */
import { useMutation, useQuery } from "@tanstack/react-query";
import { ArrowRight, Check, ChevronDown, Lightbulb, RotateCcw, Trash2 } from "lucide-react";
import { type ReactNode, useState } from "react";
import { Link, Navigate, useNavigate, useParams } from "react-router";
import { toast } from "sonner";

import {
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
  Text,
  cn,
  focusRing,
} from "@/design-system";
import type {
  Correction,
  Metrics,
  Review,
  StartTalkInput,
  Talk,
  TalkWord,
  Turn,
} from "@/shared/api.ts";
import { isTopicId, topicTitle } from "@/shared/content/topics.ts";
import { plain } from "@/shared/german/text.ts";

import { Portrait } from "../art/Portrait.tsx";
import { German } from "../art/gender.tsx";
import { Explained, LoadError, PageSkeleton, SectionTitle } from "../components/bits.tsx";
import { CorrectionCard } from "../components/CorrectionCard.tsx";
import { KeepButton, Words } from "../components/Words.tsx";
import { SayButton } from "../components/SayButton.tsx";
import { Onward } from "../features/again.tsx";
import { ExamResult } from "../features/ExamResult.tsx";
import { StartError, useStartTalk } from "../features/scenes.tsx";
import { api, messageOf } from "../lib/api.ts";
import { practised, talkQuery, todayQuery } from "../lib/queries.ts";

const OUTCOME: Record<Review["outcome"], string> = {
  reached: "Got it done",
  partly: "Halfway there",
  missed: "Not this time",
};

export function ReviewPage() {
  const { id = "" } = useParams();
  const { data: talk, error, refetch } = useQuery(talkQuery(id));
  if (error) return <LoadError error={error} retry={() => void refetch()} />;
  if (!talk) return <PageSkeleton />;
  if (talk.status === "active") return <Navigate to={`/talk/${talk.id}`} replace />;
  if (!talk.review || !talk.metrics) return <Navigate to="/app/speak" replace />;
  return <Reviewed talk={talk} review={talk.review} metrics={talk.metrics} />;
}

function Reviewed({ talk, review, metrics }: { talk: Talk; review: Review; metrics: Metrics }) {
  const { data: today } = useQuery(todayQuery);
  return (
    <>
      <header className="grid items-center gap-6 md:grid-cols-[auto_1fr] md:gap-8">
        <Portrait person={talk.person} className="size-28 rounded-card md:size-40" />
        <div className="flex flex-col gap-2">
          <Text variant="subhead" tone="secondary" lang="de">
            {talk.briefing.title}
          </Text>
          <Text variant="title-1">
            {talk.kind === "exam" ? "Your exam task" : OUTCOME[review.outcome]}
          </Text>
          <Explained className="max-w-prose">{review.summary}</Explained>
        </div>
      </header>

      {talk.exam && <ExamResult feedback={talk.exam} />}

      <section className="flex flex-col gap-4">
        <SectionTitle>
          {review.corrections.length
            ? `Fix ${review.corrections.length === 1 ? "one thing" : `${review.corrections.length} things`}`
            : "Nothing to fix"}
        </SectionTitle>
        {review.corrections.length ? (
          <>
            <ul className="flex flex-col gap-4">
              {review.corrections.map((correction) => (
                <CorrectionCard key={correction.wrong} correction={correction} />
              ))}
            </ul>
            <Text variant="caption">
              These sentences are on your cards now. They come back until you say them right.
            </Text>
          </>
        ) : (
          <Text tone="secondary">
            No mistakes worth mentioning. Try a harder scene, or somebody who talks at full speed.
          </Text>
        )}
      </section>

      <Onward talk={talk} guest={today?.guest ?? false} />

      {talk.words.length > 0 && <YourWords words={talk.words} />}

      {review.native.length > 0 && (
        <section className="flex flex-col gap-4">
          <SectionTitle>Right already, but locals say</SectionTitle>
          <ul className="flex flex-col gap-4">
            {review.native.map((n) => (
              <Card asChild key={n.said} className="flex-row items-start gap-3">
                <li>
                  <div className="flex flex-1 flex-col gap-1">
                    <Text variant="subhead" tone="secondary" lang="de">
                      {n.said}
                    </Text>
                    <Text variant="title-3" lang="de">
                      {n.better}
                    </Text>
                    <Explained variant="subhead" tone="secondary">
                      {n.why}
                    </Explained>
                  </div>
                  <SayButton text={n.better} />
                  <KeepButton
                    entry={{ de: n.better, meaning: n.why, example: "" }}
                    source={`talk:${talk.id}`}
                  />
                </li>
              </Card>
            ))}
          </ul>
        </section>
      )}

      {review.words.length > 0 && (
        <section className="flex flex-col gap-4">
          <SectionTitle>Words worth keeping</SectionTitle>
          <ul className="grid gap-4 md:grid-cols-2">
            {review.words.map((word) => (
              <Card asChild key={word.de} className="flex-row items-start gap-3">
                <li>
                  <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <Text variant="title-3" as="p">
                      <German text={word.de} />
                    </Text>
                    <Explained variant="subhead">{word.meaning}</Explained>
                    <Text variant="subhead" tone="secondary" lang="de">
                      {word.example}
                    </Text>
                  </div>
                  <SayButton text={word.de} />
                  <KeepButton entry={word} source={`talk:${talk.id}`} />
                </li>
              </Card>
            ))}
          </ul>
        </section>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        {review.wentWell.length > 0 && (
          <Card>
            <Text variant="title-3">This worked</Text>
            <ul className="flex flex-col gap-2.5">
              {review.wentWell.map((line) => (
                <li key={line} className="flex gap-2.5">
                  <Check aria-hidden className="mt-0.5 size-4.5 shrink-0 text-success" />
                  <Explained variant="subhead">{line}</Explained>
                </li>
              ))}
            </ul>
          </Card>
        )}
        <Card>
          <Text variant="title-3">Next time</Text>
          <div className="flex gap-2.5">
            <Lightbulb aria-hidden className="mt-0.5 size-4.5 shrink-0 text-das-ink" />
            <Explained variant="subhead">{review.tip}</Explained>
          </div>
        </Card>
      </div>

      <Measured metrics={metrics} />
      <NextStep talk={talk} review={review} guest={today?.guest ?? false} />
      <Transcript talk={talk} corrections={review.corrections} />
    </>
  );
}

/** The words the conversation was built around, and whether they came out. */
function YourWords({ words }: { words: TalkWord[] }) {
  const used = words.filter((w) => w.used).length;
  return (
    <section className="flex flex-col gap-4">
      <SectionTitle>
        {used === words.length
          ? "You used all your words"
          : used
            ? `You used ${used} of your ${words.length} words`
            : "Your words didn't come up"}
      </SectionTitle>
      <ul className="grid gap-x-10 border-t border-separator md:grid-cols-2">
        {words.map((word) => (
          <li key={word.id} className="flex items-center gap-3 border-b border-separator py-3">
            <span
              aria-hidden
              className={cn(
                "flex size-6 shrink-0 items-center justify-center rounded-full",
                word.used ? "bg-das text-art-coal" : "border-2 border-fill-strong",
              )}
            >
              {word.used && <Check className="size-4" />}
            </span>
            <Text as="span" variant="headline" className="flex-1">
              <German text={word.de} />
              <span className="sr-only">{word.used ? ", used" : ", not used"}</span>
            </Text>
            <Explained as="span" variant="subhead" tone="secondary">
              {word.meaning}
            </Explained>
          </li>
        ))}
      </ul>
      <Text variant="caption">
        {used
          ? "What you said out loud counts as remembered on your cards. The rest comes back as usual."
          : "They stay on your cards and come back as usual."}
      </Text>
    </section>
  );
}

/** Counted, not judged. */
function Measured({ metrics }: { metrics: Metrics }) {
  const facts: { value: string; label: string }[] = [
    { value: String(metrics.words), label: "words in German" },
    { value: `${Math.round(metrics.variety * 100)}%`, label: "of them different" },
    { value: String(metrics.longest), label: "words in your longest turn" },
    ...(metrics.thinking !== null
      ? [{ value: `${metrics.thinking.toFixed(1)} s`, label: "before you answered" }]
      : []),
    ...(metrics.pace !== null ? [{ value: String(metrics.pace), label: "words a minute" }] : []),
    ...(metrics.questions > 0
      ? [
          {
            value: String(metrics.questions),
            label: metrics.questions === 1 ? "question asked" : "questions asked",
          },
        ]
      : []),
  ];
  return (
    <section className="flex flex-col gap-4">
      <SectionTitle>In numbers</SectionTitle>
      <dl className="grid grid-cols-2 gap-x-6 gap-y-5 border-y border-separator py-6 sm:grid-cols-3 lg:grid-cols-6">
        {facts.map((fact) => (
          <div key={fact.label} className="flex flex-col-reverse justify-end gap-0.5">
            <Text as="dt" variant="caption">
              {fact.label}
            </Text>
            <Text as="dd" variant="title-1" numeric>
              {fact.value}
            </Text>
          </div>
        ))}
      </dl>
    </section>
  );
}

function NextStep({ talk, review, guest }: { talk: Talk; review: Review; guest: boolean }) {
  const start = useStartTalk();
  const topic = review.corrections.map((c) => c.topic).find(isTopicId);
  const again: StartTalkInput | null = talk.after
    ? { kind: "next", talkId: talk.after }
    : talk.sceneId
      ? {
          kind: "scene",
          sceneId: talk.sceneId,
          pace: review.outcome === "reached" ? "real" : talk.pace,
        }
      : null;
  if (guest) {
    return (
      <Card variant="accent" className="gap-4">
        <Text variant="title-2">Keep these corrections</Text>
        <Text>
          Create a free account and everything here moves with you: your cards, your drill plan and
          three conversations a week.
        </Text>
        <Button asChild className="self-start">
          <Link to="/sign-in">Create a free account</Link>
        </Button>
      </Card>
    );
  }
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-2">
        {topic && (
          <Button size="lg" asChild>
            <Link to={`/app/train/${topic}`}>
              Train {topicTitle(topic)}
              <ArrowRight />
            </Link>
          </Button>
        )}
        {again && (
          <Button
            size="lg"
            variant={topic ? "tinted" : "filled"}
            loading={start.isPending}
            onClick={() => start.mutate(again)}
          >
            <RotateCcw />
            {again.kind === "scene" && again.pace !== talk.pace
              ? "Again, at real speed"
              : "Play it again"}
          </Button>
        )}
        {!topic && !again && (
          <Button size="lg" asChild>
            <Link to={talk.kind === "exam" ? "/app/exam" : "/app/speak"}>
              Next one
              <ArrowRight />
            </Link>
          </Button>
        )}
      </div>
      <StartError error={start.error} />
    </div>
  );
}

function Transcript({ talk, corrections }: { talk: Talk; corrections: Correction[] }) {
  const [open, setOpen] = useState(false);
  return (
    <section className="flex flex-col gap-4 border-t border-separator pt-4">
      <div className="flex items-center justify-between gap-4">
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
          className={cn("flex items-center gap-1.5 rounded-xs py-1", focusRing)}
        >
          <Text as="span" variant="headline">
            The whole conversation
          </Text>
          <ChevronDown
            aria-hidden
            className={cn("size-4 transition-transform", open && "rotate-180")}
          />
        </button>
        <DeleteTalk id={talk.id} />
      </div>
      {open && (
        <ol className="flex flex-col gap-3">
          {talk.turns.map((turn) => (
            <li
              key={turn.position}
              className={cn(
                "max-w-[85%] rounded-card px-4 py-2.5",
                turn.role === "learner" ? "self-end bg-accent-soft" : "self-start bg-surface",
              )}
            >
              <span className="sr-only">
                {turn.role === "learner" ? "You: " : `${talk.person.name}: `}
              </span>
              {turn.role === "learner" ? (
                <Marked turn={turn} corrections={corrections} />
              ) : (
                <Words text={turn.text} source={`talk:${talk.id}`} />
              )}
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

/** Your own line, with what was corrected underlined. */
function Marked({ turn, corrections }: { turn: Turn; corrections: Correction[] }) {
  const parts = turn.text.split(/(\s+)/);
  const bad = new Set<number>();
  for (const { wrong } of corrections) {
    const wanted = plain(wrong).split(" ");
    const spots = parts.map((part, i) => ({ word: plain(part), i })).filter((p) => p.word);
    for (let at = 0; at + wanted.length <= spots.length; at++) {
      if (wanted.every((word, k) => spots[at + k]!.word === word)) {
        for (let i = spots[at]!.i; i <= spots[at + wanted.length - 1]!.i; i++) bad.add(i);
      }
    }
  }
  const out: ReactNode[] = parts.map((part, i) =>
    bad.has(i) ? (
      <span key={i} className="underline decoration-die decoration-2 underline-offset-4">
        {part}
      </span>
    ) : (
      part
    ),
  );
  return <span lang="de">{out}</span>;
}

function DeleteTalk({ id }: { id: string }) {
  const navigate = useNavigate();
  const remove = useMutation({
    mutationFn: () => api.deleteTalk(id),
    onSuccess: () => {
      practised("talks");
      void navigate("/app/speak", { replace: true });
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
          <AlertDialogTitle>Delete this conversation?</AlertDialogTitle>
          <AlertDialogDescription>
            The transcript and its review go for good. Cards you got from it stay.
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
