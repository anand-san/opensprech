/** What the conversation showed: what to fix, what sounds more natural, what to keep. */
import { useMutation, useQuery } from "@tanstack/react-query";
import {
  ArrowRight,
  Check,
  ChevronDown,
  Lightbulb,
  RotateCcw,
  ScrollText,
  Trash2,
} from "lucide-react";
import { type ReactNode, useState } from "react";
import { Link, Navigate, useNavigate, useParams } from "react-router";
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
import { inSentences } from "@/shared/german/corrected.ts";
import { plain } from "@/shared/german/text.ts";
import { PLANS } from "@/shared/plans.ts";
import { usesEntry } from "@/shared/german/used.ts";

import { Portrait } from "../art/Portrait.tsx";
import { German } from "../art/gender.tsx";
import {
  CHECK_FAILED,
  Explained,
  LoadError,
  PageSkeleton,
  SectionTitle,
} from "../components/bits.tsx";
import { CorrectionCard } from "../components/CorrectionCard.tsx";
import { KeepButton, Words } from "../components/Words.tsx";
import { SayButton } from "../components/SayButton.tsx";
import { Onward } from "../features/again.tsx";
import { TheRealOne } from "../features/the-real-one.tsx";
import { ExamResult } from "../features/ExamResult.tsx";
import { DidItHelp } from "../features/Feedback.tsx";
import { GotRight } from "../features/got-right.tsx";
import { OnHomeScreen } from "../features/home-screen.tsx";
import { Misheard } from "../features/Misheard.tsx";
import { PlanProgress } from "../features/plan-review.tsx";
import { StartError, useStartTalk } from "../features/scenes.tsx";
import { api, messageOf } from "../lib/api.ts";
import { cardsQuery, practised, queryClient, talkQuery, todayQuery } from "../lib/queries.ts";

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
  if (talk.review.care) return <TakeCare talk={talk} />;
  return <Reviewed talk={talk} review={talk.review} metrics={talk.metrics} />;
}

/** Instead of a review, when it sounded as if somebody might harm themselves. */
function TakeCare({ talk }: { talk: Talk }) {
  return (
    <div className="flex max-w-prose flex-col gap-6">
      <Text variant="title-1">Take care of yourself</Text>
      <Text>
        If that was only part of the scene, all is well. If you meant it, you don't have to be alone
        with it. Talk to somebody now:
      </Text>
      <ul className="flex flex-col gap-4">
        {[
          {
            number: "0800 111 0 111",
            text: "Telefonseelsorge: free, anonymous, day and night, in German.",
          },
          { number: "112", text: "If you or somebody else is in danger right now." },
        ].map(({ number, text }) => (
          <Card asChild key={number}>
            <li>
              <Button variant="link" className="self-start text-title-3" asChild>
                <a href={`tel:${number.replaceAll(" ", "")}`}>{number}</a>
              </Button>
              <Text>{text}</Text>
            </li>
          </Card>
        ))}
      </ul>
      <Text>
        For other countries and languages, see{" "}
        <Button variant="link" asChild>
          <a href="https://findahelpline.com" rel="noreferrer">
            findahelpline.com
          </a>
        </Button>
        .
      </Text>
      <div className="flex flex-col border-y border-separator">
        <Fold title="The whole conversation" aside={<DeleteTalk id={talk.id} />}>
          <Transcript talk={talk} corrections={[]} />
        </Fold>
      </div>
    </div>
  );
}

const WEIGHTS: Record<Correction["weight"], number> = { blocks: 0, noticeable: 1, small: 2 };
/** More than this at once, and none of it sticks. */
const FIRST = 3;

