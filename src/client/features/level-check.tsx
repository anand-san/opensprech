/** One question of the level check at a time: at /check, and on the way to a learning plan. */
import { AnimatePresence, motion } from "motion/react";
import { type ReactNode, useEffect, useRef, useState } from "react";

import { Button, Text, springs } from "@/design-system";
import {
  type CheckAnswer,
  type CheckItem,
  type CheckStart,
  nextItem,
} from "@/shared/content/level-check.ts";
import { GAP } from "@/shared/exercise.ts";
import { shuffle } from "@/shared/random.ts";

import { Key, useKeys } from "../components/Session.tsx";
import { Option } from "./exercise.tsx";

function ask(answers: readonly CheckAnswer[], start: CheckStart): CheckItem | null {
  const item = nextItem(answers, start, Math.random);
  return item && { ...item, options: shuffle(item.options, Math.random) };
}

export function CheckQuestion({
  answers,
  start,
  onAnswer,
  children,
}: {
  answers: readonly CheckAnswer[];
  start: CheckStart;
  onAnswer: (answer: CheckAnswer) => void;
  /** The line above the question. */
  children: ReactNode;
}) {
  const [now, setNow] = useState(() => ({ after: answers.length, item: ask(answers, start) }));
  // Another question for every answer, and the same one until then
  if (now.after !== answers.length) {
    setNow({ after: answers.length, item: ask(answers, start) });
  }
  const { item } = now;
  if (!item) return null;
  return (
    <div className="flex flex-col gap-8">
      {children}
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={item.id}
          initial={{ opacity: 0, x: 30 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -30, transition: { duration: 0.1 } }}
          transition={springs.default}
        >
          <Question
            item={item}
            focus={answers.length > 0}
            onAnswer={(right) => onAnswer({ id: item.id, right })}
          />
        </motion.div>
      </AnimatePresence>
    </div>
  );
}

function Question({
  item,
  focus,
  onAnswer,
}: {
  item: CheckItem;
  /** The button that was pressed is gone, so the next question takes the focus. */
  focus: boolean;
  onAnswer: (right: boolean) => void;
}) {
  const sentence = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (focus) sentence.current?.focus({ preventScroll: true });
    // Only when it appears
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const choose = (option: string) => onAnswer(option === item.answer);
  useKeys({
    ...Object.fromEntries(item.options.map((o, i) => [String(i + 1), () => choose(o)])),
    "0": () => onAnswer(false),
  });
  const parts = item.sentence.split(GAP);
  return (
    <div className="flex flex-col gap-8">
      <Text
        ref={sentence}
        tabIndex={-1}
        variant="title-1"
        as="p"
        lang="de"
        className="font-medium leading-relaxed outline-none"
      >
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
