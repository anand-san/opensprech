/** One exercise: you answer, it says whether that's right and why. */
import { ArrowRight, Check, Volume2, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { type FormEvent, type ReactNode, useEffect, useMemo, useRef, useState } from "react";

import { Button, Field, Text, Textarea, cn, focusRing, pressable, springs } from "@/design-system";
import {
  type ChoiceExercise,
  type Exercise,
  type FixExercise,
  GAP,
  type GapExercise,
  type GenderExercise,
  grade,
  type OrderExercise,
  pieces,
  solution,
} from "@/shared/exercise.ts";
import type { Gender } from "@/shared/german/decline.ts";
import type { Verdict } from "@/shared/german/text.ts";
import { shuffle } from "@/shared/random.ts";

import { GenderShape } from "../art/gender.tsx";
import { Morph } from "../art/Morph.tsx";
import { SayButton } from "../components/SayButton.tsx";
import { Key, useKeys } from "../components/Session.tsx";
import { settings } from "../lib/settings.ts";
import { right as ding, wrong as buzz } from "../voice/sounds.ts";
import { hush, sayGerman } from "../voice/speaker.ts";

const TASKS: Record<Exercise["type"], string> = {
  choice: "What goes in the gap?",
  gap: "Fill the gap",
  order: "Put it in order",
  gender: "der, die or das?",
  fix: "Something's wrong. Write it right.",
  translate: "Write it in German",
  dictation: "Write what you hear",
};

interface Answer {
  given: string | string[];
  verdict: Verdict;
}

export function ExerciseView({
  exercise,
  onNext,
  last,
}: {
  exercise: Exercise;
  /** Called with whether the first answer was right. */
  onNext: (correct: boolean) => void;
  last: boolean;
}) {
  const [answer, setAnswer] = useState<Answer>();
  const submit = (given: string | string[]) => {
    if (answer) return;
    const verdict = grade(exercise, given);
    setAnswer({ given, verdict });
    if (settings.get().sounds) (verdict.correct ? ding : buzz)();
  };
  const next = () => answer && onNext(answer.verdict.correct);
  useKeys({ Enter: answer ? next : undefined, " ": answer ? next : undefined });

  return (
    <div className="flex flex-1 flex-col gap-8">
      <Text variant="headline" tone="secondary" as="h1">
        {TASKS[exercise.type]}
      </Text>
      <Body exercise={exercise} answer={answer} submit={submit} />
      <AnimatePresence>
        {answer && (
          <motion.div
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={springs.default}
            className="mt-auto"
          >
            <Feedback exercise={exercise} answer={answer} onNext={next} last={last} />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

interface BodyProps<T> {
  exercise: T;
  answer: Answer | undefined;
  submit: (given: string | string[]) => void;
}

function Body({ exercise, answer, submit }: BodyProps<Exercise>) {
  switch (exercise.type) {
    case "choice":
      return <Choice exercise={exercise} answer={answer} submit={submit} />;
    case "gap":
      return <Gaps exercise={exercise} answer={answer} submit={submit} />;
    case "order":
      return <Order exercise={exercise} answer={answer} submit={submit} />;
    case "gender":
      return <GenderPick exercise={exercise} answer={answer} submit={submit} />;
    case "fix":
      return <Fix exercise={exercise} answer={answer} submit={submit} />;
    case "translate":
      return (
        <Written answer={answer} submit={submit}>
          <Text variant="title-1" as="p" className="font-medium">
            {exercise.prompt}
          </Text>
        </Written>
      );
    case "dictation":
      return (
        <Written answer={answer} submit={submit}>
          <Listen text={exercise.text} />
        </Written>
      );
  }
}

function Feedback({
  exercise,
  answer,
  onNext,
  last,
}: {
  exercise: Exercise;
  answer: Answer;
  onNext: () => void;
  last: boolean;
}) {
  const { verdict } = answer;
  const full = solution(exercise);
  return (
    <div
      role="status"
      className={cn(
        "flex flex-col gap-3 rounded-card p-5",
        verdict.correct ? "bg-success-soft" : "bg-danger-soft",
      )}
    >
      <div className="flex items-start gap-3">
        <span
          aria-hidden
          className={cn(
            "flex size-7 shrink-0 items-center justify-center rounded-full [&_svg]:size-4",
            verdict.correct
              ? "bg-success text-success-foreground"
              : "bg-danger text-danger-foreground",
          )}
        >
          {verdict.correct ? <Check /> : <X />}
        </span>
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <Text variant="headline">
            {verdict.correct
              ? verdict.note === "umlaut"
                ? "Right. With its umlaut:"
                : "Right"
              : verdict.close
                ? "Almost"
                : "Not quite"}
          </Text>
          <div className="flex items-center gap-1">
            <Text variant="title-3" as="p" lang="de">
              {full}
            </Text>
            <SayButton text={full} />
          </div>
          {exercise.en && (
            <Text variant="subhead" tone="secondary">
              {exercise.en}
            </Text>
          )}
          {exercise.why && <Text variant="subhead">{exercise.why}</Text>}
        </div>
      </div>
      <Button size="lg" onClick={onNext} className="w-full" autoFocus>
        {last ? "Finish" : "Continue"}
        <ArrowRight />
      </Button>
    </div>
  );
}

function Choice({ exercise, answer, submit }: BodyProps<ChoiceExercise>) {
  const { options, sentence } = exercise;
  const parts = sentence.split(GAP);
  const filled = answer ? exercise.answer.split(" … ") : [];
  useKeys(
    Object.fromEntries(
      options.map((option, i) => [String(i + 1), answer ? undefined : () => submit(option)]),
    ),
  );
  return (
    <>
      <Text variant="title-1" as="p" lang="de" className="font-medium leading-relaxed">
        {parts.map((part, i) => (
          <span key={i}>
            {part}
            {i < parts.length - 1 && (
              <span
                className={cn(
                  "mx-0.5 inline-block min-w-16 border-b-3 text-center",
                  answer ? "border-transparent text-accent" : "border-ink",
                )}
              >
                {answer ? (
                  <motion.span
                    initial={{ opacity: 0, y: 14 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={springs.momentum}
                    className="inline-block"
                  >
                    {filled[i]}
                  </motion.span>
                ) : (
                  " "
                )}
              </span>
            )}
          </span>
        ))}
      </Text>
      <div className="grid gap-2 sm:grid-cols-2">
        {options.map((option, i) => (
          <Option
            key={option}
            state={optionState(answer, option, exercise.answer)}
            disabled={Boolean(answer)}
            onClick={() => submit(option)}
          >
            <Key>{i + 1}</Key>
            <span lang="de">{option}</span>
          </Option>
        ))}
      </div>
    </>
  );
}

type OptionState = "open" | "right" | "wrong" | "off";
const optionState = (answer: Answer | undefined, option: string, right: string): OptionState => {
  if (!answer) return "open";
  if (option === right) return "right";
  return option === answer.given ? "wrong" : "off";
};

export function Option({
  state,
  children,
  className,
  ...props
}: {
  state: OptionState;
  children: ReactNode;
  className?: string;
  disabled?: boolean;
  onClick?: () => void;
  "aria-label"?: string;
}) {
  return (
    <button
      type="button"
      className={cn(
        "flex min-h-14 items-center gap-3 rounded-control border-2 px-4 py-3 text-left text-body font-medium transition-colors duration-(--duration-fast)",
        state === "open" && "border-separator bg-surface hover:border-ink",
        state === "right" && "border-success bg-success-soft",
        state === "wrong" && "border-danger bg-danger-soft",
        state === "off" && "border-separator bg-surface opacity-50",
        focusRing,
        pressable,
        className,
      )}
      {...props}
    >
      {children}
    </button>
  );
}

function Gaps({ exercise, answer, submit }: BodyProps<GapExercise>) {
  const parts = exercise.sentence.split(GAP);
  const [given, setGiven] = useState<string[]>(() => parts.slice(1).map(() => ""));
  const first = useRef<HTMLInputElement>(null);
  const focused = useRef<HTMLInputElement | null>(null);
  useEffect(() => first.current?.focus(), []);
  const ready = given.every((g) => g.trim());
  const set = (i: number, value: string) => setGiven(given.map((g, k) => (k === i ? value : g)));
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        if (ready) submit(given.map((g) => g.trim()));
      }}
      className="flex flex-col gap-6"
    >
      <p lang="de" className="font-display text-title-1 font-medium leading-loose">
        {parts.map((part, i) => (
          <span key={i}>
            {part}
            {i < parts.length - 1 && (
              <input
                ref={i === 0 ? first : undefined}
                aria-label={`Gap ${i + 1}`}
                lang="de"
                value={given[i]}
                disabled={Boolean(answer)}
                autoCapitalize="off"
                autoComplete="off"
                autoCorrect="off"
                spellCheck={false}
                enterKeyHint="done"
                onFocus={(event) => (focused.current = event.currentTarget)}
                onChange={(event) => set(i, event.target.value)}
                style={{ width: `${Math.max(3.2, given[i]!.length * 0.62 + 1)}em` }}
                className={cn(
                  "mx-1 border-b-3 bg-transparent text-center outline-hidden",
                  !answer && "border-ink focus:border-accent",
                  answer &&
                    (answer.verdict.correct
                      ? "border-success text-success"
                      : "border-danger text-danger line-through"),
                )}
              />
            )}
          </span>
        ))}
      </p>
      {exercise.hint && (
        <Text tone="secondary" lang="de">
          {exercise.hint}
        </Text>
      )}
      {!answer && (
        <div className="flex items-center justify-between gap-3">
          <Umlauts
            onType={(letter) => {
              const input = focused.current ?? first.current;
              const at = Array.from(input?.form?.querySelectorAll("input") ?? []).indexOf(input!);
              set(Math.max(0, at), (given[Math.max(0, at)] ?? "") + letter);
              input?.focus();
            }}
          />
          <Button type="submit" size="lg" disabled={!ready}>
            Check
          </Button>
        </div>
      )}
    </form>
  );
}

/** For keyboards that don't have them. */
function Umlauts({ onType }: { onType: (letter: string) => void }) {
  return (
    <div className="flex gap-1" role="group" aria-label="German letters">
      {["ä", "ö", "ü", "ß"].map((letter) => (
        <Button
          key={letter}
          size="sm"
          variant="tinted"
          tone="neutral"
          icon
          shape="rounded"
          aria-label={letter}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => onType(letter)}
        >
          {letter}
        </Button>
      ))}
    </div>
  );
}

function Order({ exercise, answer, submit }: BodyProps<OrderExercise>) {
  const words = useMemo(() => {
    const list = pieces(exercise.answer).map((text, id) => ({ id, text }));
    // Never hand it over already solved
    for (let tries = 0; tries < 8; tries++) {
      const mixed = shuffle(list, Math.random);
      if (mixed.some((word, i) => word.id !== i)) return mixed;
    }
    return list.toReversed();
  }, [exercise]);
  const [placed, setPlaced] = useState<number[]>([]);
  const byId = new Map(words.map((word) => [word.id, word.text]));
  const toggle = (id: number) =>
    setPlaced(placed.includes(id) ? placed.filter((p) => p !== id) : [...placed, id]);
  const full = placed.length === words.length;
  const check = () => submit(placed.map((id) => byId.get(id)!).join(" "));
  useKeys({
    Enter: !answer && full ? check : undefined,
    Backspace: !answer && placed.length ? () => setPlaced(placed.slice(0, -1)) : undefined,
  });
  return (
    <>
      {exercise.en && !answer && <Text tone="secondary">{exercise.en}</Text>}
      <div
        role="group"
        aria-label="Your sentence"
        className="flex min-h-32 flex-wrap content-start gap-2 border-y-2 border-separator py-4"
      >
        {placed.map((id) => (
          <Piece key={id} id={id} onClick={() => toggle(id)} disabled={Boolean(answer)}>
            {byId.get(id)}
          </Piece>
        ))}
      </div>
      <div className="flex min-h-12 flex-wrap gap-2">
        {words
          .filter((word) => !placed.includes(word.id))
          .map((word) => (
            <Piece key={word.id} id={word.id} onClick={() => toggle(word.id)}>
              {word.text}
            </Piece>
          ))}
      </div>
      {!answer && (
        <Button size="lg" disabled={!full} onClick={check} className="self-end">
          Check
        </Button>
      )}
    </>
  );
}

function Piece({
  id,
  children,
  ...props
}: {
  id: number;
  children: ReactNode;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <motion.button
      type="button"
      layoutId={`piece-${id}`}
      transition={springs.momentum}
      lang="de"
      className={cn(
        "h-11 rounded-control bg-surface px-3.5 text-body font-medium shadow-control",
        focusRing,
      )}
      {...props}
    >
      {children}
    </motion.button>
  );
}

export const GENDERS: { gender: Gender; article: string }[] = [
  { gender: "m", article: "der" },
  { gender: "f", article: "die" },
  { gender: "n", article: "das" },
];

function GenderPick({ exercise, answer, submit }: BodyProps<GenderExercise>) {
  useKeys(
    Object.fromEntries(
      GENDERS.map(({ gender }, i) => [String(i + 1), answer ? undefined : () => submit(gender)]),
    ),
  );
  return (
    <>
      <Text variant="display" as="p" lang="de" className="text-center">
        {exercise.noun}
      </Text>
      {exercise.en && (
        <Text tone="secondary" className="-mt-6 text-center">
          {exercise.en}
        </Text>
      )}
      <div className="grid grid-cols-3 gap-3">
        {GENDERS.map(({ gender, article }, i) => (
          <Option
            key={gender}
            state={optionState(answer, gender, exercise.gender)}
            disabled={Boolean(answer)}
            onClick={() => submit(gender)}
            className="flex-col justify-center gap-3 py-6"
          >
            <GenderShape gender={gender} className="size-14" />
            <span lang="de" className="flex items-center gap-2">
              {article}
              <Key>{i + 1}</Key>
            </span>
          </Option>
        ))}
      </div>
    </>
  );
}

function Fix({ exercise, answer, submit }: BodyProps<FixExercise>) {
  const [text, setText] = useState(exercise.wrong);
  return (
    <form
      className="flex flex-col gap-5"
      onSubmit={(event) => {
        event.preventDefault();
        submit(text);
      }}
    >
      <Text variant="title-1" as="div" className="font-medium">
        <Morph
          wrong={exercise.wrong}
          right={exercise.answers[0] ?? exercise.wrong}
          corrected={Boolean(answer)}
        />
      </Text>
      {!answer && (
        <>
          {exercise.en && <Text tone="secondary">{exercise.en}</Text>}
          <GermanField value={text} onChange={setText} />
          <Button
            type="submit"
            size="lg"
            className="self-end"
            disabled={!text.trim() || text === exercise.wrong}
          >
            Check
          </Button>
        </>
      )}
      {answer && !answer.verdict.correct && (
        <Text tone="secondary" lang="de">
          {answer.given}
        </Text>
      )}
    </form>
  );
}

function GermanField({ value, onChange }: { value: string; onChange: (text: string) => void }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => ref.current?.focus(), []);
  return (
    <div className="flex flex-col gap-2">
      <Field id="exercise-answer" size="lg">
        <Textarea
          ref={ref}
          rows={2}
          lang="de"
          aria-label="Your answer"
          placeholder="Auf Deutsch …"
          autoCapitalize="sentences"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.shiftKey) {
              event.preventDefault();
              event.stopPropagation();
              event.currentTarget.form?.requestSubmit();
            }
          }}
        />
      </Field>
      <Umlauts
        onType={(letter) => {
          onChange(value + letter);
          ref.current?.focus();
        }}
      />
    </div>
  );
}