/** One good thing, three to fix, what's next. Everything else is there for those who want it. */
function Reviewed({ talk, review, metrics }: { talk: Talk; review: Review; metrics: Metrics }) {
  const { data: today } = useQuery(todayQuery);
  const guest = today?.guest ?? false;
  const [good, ...more] = review.wentWell;
  return (
    <>
      <header className="grid grid-cols-[auto_1fr] items-center gap-x-5 gap-y-4 md:gap-x-8">
        <Portrait person={talk.person} className="size-20 rounded-card md:row-span-2 md:size-40" />
        <div className="flex flex-col gap-1 md:self-end">
          <Text variant="subhead" tone="secondary" lang="de">
            {talk.briefing.title}
          </Text>
          <Text variant="title-1">
            {talk.kind === "exam" ? "Your exam task" : OUTCOME[review.outcome]}
          </Text>
        </div>
        <div className="col-span-2 flex flex-col gap-3 md:col-span-1 md:self-start">
          {review.checkFailed && (
            <Alert tone="neutral">
              <AlertDescription>{CHECK_FAILED}</AlertDescription>
            </Alert>
          )}
          <Explained className="max-w-prose">{review.summary}</Explained>
          {good && <Worked>{good}</Worked>}
        </div>
      </header>

      {talk.exam && <ExamResult feedback={talk.exam} />}
      {talk.gotRight && <GotRight pair={talk.gotRight} />}
      {(review.checkFailed === false || review.corrections.length > 0) && (
        <Fixes talk={talk} corrections={review.corrections} />
      )}
      <Misheard talk={talk} />
      <PlanProgress talk={talk} />
      <Onward talk={talk} guest={guest} />
      <NextStep talk={talk} review={review} guest={guest} />
      <TheRealOne talk={talk} />
      <OnHomeScreen />
      {talk.words.length > 0 && <YourWords words={talk.words} turns={talk.turns} />}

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

      <Card>
        <Text variant="title-3">Next time</Text>
        <div className="flex gap-2.5">
          <Lightbulb aria-hidden className="mt-0.5 size-4.5 shrink-0 text-das-ink" />
          <Explained variant="subhead">{review.tip}</Explained>
        </div>
        {more.length > 0 && (
          <div className="flex flex-col gap-2.5 border-t border-separator pt-4">
            {more.map((line) => (
              <Worked key={line}>{line}</Worked>
            ))}
          </div>
        )}
      </Card>

      <DidItHelp talk={talk} />

      <div className="flex flex-col divide-y divide-separator border-y border-separator">
        <Fold title="In numbers">
          <Measured metrics={metrics} />
        </Fold>
        <Fold title="The whole conversation" aside={<DeleteTalk id={talk.id} />}>
          <Transcript talk={talk} corrections={review.corrections} />
        </Fold>
      </div>
    </>
  );
}

function Worked({ children }: { children: string }) {
  return (
    <div className="flex max-w-prose gap-2.5">
      <Check aria-hidden className="mt-0.5 size-4.5 shrink-0 text-success" />
      <Explained variant="subhead">{children}</Explained>
    </div>
  );
}

function Fixes({ talk, corrections }: { talk: Talk; corrections: Correction[] }) {
  const [all, setAll] = useState(false);
  const { data: saved } = useQuery(cardsQuery);
  const dismiss = useMutation({
    mutationFn: ({ wrong, undo }: { wrong: string; undo?: boolean }) =>
      api.dismiss(talk.id, wrong, undo),
    onSuccess: (updated, { wrong, undo }) => {
      queryClient.setQueryData(talkQuery(talk.id).queryKey, updated);
      practised("cards", "talks");
      if (!undo) {
        toast("Gone, and its card too.", {
          action: { label: "Undo", onClick: () => dismiss.mutate({ wrong, undo: true }) },
        });
      }
    },
    onError: (error) => toast.error(messageOf(error)),
  });
  if (!corrections.length) {
    return (
      <section className="flex flex-col gap-2">
        <SectionTitle>Nothing to fix</SectionTitle>
        <Text tone="secondary">
          {talk.review?.misheard?.length
            ? "No mistakes worth mentioning in what we understood."
            : "No mistakes worth mentioning. Try a harder scene, or somebody who talks at full speed."}
        </Text>
      </section>
    );
  }
  const sorted = [...corrections].sort((a, b) => WEIGHTS[a.weight] - WEIGHTS[b.weight]);
  const shown = all ? sorted : sorted.slice(0, FIRST);
  const mine = saved?.cards.filter((c) => c.source === `talk:${talk.id}` && c.wrong) ?? [];
  const said = talk.turns.filter((turn) => turn.role === "learner").map((turn) => turn.text);
  const sentences = inSentences(said, talk.review!);
  const { pace, thinking } = talk.metrics!;
  const spoken = pace !== null || thinking !== null;
  /** The card with the sentence this mistake was made in. */
  const cardOf = ({ right, why }: Correction) => {
    const it = sentences.find((s) => s.fixes.some((fix) => fix.right === right && fix.why === why));
    return it && mine.find((c) => c.wrong === it.wrong && plain(c.front) === plain(it.right));
  };
  return (
    <section className="flex flex-col gap-4">
      <SectionTitle>
        {sorted.length > FIRST
          ? "Fix these first"
          : sorted.length === 1
            ? "Fix one thing"
            : `Fix ${sorted.length} things`}
      </SectionTitle>
      <ul className="flex flex-col gap-4">
        {shown.map((correction) => (
          <CorrectionCard
            key={correction.wrong}
            correction={correction}
            heard={spoken}
            card={cardOf(correction)}
            onDismiss={() => dismiss.mutate({ wrong: correction.wrong })}
          />
        ))}
      </ul>
      {sorted.length > shown.length && (
        <Button variant="tinted" tone="neutral" className="self-start" onClick={() => setAll(true)}>
          {sorted.length - shown.length} more
          <ChevronDown />
        </Button>
      )}
      <Text variant="caption">
        These sentences are on your cards now. They come back until you say them right.
      </Text>
    </section>
  );
}

