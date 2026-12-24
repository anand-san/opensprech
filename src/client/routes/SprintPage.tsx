/** One minute of der, die, das. */
import { useMutation } from "@tanstack/react-query";
import { AnimatePresence, motion } from "motion/react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router";
import { toast } from "sonner";

import { Button, Text, cn, focusRing, pressable, springs } from "@/design-system";
import { ARTICLE, type Gender } from "@/shared/german/decline.ts";
import { genderClue, type LexNoun, NOUNS } from "@/shared/german/nouns.ts";
import { shuffle } from "@/shared/random.ts";

import { German, GenderShape } from "../art/gender.tsx";
import { Key, Session, useKeys } from "../components/Session.tsx";
import { GENDERS } from "../features/exercise.tsx";
import { api, messageOf } from "../lib/api.ts";
import { practised } from "../lib/queries.ts";
import { settings } from "../lib/settings.ts";
import { right as ding, wrong as buzz } from "../voice/sounds.ts";
import { RequireLearner } from "./AppLayout.tsx";

const SECONDS = 60;
const BEST = "opensprech.sprint";
const best = () => Number(localStorage.getItem(BEST) ?? 0);

export function SprintPage() {
  const [round, setRound] = useState(0);
  return (
    <RequireLearner>
      <Sprint key={round} again={() => setRound(round + 1)} />
    </RequireLearner>
  );
}

interface Try {
  noun: LexNoun;
  given: Gender;
}

export function saveSprint(tries: Try[]) {
  return api.saveDrill({ topic: "gender", answers: tries.map((t) => t.given === t.noun.g) });
}

function Sprint({ again }: { again: () => void }) {
  const nouns = useMemo(() => shuffle(NOUNS, Math.random), []);
  const [started, setStarted] = useState(false);
  const [left, setLeft] = useState(SECONDS);
  const [tries, setTries] = useState<Try[]>([]);
  const [flash, setFlash] = useState<Try | null>(null);
  const [record] = useState(best);
  const noun = nouns[tries.length % nouns.length]!;
  const over = left <= 0;
  const right = tries.filter((t) => t.given === t.noun.g).length;
  const save = useMutation({
    mutationFn: saveSprint,
    onSuccess: () => practised(),
    onError: (error, result) =>
      toast.error(messageOf(error), {
        action: { label: "Save again", onClick: () => save.mutate(result) },
      }),
  });

  useEffect(() => {
    if (!started) return;
    const end = performance.now() + SECONDS * 1000;
    const timer = setInterval(() => {
      const rest = Math.max(0, (end - performance.now()) / 1000);
      setLeft(rest);
      if (rest === 0) clearInterval(timer);
    }, 100);
    return () => clearInterval(timer);
  }, [started]);

  const saved = useRef(false);
  const { mutate } = save;
  useEffect(() => {
    if (!over || saved.current) return;
    saved.current = true;
    if (right > best()) localStorage.setItem(BEST, String(right));
    if (tries.length >= 5) mutate(tries);
  }, [over, right, tries, mutate]);

  const answer = useCallback(
    (given: Gender) => {
      if (over || flash) return;
      setStarted(true);
      const attempt = { noun, given };
      const correct = given === noun.g;
      if (settings.get().sounds) (correct ? ding : buzz)();
      setTries((list) => [...list, attempt]);
      if (!correct) {
        // Long enough to read the right one, short enough to keep the pace
        setFlash(attempt);
        setTimeout(() => setFlash(null), 900);
      }
    },
    [over, flash, noun],
  );
  useKeys(
    Object.fromEntries(
      GENDERS.map(({ gender }, i) => [String(i + 1), over ? undefined : () => answer(gender)]),
    ),
  );

  if (over) return <Over tries={tries} right={right} record={record} again={again} />;
  return (
    <Session
      value={SECONDS - left}
      total={SECONDS}
      exit="/app/train"
      aside={
        <Text variant="title-3" as="p" numeric aria-label={`${right} right`}>
          {right}
        </Text>
      }
    >
      <div className="flex flex-1 flex-col justify-center gap-12">
        <h1 className="sr-only">One minute of der, die, das</h1>
        <div className="relative flex min-h-36 flex-col items-center justify-center text-center">
          <AnimatePresence mode="popLayout" initial={false}>
            {flash ? (
              <motion.div
                key={`wrong-${flash.noun.de}`}
                initial={{ x: 0 }}
                animate={{ x: [0, -10, 10, -6, 6, 0] }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.35 }}
              >
                <Text variant="display" as="p">
                  <German text={`${ARTICLE[flash.noun.g]} ${flash.noun.de}`} />
                </Text>
                <Text tone="secondary">{genderClue(flash.noun) ?? flash.noun.en}</Text>
              </motion.div>
            ) : (
              <motion.div
                key={noun.de}
                initial={{ opacity: 0, y: 28 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -28, transition: { duration: 0.1 } }}
                transition={springs.default}
              >
                <Text variant="display" as="p" lang="de">
                  {noun.de}
                </Text>
                <Text tone="secondary">{noun.en}</Text>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
        <div className="grid grid-cols-3 gap-3">
          {GENDERS.map(({ gender, article }, i) => (
            <button
              key={gender}
              type="button"
              onClick={() => answer(gender)}
              className={cn(
                "flex flex-col items-center gap-4 rounded-card bg-surface py-8",
                focusRing,
                pressable,
              )}
            >
              <GenderShape gender={gender} className="size-16 md:size-20" />
              <Text as="span" variant="title-3" lang="de" className="flex items-center gap-2">
                {article}
                <Key>{i + 1}</Key>
              </Text>
            </button>
          ))}
        </div>
        <Text tone="secondary" className="min-h-[1lh] text-center">
          {!started && "The minute starts with your first answer."}
        </Text>
      </div>
    </Session>
  );
}

function Over({
  tries,
  right,
  record,
  again,
}: {
  tries: Try[];
  right: number;
  record: number;
  again: () => void;
}) {
  const missed = tries.filter((t) => t.given !== t.noun.g);
  return (
    <Session value={1} total={1} exit="/app/train">
      <div className="flex flex-col gap-8">
        <div className="flex flex-col gap-1">
          <Text variant="display" as="h1">
            {right} right
          </Text>
          <Text tone="secondary">
            {right > record
              ? record
                ? `Your best yet. It was ${record}.`
                : "That's your number to beat."
              : `Your best is ${record}.`}
          </Text>
        </div>
        {missed.length > 0 && (
          <ul className="flex flex-col divide-y divide-separator border-y border-separator">
            {missed.map(({ noun }, i) => (
              <li key={i} className="flex flex-col py-2.5">
                <Text variant="title-3" as="p">
                  <German text={`${ARTICLE[noun.g]} ${noun.de}`} />
                </Text>
                <Text variant="subhead" tone="secondary">
                  {genderClue(noun) ?? noun.en}
                </Text>
              </li>
            ))}
          </ul>
        )}
        <div className="flex flex-wrap gap-2">
          <Button size="lg" onClick={again}>
            Another minute
          </Button>
          <Button size="lg" variant="plain" tone="neutral" asChild>
            <Link to="/app/train">Done</Link>
          </Button>
        </div>
      </div>
    </Session>
  );
}