function Written({
  answer,
  submit,
  children,
}: {
  answer: Answer | undefined;
  submit: (given: string) => void;
  children: ReactNode;
}) {
  const [text, setText] = useState("");
  return (
    <form
      className="flex flex-col gap-5"
      onSubmit={(event: FormEvent) => {
        event.preventDefault();
        if (text.trim()) submit(text);
      }}
    >
      {children}
      {answer ? (
        !answer.verdict.correct && (
          <Text lang="de" tone="secondary">
            {answer.given}
          </Text>
        )
      ) : (
        <>
          <GermanField value={text} onChange={setText} />
          <Button type="submit" size="lg" className="self-end" disabled={!text.trim()}>
            Check
          </Button>
        </>
      )}
    </form>
  );
}

function Listen({ text }: { text: string }) {
  const [silent, setSilent] = useState(false);
  useEffect(() => {
    void sayGerman(text, 0.9).then((spoke) => setSilent(!spoke));
    return hush;
  }, [text]);
  return (
    <div className="flex flex-col items-start gap-3">
      <div className="flex gap-2">
        <Button size="lg" variant="tinted" onClick={() => void sayGerman(text, 0.9)}>
          <Volume2 />
          Play it again
        </Button>
        <Button size="lg" variant="plain" tone="neutral" onClick={() => void sayGerman(text, 0.6)}>
          Slowly
        </Button>
      </div>
      {silent && (
        <Text variant="subhead" tone="secondary">
          This device has no German voice. Read it instead: <span lang="de">{text}</span>
        </Text>
      )}
    </div>
  );
}
