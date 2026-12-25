/** Twelve questions at most, no account, and an answer you can use. */
import { useMutation, useQuery } from "@tanstack/react-query";
import { ArrowRight } from "lucide-react";
import { motion } from "motion/react";
import { useState } from "react";
import { Link, useNavigate } from "react-router";
import { toast } from "sonner";

import { Button, Text, cn, springs } from "@/design-system";
import type { Level } from "@/shared/api.ts";
import {
  type CheckAnswer,
  checkLength,
  checkResult,
  checkState,
  LEVELS,
  NOT_SURE,
} from "@/shared/content/level-check.ts";
import { topicTitle } from "@/shared/content/topics.ts";

import { Session } from "../components/Session.tsx";
import { useGuestTalk, useGuestVisit } from "../features/guest.ts";
import { CheckQuestion } from "../features/level-check.tsx";
import { track } from "../lib/analytics.ts";
import { api, messageOf } from "../lib/api.ts";
import { authClient } from "../lib/auth.ts";
import { saveCheck } from "../lib/check.ts";
import { practised, profileQuery, queryClient } from "../lib/queries.ts";
import { LEVEL_TEXT } from "./WelcomePage.tsx";

export function CheckPage() {
  const [answers, setAnswers] = useState<CheckAnswer[]>([]);
  const state = checkState(answers, NOT_SURE);

  function answer(given: CheckAnswer) {
    const list = [...answers, given];
    setAnswers(list);
    if (!checkState(list, NOT_SURE).done) return;
    const result = checkResult(list, NOT_SURE);
    saveCheck(result);
    track("level checked", { level: result.level, questions: result.total, from: "check" });
  }

  const length = checkLength(NOT_SURE);
  return (
    <Session value={state.done ? length : state.asked} total={length} exit="/">
      {state.done ? (
        <Result answers={answers} again={() => setAnswers([])} />
      ) : (
        <CheckQuestion answers={answers} start={NOT_SURE} onAnswer={answer}>
          <Text variant="headline" tone="secondary" as="h1">
            What fits?
          </Text>
        </CheckQuestion>
      )}
    </Session>
  );
}

const SCENE_FOR: Record<Level, string> = {
  A1: "baeckerei-morgens",
  A2: "paket-beim-nachbarn",
  B1: "hausverwaltung-heizung-kalt",
  B2: "hausverwaltung-heizung-kalt",
};

function Result({ answers, again }: { answers: CheckAnswer[]; again: () => void }) {
  const result = checkResult(answers, NOT_SURE);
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
            <Link to="/welcome" state={{ level: result.level }}>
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
        {(!session || guest.isGuest || profile?.onboarded) && (
          <Button size="lg" variant="tinted" asChild>
            <Link to="/welcome" state={{ level: result.level }}>
              Make a learning plan
            </Link>
          </Button>
        )}
        <Button size="lg" variant="plain" tone="neutral" onClick={again}>
          Take it again
        </Button>
      </div>
    </div>
  );
}
