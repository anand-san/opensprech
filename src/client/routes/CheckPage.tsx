/** Twelve questions at most, no account, and an answer you can use. */
import { useMutation, useQuery } from "@tanstack/react-query";
import { ArrowRight } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import { Link, useNavigate } from "react-router";
import { toast } from "sonner";

import { Button, Text, cn, springs } from "@/design-system";
import type { Level } from "@/shared/api.ts";
import {
  CHECK_LENGTH,
  type CheckAnswer,
  type CheckItem,
  checkResult,
  LEVELS,
  nextItem,
} from "@/shared/content/level-check.ts";
import { topicTitle } from "@/shared/content/topics.ts";
import { GAP } from "@/shared/exercise.ts";
import { shuffle } from "@/shared/random.ts";

import { Key, Session, useKeys } from "../components/Session.tsx";
import { Option } from "../features/exercise.tsx";
import { useGuestTalk, useGuestVisit } from "../features/guest.ts";
import { track } from "../lib/analytics.ts";
import { api, messageOf } from "../lib/api.ts";
import { authClient } from "../lib/auth.ts";
import { saveCheck } from "../lib/check.ts";
import { practised, profileQuery, queryClient } from "../lib/queries.ts";
import { LEVEL_TEXT } from "./WelcomePage.tsx";

const mixed = (item: CheckItem | null) =>
  item && { ...item, options: shuffle(item.options, Math.random) };

export function CheckPage() {
  const [answers, setAnswers] = useState<CheckAnswer[]>([]);
  const [item, setItem] = useState(() => mixed(nextItem([], Math.random)));

  function answer(right: boolean) {
    if (!item) return;
    const list = [...answers, { id: item.id, right }];
    setAnswers(list);
    const next = nextItem(list, Math.random);
    if (!next) {
      const result = checkResult(list);
      saveCheck(result);
      track("level checked", { level: result.level });
    }
    setItem(mixed(next));
  }

  return (
    <Session value={answers.length} total={CHECK_LENGTH} exit="/">
      {item ? (
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={item.id}
            initial={{ opacity: 0, x: 30 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -30, transition: { duration: 0.1 } }}
            transition={springs.default}
          >
            <Question item={item} onAnswer={answer} />
          </motion.div>
        </AnimatePresence>
      ) : (
        <Result
          answers={answers}
          again={() => {
            setAnswers([]);
            setItem(mixed(nextItem([], Math.random)));
          }}
        />
      )}
    </Session>
  );
}

function Question({ item, onAnswer }: { item: CheckItem; onAnswer: (right: boolean) => void }) {
  const choose = (option: string) => onAnswer(option === item.answer);
  useKeys({
    ...Object.fromEntries(item.options.map((o, i) => [String(i + 1), () => choose(o)])),
    "0": () => onAnswer(false),
  });
  const parts = item.sentence.split(GAP);
  return (
    <div className="flex flex-col gap-8">
      <Text variant="headline" tone="secondary" as="h1">
        What fits?
      </Text>
      <Text variant="title-1" as="p" lang="de" className="font-medium leading-relaxed">
        {parts.map((part, i) => (
          <span key={i}>
            {part}
            {i < parts.length - 1 && (
              <span className="mx-0.5 inline-block w-20 border-b-3 border-ink">
                <span className="sr-only">gap</span>&nbsp;
              </span>
            )}
          </span>
        ))}
      </Text>
      <div className="grid gap-2 sm:grid-cols-2">
        {item.options.map((option, i) => (
          <Option key={option} state="open" onClick={() => choose(option)}>
            <Key>{i + 1}</Key>
            <span lang="de">{option}</span>
          </Option>
        ))}
      </div>
      <Button variant="plain" tone="neutral" className="self-start" onClick={() => onAnswer(false)}>
        I don't know
      </Button>
    </div>
  );
}

const SCENE_FOR: Record<Level, string> = {
  A1: "baeckerei-morgens",
  A2: "paket-beim-nachbarn",
  B1: "hausverwaltung-heizung-kalt",
  B2: "hausverwaltung-heizung-kalt",
};

