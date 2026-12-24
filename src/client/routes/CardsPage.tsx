/** Going through what's due. Sentences are said out loud; for words you turn the card and are honest. */
import { useMutation, useQuery } from "@tanstack/react-query";
import { motion, useMotionValue, useTransform } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router";

import { Button, Text, cn, focusRing, pressable, springs } from "@/design-system";
import type { Card, DueCards, SpeechCheck } from "@/shared/api.ts";
import { topicTitle } from "@/shared/content/topics.ts";
import { genderOf } from "@/shared/german/text.ts";

import { German, GenderShape } from "../art/gender.tsx";
import { Morph } from "../art/Morph.tsx";
import { Explained, LoadError } from "../components/bits.tsx";
import { CardMeaning } from "../components/CardMeaning.tsx";
import { SayButton } from "../components/SayButton.tsx";
import { Key, Session, useKeys } from "../components/Session.tsx";
import { SpeakIt } from "../components/SpeakIt.tsx";
import { StartError, useStartTalk } from "../features/scenes.tsx";
import { api, type Grade, messageOf } from "../lib/api.ts";
import { interval, nextCards } from "../lib/dates.ts";
import { dueQuery, practised, todayQuery } from "../lib/queries.ts";
import { hush, sayGerman } from "../voice/speaker.ts";
import { RequireLearner } from "./AppLayout.tsx";

export function CardsPage() {
  return (
    <RequireLearner>
      <Loader />
    </RequireLearner>
  );
}

function Loader() {
  const [batch, setBatch] = useState(0);
  const { data, error, refetch, isFetching } = useQuery({
    // Its own copy: the count in the menu must not reshuffle the cards in hand
    queryKey: ["session", batch],
    queryFn: api.dueCards,
    gcTime: 0,
    staleTime: Number.POSITIVE_INFINITY,
  });
  if (error) {
    return (
      <Session value={0} total={1} exit="/app/words">
        <LoadError error={error} retry={() => void refetch()} />
      </Session>
    );
  }
  if (!data || isFetching) {
    return (
      <Session value={0} total={1} exit="/app/words">
        {null}
      </Session>
    );
  }
  return <Review key={batch} due={data} more={() => setBatch(batch + 1)} />;
}

function NextCards({ more }: { more: () => void }) {
  const { data, error, refetch, isFetching } = useQuery(dueQuery);
  if (error) return <LoadError error={error} retry={() => void refetch()} />;
  if (!data || isFetching) return null;
  if (data.due)
    return (
      <Button variant="tinted" onClick={more}>
        {data.due} more due
      </Button>
    );
  return data.nextDueAt && <Text tone="secondary">{nextCards(data.nextDueAt)}</Text>;
}

const GRADES: { grade: "again" | "good"; name: string; className: string }[] = [
  { grade: "again", name: "Again", className: "bg-die-soft text-die-ink" },
  { grade: "good", name: "Good", className: "bg-der-soft text-der-ink" },
];

interface ReviewItem {
  card: Card;
  practice: number;
}

const MAX_PRACTICE = 2;

/** Only the first answer changes the schedule. Keep the queue intact if saving fails. */
export async function nextReview(queue: ReviewItem[], grade: Grade) {
  const [{ card, practice }, ...rest] = queue;
  if (!practice) await api.reviewCard(card.id, grade);
  if (grade === "again" && practice < MAX_PRACTICE) rest.push({ card, practice: practice + 1 });
  return rest;
}