function Fold({
  title,
  aside,
  children,
}: {
  title: string;
  aside?: ReactNode;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <section className="flex flex-col gap-4 py-3">
      <div className="flex items-center justify-between gap-4">
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
          className={cn("flex flex-1 items-center gap-1.5 rounded-xs py-1", focusRing)}
        >
          <Text as="span" variant="headline">
            {title}
          </Text>
          <ChevronDown
            aria-hidden
            className={cn("size-4 transition-transform", open && "rotate-180")}
          />
        </button>
        {aside}
      </div>
      {open && children}
    </section>
  );
}

/** The words the conversation was built around, and whether they came out. */
function YourWords({ words, turns }: { words: TalkWord[]; turns: Turn[] }) {
  const lines = turns.filter((turn) => turn.role === "learner").map((turn) => turn.text);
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
            <span className="flex min-w-0 flex-1 flex-col">
              <Text as="span" variant="headline">
                <German text={word.de} />
                <span className="sr-only">{word.used ? ", used" : ", not used"}</span>
              </Text>
              {word.used && (
                <Text
                  as="span"
                  variant="subhead"
                  tone="secondary"
                  lang="de"
                  className="line-clamp-2"
                >
                  {lines.find((line) => usesEntry(word.de, line))}
                </Text>
              )}
            </span>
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
    <dl className="grid grid-cols-2 gap-x-6 gap-y-5 pb-4 pt-2 sm:grid-cols-3 lg:grid-cols-6">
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
  );
}

function NextStep({ talk, review, guest }: { talk: Talk; review: Review; guest: boolean }) {
  const start = useStartTalk();
  const { data: today } = useQuery(todayQuery);
  const planned = Boolean(today?.learningPlan);
  const { count } = PLANS.free.limits.talk;
  const topic = review.corrections.map((c) => c.topic).find(isTopicId);
  const again: StartTalkInput | null =
    talk.kind === "rehearsal"
      ? { kind: "again", talkId: talk.id }
      : talk.after
        ? { kind: "next", talkId: talk.after }
        : talk.sceneId
          ? {
              kind: "scene",
              sceneId: talk.sceneId,
              pace: review.outcome === "reached" ? "real" : talk.pace,
            }
          : null;
  // Somebody they may really have to talk to, not a friend and not an examiner
  const forReal =
    talk.kind === "rehearsal" || (talk.kind !== "exam" && talk.briefing.register === "Sie");
  if (guest) {
    // "What happened next" already asks
    if (talk.next) return null;
    return (
      <Card variant="accent" className="gap-4">
        <Text variant="title-2">
          {planned
            ? `Keep your plan and ${review.corrections.length ? "these corrections" : "this conversation"}`
            : review.corrections.length
              ? "Keep these corrections"
              : "Keep this conversation"}
        </Text>
        <Text>
          {planned
            ? `With a free account, everything here moves along: your learning plan, your cards, and ${count} conversations a week.`
            : `Create a free account and everything here moves with you: your cards, your drill plan and ${count} conversations a week.`}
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
          <Button size="lg" variant={talk.next ? "tinted" : "filled"} asChild>
            <Link to={`/app/train/${topic}`}>
              Train {topicTitle(topic)}
              <ArrowRight />
            </Link>
          </Button>
        )}
        {again && (
          <Button
            size="lg"
            variant={topic || talk.next ? "tinted" : "filled"}
            loading={start.isPending}
            onClick={() => start.mutate(again)}
          >
            <RotateCcw />
            {again.kind === "again"
              ? "Rehearse it again"
              : again.kind === "scene" && again.pace !== talk.pace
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
        {forReal && (
          <Button size="lg" variant="plain" asChild>
            <Link to="sheet">
              <ScrollText />
              Take it with you
            </Link>
          </Button>
        )}
      </div>
      <StartError error={start.error} />
    </div>
  );
}

function Transcript({ talk, corrections }: { talk: Talk; corrections: Correction[] }) {
  return (
    <ol className="flex flex-col gap-3 pb-4">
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