function Result({ answers, again }: { answers: CheckAnswer[]; again: () => void }) {
  const result = checkResult(answers);
  const navigate = useNavigate();
  const { data: session } = authClient.useSession();
  const { data: profile } = useQuery({ ...profileQuery, enabled: Boolean(session) });
  const guest = useGuestTalk();
  const train = useGuestVisit(result.level);
  const save = useMutation({
    mutationFn: () => api.saveProfile({ level: result.level }),
    onSuccess: (saved) => {
      queryClient.setQueryData(profileQuery.queryKey, saved);
      practised();
      void navigate("/app");
    },
    onError: (error) => toast.error(messageOf(error)),
  });
  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-4">
        <Text tone="secondary">You're around</Text>
        <div className="flex items-end gap-2" aria-hidden>
          {LEVELS.map((level, i) => {
            const on = i <= LEVELS.indexOf(result.level);
            return (
              <motion.span
                key={level}
                initial={{ scaleY: 0 }}
                animate={{ scaleY: 1 }}
                transition={{ ...springs.momentum, delay: i * 0.1 }}
                style={{ height: `${3 + i * 1.6}rem` }}
                className={cn(
                  "flex flex-1 origin-bottom items-end p-2.5 text-headline",
                  on
                    ? [
                        "bg-das text-art-coal",
                        "bg-der text-accent-foreground",
                        "bg-die text-accent-foreground",
                        "bg-ink text-canvas",
                      ][i]
                    : "bg-fill text-ink-tertiary",
                )}
              >
                {level}
              </motion.span>
            );
          })}
        </div>
        <Text variant="title-1">
          {result.level}: {LEVEL_TEXT[result.level].name.toLowerCase()}
        </Text>
        <Text tone="secondary">
          {result.right} of {result.total} right. This checks grammar and words. Speaking may feel
          easier or harder.
        </Text>
      </div>
      {result.weak.length > 0 && (
        <div className="flex flex-col gap-2">
          <Text variant="headline">What to look at first</Text>
          <ul className="flex flex-col divide-y divide-separator border-y border-separator">
            {result.weak.slice(0, 4).map((topic) => (
              <li key={topic} className="flex items-center justify-between gap-3 py-2.5">
                <Text>{topicTitle(topic)}</Text>
                <Button
                  variant="link"
                  className="text-subhead"
                  disabled={train.isPending || guest.isPending}
                  onClick={() => train.mutate(`/train/${topic}`)}
                >
                  Train<span className="sr-only"> {topicTitle(topic)}</span>
                </Button>
              </li>
            ))}
          </ul>
          {train.error && (
            <Text tone="danger" role="alert">
              {messageOf(train.error)}
            </Text>
          )}
        </div>
      )}
      {guest.limit ? (
        <Text role="status">{guest.limit}</Text>
      ) : (
        guest.error && (
          <Text tone="danger" variant="subhead">
            {messageOf(guest.error)}
          </Text>
        )
      )}
      <div className="flex flex-wrap gap-2">
        {guest.limit ? (
          <Button size="lg" asChild>
            <Link to="/sign-in">Sign in for free</Link>
          </Button>
        ) : session && !guest.isGuest && profile?.onboarded ? (
          <Button size="lg" loading={save.isPending} onClick={() => save.mutate()}>
            {profile.level === result.level
              ? "Back to OpenSprech"
              : `Set my level to ${result.level}`}
          </Button>
        ) : session && !guest.isGuest ? (
          <Button size="lg" asChild>
            <Link to="/welcome">
              Carry on
              <ArrowRight />
            </Link>
          </Button>
        ) : (
          <Button
            size="lg"
            loading={guest.isPending}
            disabled={train.isPending}
            onClick={() => guest.mutate({ sceneId: SCENE_FOR[result.level], level: result.level })}
          >
            Now say something
            <ArrowRight />
          </Button>
        )}
        <Button size="lg" variant="plain" tone="neutral" onClick={again}>
          Take it again
        </Button>
      </div>
    </div>
  );
}