function Review({ due, more }: { due: DueCards; more: () => void }) {
  const [queue, setQueue] = useState(() => due.cards.map((card) => ({ card, practice: 0 })));
  const [turned, setTurned] = useState(false);
  const [heard, setHeard] = useState<SpeechCheck>();
  const saving = useRef(false);
  const { card, practice } = queue[0] ?? {};
  const save = useMutation({
    mutationFn: (grade: Grade) => nextReview(queue, grade),
    onSuccess: (next) => {
      setTurned(false);
      setHeard(undefined);
      setQueue(next);
    },
    onSettled: () => {
      saving.current = false;
    },
  });

  const finished = !card;
  useEffect(() => {
    if (finished) practised("cards");
  }, [finished]);
  useEffect(() => hush, [queue]);

  function turn() {
    if (turned || !card) return;
    setTurned(true);
    void sayGerman(card.front);
  }
  /** Said it out loud: the card turns by itself, and what came across suggests the grade. */
  function answer(result: SpeechCheck) {
    if (!result.heard || turned) return;
    setHeard(result);
    setTurned(true);
  }
  const suggested = heard ? (heard.correct ? "good" : "again") : undefined;
  function grade(value: Grade) {
    if (!turned || !card || saving.current) return;
    saving.current = true;
    save.mutate(save.isError ? save.variables : value);
  }
  useKeys({
    " ": turned ? () => grade(suggested ?? "good") : turn,
    Enter: turned ? () => grade(suggested ?? "good") : turn,
    ...Object.fromEntries(
      GRADES.map(({ grade: g }, i) => [
        String(i + 1),
        !practice || (practice < MAX_PRACTICE && g === "again") ? () => grade(g) : undefined,
      ]),
    ),
  });

  if (finished) {
    const rest = due.due - due.cards.length;
    const cardIds = due.cards.filter((c) => c.kind !== "mistake").map((c) => c.id);
    return (
      <Session value={1} total={1} exit="/app/words">
        <div className="flex flex-1 flex-col justify-center gap-6">
          <Stack count={due.cards.length} />
          <div className="flex flex-col gap-1">
            <Text variant="title-1">{due.cards.length ? "That's them" : "Nothing due"}</Text>
            {rest > 0 ? (
              <Text tone="secondary">{rest} more due</Text>
            ) : due.cards.length ? (
              <NextCards more={more} />
            ) : (
              due.nextDueAt && <Text tone="secondary">{nextCards(due.nextDueAt)}</Text>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            {rest > 0 && (
              <Button size="lg" onClick={more}>
                {Math.min(rest, 20)} more
              </Button>
            )}
            {cardIds.length >= 3 && <UseReviewedWords cardIds={cardIds} />}
            <Button
              size="lg"
              variant={rest > 0 ? "plain" : "filled"}
              tone={rest > 0 ? "neutral" : "accent"}
              asChild
            >
              <Link to="/app">Back to today</Link>
            </Button>
          </div>
        </div>
      </Session>
    );
  }

  return (
    <Session value={due.cards.length - queue.length} total={due.cards.length} exit="/app/words">
      <div className="flex flex-1 flex-col gap-6">
        <h1 className="sr-only">Your cards</h1>
        {practice > 0 && (
          <Text tone="secondary" className="text-center">
            Practice only. Your grade is saved.
          </Text>
        )}
        <Flashcard
          key={`${card.id}-${practice}`}
          card={card}
          turned={turned}
          heard={heard}
          onTurn={turn}
          onGrade={grade}
          practice={practice}
          disabled={save.isPending || save.isError}
        />
        <div className="mt-auto">
          {save.isError ? (
            <div className="flex flex-col gap-3">
              <Text tone="danger" role="alert">
                {messageOf(save.error)}
              </Text>
              <Button size="lg" onClick={() => grade(save.variables)}>
                Retry saving “{GRADES.find((g) => g.grade === save.variables)?.name}”
              </Button>
            </div>
          ) : turned && practice > 0 ? (
            <div className="flex gap-2">
              {practice < MAX_PRACTICE && (
                <Button
                  className="flex-1"
                  size="lg"
                  variant="tinted"
                  onClick={() => grade("again")}
                >
                  Again<Key>1</Key>
                </Button>
              )}
              <Button className="flex-1" size="lg" onClick={() => grade("good")}>
                Done<Key>Space</Key>
              </Button>
            </div>
          ) : turned ? (
            <div className="grid grid-cols-2 gap-2">
              {GRADES.map(({ grade: g, name, className }, i) => (
                <button
                  key={g}
                  type="button"
                  disabled={save.isPending}
                  aria-busy={save.isPending && save.variables === g}
                  onClick={() => grade(g)}
                  className={cn(
                    "flex min-h-16 flex-col items-center justify-center rounded-control",
                    className,
                    suggested && suggested !== g && "opacity-60",
                    focusRing,
                    pressable,
                  )}
                >
                  <span className="flex items-center gap-1.5 text-body font-semibold">
                    {name}
                    <Key>{i + 1}</Key>
                  </span>
                  <span className="text-caption tabular-nums">
                    {save.isPending && save.variables === g
                      ? "Saving…"
                      : interval(due.next[card.id]?.[g] ?? 0)}
                  </span>
                </button>
              ))}
            </div>
          ) : card.kind === "word" ? (
            <Button size="lg" className="h-16 w-full" onClick={turn}>
              Turn it over
              <Key>Space</Key>
            </Button>
          ) : (
            <div className="flex flex-col items-center gap-3">
              <SpeakIt
                key={card.id}
                size="lg"
                variant="filled"
                target={card.front}
                onResult={answer}
              />
              <Button variant="plain" tone="neutral" onClick={turn}>
                Turn it over
                <Key>Space</Key>
              </Button>
            </div>
          )}
        </div>
      </div>
    </Session>
  );
}

function UseReviewedWords({ cardIds }: { cardIds: string[] }) {
  const start = useStartTalk();
  const { data } = useQuery(todayQuery);
  const input = { kind: "words" as const, pace: data?.profile.pace ?? "patient", cardIds };
  return (
    <>
      <Button
        size="lg"
        variant="tinted"
        loading={start.isPending}
        onClick={() => start.mutate(input)}
      >
        Use them in a conversation
      </Button>
      <StartError error={start.error} />
    </>
  );
}

function Stack({ count }: { count: number }) {
  return (
    <div aria-hidden className="relative h-28">
      {Array.from({ length: Math.min(count, 12) }, (_, i) => (
        <motion.span
          key={i}
          initial={{ opacity: 0, y: -40, rotate: 0 }}
          animate={{ opacity: 1, y: 0, rotate: ((i * 37) % 19) - 9 }}
          transition={{ ...springs.momentum, delay: i * 0.04 }}
          className={cn(
            "absolute left-0 h-24 w-18 rounded-control",
            ["bg-der", "bg-die", "bg-das", "bg-ink"][i % 4],
          )}
          style={{ left: i * 14 }}
        />
      ))}
    </div>
  );
}

/** Turn it with a tap; throw it left if you didn't know it, right if you did. */
function Flashcard({
  card,
  turned,
  heard,
  onTurn,
  onGrade,
  practice,
  disabled,
}: {
  practice: number;
  disabled: boolean;
  card: Card;
  turned: boolean;
  heard: SpeechCheck | undefined;
  onTurn: () => void;
  onGrade: (grade: Grade) => void;
}) {
  const draggable = turned && !disabled && practice < MAX_PRACTICE;
  const x = useMotionValue(0);
  const rotate = useTransform(x, [-300, 300], [-12, 12]);
  const no = useTransform(x, [-120, -30], [1, 0]);
  const yes = useTransform(x, [30, 120], [0, 1]);
  return (
    <motion.div
      initial={{ opacity: 0, y: 30, scale: 0.97 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={springs.default}
      drag={draggable ? "x" : false}
      dragSnapToOrigin
      dragElastic={0.9}
      dragConstraints={{ left: 0, right: 0 }}
      style={{ x, rotate }}
      onDragEnd={(_, info) => {
        const far = info.offset.x + info.velocity.x * 0.2;
        if (Math.abs(far) < 140) return;
        onGrade(far > 0 ? "good" : "again");
      }}
      onClick={turned ? undefined : onTurn}
      className={cn(
        "relative flex min-h-80 flex-col items-center justify-center gap-4 rounded-sheet bg-surface p-8 text-center md:min-h-96",
        !turned && "cursor-pointer",
        draggable && "cursor-grab touch-pan-y active:cursor-grabbing",
      )}
    >
      <motion.span
        aria-hidden
        style={{ opacity: no }}
        className="absolute left-5 top-5 rounded-control bg-die-soft px-3 py-1 font-semibold text-die-ink"
      >
        Again
      </motion.span>
      <motion.span
        aria-hidden
        style={{ opacity: yes }}
        className="absolute right-5 top-5 rounded-control bg-der-soft px-3 py-1 font-semibold text-der-ink"
      >
        {practice ? "Done" : "Good"}
      </motion.span>
      {card.kind === "mistake" ? (
        <MistakeFace card={card} turned={turned} />
      ) : (
        <WordFace card={card} turned={turned} />
      )}
      {turned && heard && <Heard result={heard} />}
    </motion.div>
  );
}

/** Which words came across. The transcription errs too, so the learner has the last word. */
function Heard({ result }: { result: SpeechCheck }) {
  return result.correct ? (
    <Text variant="subhead" tone="success" role="status">
      Every word came across.
    </Text>
  ) : (
    <div role="status" className="flex flex-col items-center gap-1">
      <Text variant="caption">What came across</Text>
      <p lang="de" className="flex flex-wrap justify-center gap-x-[0.3em] text-subhead">
        {result.words.map(({ word, ok }, i) => (
          <span key={i} className={ok ? "text-success" : "text-danger underline decoration-dotted"}>
            {word}
            {!ok && <span className="sr-only"> (not heard)</span>}
          </span>
        ))}
      </p>
    </div>
  );
}

function MistakeFace({ card, turned }: { card: Card; turned: boolean }) {
  return (
    <>
      <Text variant="subhead" tone="secondary">
        {turned ? (card.topic ? topicTitle(card.topic) : "") : "You said this. How is it right?"}
      </Text>
      <Text as="div" variant="title-1" className="font-medium">
        <Morph
          wrong={card.wrong ?? card.front}
          right={card.front}
          corrected={turned}
          className="justify-center"
        />
      </Text>
      <CardMeaning key={card.id} id={card.id} meaning={card.back} />
      {turned && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.35 }}
          className="flex flex-col items-center gap-2"
        >
          <Explained tone="secondary">{card.why}</Explained>
          <SayButton text={card.front} />
        </motion.div>
      )}
    </>
  );
}

function WordFace({ card, turned }: { card: Card; turned: boolean }) {
  const gender = genderOf(card.front);
  // Without a meaning there's only the German side to start from
  const prompt = card.back || card.front;
  return (
    <>
      {card.back ? (
        <Explained
          variant={turned ? "body" : "title-1"}
          as="p"
          tone={turned ? "secondary" : "default"}
        >
          {prompt}
        </Explained>
      ) : (
        !turned && (
          <Text variant="title-1" as="p" lang="de">
            {prompt}
          </Text>
        )
      )}
      {!turned && card.back && (
        <Text variant="subhead" tone="secondary">
          {gender ? "Say it in German, with its article" : "Say it in German"}
        </Text>
      )}
      {turned && (
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={springs.default}
          className="flex flex-col items-center gap-3"
        >
          {gender && <GenderShape gender={gender} className="size-12" />}
          <Text variant="display" as="p" className="hyphens-auto">
            <German text={card.front} shape={false} />
          </Text>
          {card.example && (
            <Text lang="de" className="max-w-md">
              {card.example}
            </Text>
          )}
          <SayButton text={card.example || card.front} />
        </motion.div>
      )}
    </>
  );
}
