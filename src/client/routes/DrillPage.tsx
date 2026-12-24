import { useMutation } from "@tanstack/react-query";
import { Check, RotateCcw, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useMemo, useState } from "react";
import { Link, Navigate, useParams } from "react-router";
import { toast } from "sonner";

import { Button, Text, springs } from "@/design-system";
import { TOPIC_BY_ID, type TopicId } from "@/shared/content/topics.ts";
import { type Exercise, solution } from "@/shared/exercise.ts";
import { topicSession } from "@/shared/training/session.ts";

import { Session } from "../components/Session.tsx";
import { ExerciseView } from "../features/exercise.tsx";
import { api, messageOf } from "../lib/api.ts";
import { practised } from "../lib/queries.ts";
import { RequireLearner } from "./AppLayout.tsx";

export function DrillPage() {
  const { topic = "" } = useParams();
  const [round, setRound] = useState(0);
  if (!TOPIC_BY_ID.has(topic as TopicId)) return <Navigate to="/app/train" replace />;
  return (
    <RequireLearner>
      <Drill key={round} topic={topic as TopicId} again={() => setRound(round + 1)} />
    </RequireLearner>
  );
}

function Drill({ topic, again }: { topic: TopicId; again: () => void }) {
  const exercises = useMemo(() => topicSession(topic, Math.random), [topic]);
  // Whatever goes wrong comes round once more at the end. Only first tries count.
  const [queue, setQueue] = useState<Exercise[]>(exercises);
  const [at, setAt] = useState(0);
  const [answers, setAnswers] = useState<boolean[]>([]);
  const save = useMutation({
    mutationFn: (result: boolean[]) => api.saveDrill({ topic, answers: result }),
    onSuccess: () => practised(),
    onError: (error, result) =>
      toast.error(messageOf(error), {
        action: { label: "Save again", onClick: () => save.mutate(result) },
      }),
  });

  function next(correct: boolean) {
    const first = at < exercises.length;
    const results = first ? [...answers, correct] : answers;
    if (first) setAnswers(results);
    if (first && !correct) setQueue([...queue, queue[at]!]);
    if (results.length === exercises.length && first) save.mutate(results);
    setAt(at + 1);
  }

  const exercise = queue[at];
  return (
    <Session value={at} total={queue.length} exit={`/app/train/${topic}`}>
      {exercise ? (
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={at}
            initial={{ opacity: 0, x: 30 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -30, transition: { duration: 0.1 } }}
            transition={springs.default}
            className="flex flex-1 flex-col"
          >
            <ExerciseView exercise={exercise} onNext={next} last={at === queue.length - 1} />
          </motion.div>
        </AnimatePresence>
      ) : (
        <Result exercises={exercises} answers={answers} topic={topic} again={again} />
      )}
    </Session>
  );
}

function Result({
  exercises,
  answers,
  topic,
  again,
}: {
  exercises: Exercise[];
  answers: boolean[];
  topic: TopicId;
  again: () => void;
}) {
  const right = answers.filter(Boolean).length;
  const title = TOPIC_BY_ID.get(topic)!.title;
  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-3">
        <div aria-hidden className="flex gap-1.5">
          {answers.map((ok, i) => (
            <motion.span
              key={i}
              initial={{ scaleY: 0 }}
              animate={{ scaleY: 1 }}
              transition={{ ...springs.momentum, delay: i * 0.05 }}
              className={`h-14 flex-1 origin-bottom ${ok ? "bg-der" : "bg-die"}`}
            />
          ))}
        </div>
        <Text variant="display">
          {right} of {answers.length}
        </Text>
        <Text tone="secondary">
          {right === answers.length
            ? `${title}: nothing to add. We'll suggest another round later.`
            : right >= answers.length * 0.7
              ? "Good. The ones you missed are below."
              : "This one needs another round. That's what it's for."}
        </Text>
      </div>
      <ul className="flex flex-col divide-y divide-separator border-y border-separator">
        {exercises.map((exercise, i) => (
          <li key={i} className="flex items-start gap-3 py-2.5">
            {answers[i] ? (
              <Check aria-label="Right" className="mt-0.5 size-5 shrink-0 text-success" />
            ) : (
              <X aria-label="Wrong" className="mt-0.5 size-5 shrink-0 text-danger" />
            )}
            <div className="flex flex-col">
              <Text lang="de">{solution(exercise)}</Text>
              {!answers[i] && exercise.why && <Text variant="caption">{exercise.why}</Text>}
            </div>
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap gap-2">
        <Button size="lg" onClick={again}>
          <RotateCcw />
          Ten more
        </Button>
        <Button size="lg" variant="plain" tone="neutral" asChild>
          <Link to="/app">Done for now</Link>
        </Button>
      </div>
    </div>
  );
}
