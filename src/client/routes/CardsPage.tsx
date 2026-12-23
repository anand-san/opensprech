/** Going through what's due. You say it, turn the card, and are honest about it. */
import { useMutation, useQuery } from "@tanstack/react-query";
import { animate, motion, useMotionValue, useTransform } from "motion/react";
import { useEffect, useState } from "react";
import { Link } from "react-router";
import { toast } from "sonner";

import { Button, Text, cn, focusRing, pressable, springs } from "@/design-system";
import type { Card, DueCards } from "@/shared/api.ts";
import { topicTitle } from "@/shared/content/topics.ts";
import { genderOf } from "@/shared/german/text.ts";

import { German, GenderShape } from "../art/gender.tsx";
import { Morph } from "../art/Morph.tsx";
import { Explained, LoadError } from "../components/bits.tsx";
import { SayButton } from "../components/SayButton.tsx";
import { Key, Session, useKeys } from "../components/Session.tsx";
import { UseWords } from "../features/scenes.tsx";
import { api, type Grade, messageOf } from "../lib/api.ts";
import { interval } from "../lib/dates.ts";
import { practised, queryClient } from "../lib/queries.ts";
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

const GRADES: { grade: Grade; name: string; className: string }[] = [
  { grade: "again", name: "Again", className: "bg-die-soft text-die-ink" },
  { grade: "hard", name: "Hard", className: "bg-das-soft text-das-ink" },
  { grade: "good", name: "Good", className: "bg-der-soft text-der-ink" },
  { grade: "easy", name: "Easy", className: "bg-fill text-ink" },
];

function Review({ due, more }: { due: DueCards; more: () => void }) {
  // A card you didn't know comes back once more before the session ends
  const [queue, setQueue] = useState<Card[]>(due.cards);
  const [at, setAt] = useState(0);
  const [turned, setTurned] = useState(false);
  const [known, setKnown] = useState(0);
  const card = queue[at];
  const save = useMutation({
    mutationFn: ({ id, grade }: { id: string; grade: Grade }) => api.reviewCard(id, grade),
    onError: (error) => toast.error(messageOf(error)),
  });

  const finished = !card;
  useEffect(() => {
    if (finished) {
      practised();
      void queryClient.invalidateQueries({ queryKey: ["cards"] });
    }
  }, [finished]);
  useEffect(() => hush, [at]);

  function turn() {
    if (turned || !card) return;
    setTurned(true);
    void sayGerman(card.front);
  }
  function grade(value: Grade) {
    if (!turned || !card) return;
    const repeat = queue.indexOf(card) !== at;
    // The second look in one session is practice: it was graded already
    if (!repeat) save.mutate({ id: card.id, grade: value });
    if (value === "again") setQueue([...queue, card]);
    else setKnown(known + 1);
    setTurned(false);
    setAt(at + 1);
  }
  useKeys({
    " ": turned ? () => grade("good") : turn,
    Enter: turned ? () => grade("good") : turn,
    ...Object.fromEntries(GRADES.map(({ grade: g }, i) => [String(i + 1), () => grade(g)])),
  });

  if (finished) {
    const rest = due.due - due.cards.length;
    return (
      <Session value={1} total={1} exit="/app/words">
        <div className="flex flex-1 flex-col justify-center gap-6">
          <Stack count={due.cards.length} />
          <div className="flex flex-col gap-1">
            <Text variant="title-1">{due.cards.length ? "That's them" : "Nothing due"}</Text>
            <Text tone="secondary">
              {due.cards.length
                ? `${due.cards.length} ${due.cards.length === 1 ? "card" : "cards"}, each at the moment it needed you.`
                : "Come back tomorrow, or go and talk to somebody."}
            </Text>
          </div>
          <div className="flex flex-wrap gap-2">
            {rest > 0 && (
              <Button size="lg" onClick={more}>
                {Math.min(rest, 20)} more
              </Button>
            )}
            {due.cards.filter((c) => c.kind !== "mistake").length >= 3 && (
              <UseWords size="lg" variant="tinted">
                Use them in a conversation
              </UseWords>
            )}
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
    <Session value={known} total={due.cards.length} exit="/app/words">
      <div className="flex flex-1 flex-col gap-6">
        <Flashcard key={at} card={card} turned={turned} onTurn={turn} onGrade={grade} />
        <div className="mt-auto">
          {turned ? (
            <div className="grid grid-cols-4 gap-2">
              {GRADES.map(({ grade: g, name, className }, i) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => grade(g)}
                  className={cn(
                    "flex min-h-16 flex-col items-center justify-center rounded-control",
                    className,
                    focusRing,
                    pressable,
                  )}
                >
                  <span className="flex items-center gap-1.5 text-body font-semibold">
                    {name}
                    <Key>{i + 1}</Key>
                  </span>
                  <span className="text-caption tabular-nums">
                    {interval(due.next[card.id]?.[g] ?? 0)}
                  </span>
                </button>
              ))}
            </div>
          ) : (
            <Button size="lg" className="h-16 w-full" onClick={turn}>
              Turn it over
              <Key>Space</Key>
            </Button>
          )}
        </div>
      </div>
    </Session>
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
  onTurn,
  onGrade,
}: {
  card: Card;
  turned: boolean;
  onTurn: () => void;
  onGrade: (grade: Grade) => void;
}) {
  const x = useMotionValue(0);
  const rotate = useTransform(x, [-300, 300], [-12, 12]);
  const no = useTransform(x, [-120, -30], [1, 0]);
  const yes = useTransform(x, [30, 120], [0, 1]);
  return (
    <motion.div
      initial={{ opacity: 0, y: 30, scale: 0.97 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={springs.default}
      drag={turned ? "x" : false}
      dragSnapToOrigin
      dragElastic={0.9}
      dragConstraints={{ left: 0, right: 0 }}
      style={{ x, rotate }}
      onDragEnd={(_, info) => {
        const far = info.offset.x + info.velocity.x * 0.2;
        if (Math.abs(far) < 140) return;
        void animate(x, Math.sign(far) * 700, { duration: 0.18 }).then(() =>
          onGrade(far > 0 ? "good" : "again"),
        );
      }}
      onClick={turned ? undefined : onTurn}
      className={cn(
        "relative flex min-h-80 flex-col items-center justify-center gap-4 rounded-sheet bg-surface p-8 text-center md:min-h-96",
        turned ? "cursor-grab touch-pan-y active:cursor-grabbing" : "cursor-pointer",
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
        Good
      </motion.span>
      {card.kind === "mistake" ? (
        <MistakeFace card={card} turned={turned} />
      ) : (
        <WordFace card={card} turned={turned} />
      )}
    </motion.div>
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
