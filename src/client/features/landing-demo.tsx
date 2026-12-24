/** The product, played out on the front page: somebody asks, you answer, the sentence fixes itself. */
import { ArrowRight, Pause, Play, Square, Volume2 } from "lucide-react";
import { AnimatePresence, motion, useInView, useMotionValue, useReducedMotion } from "motion/react";
import { type ReactNode, useEffect, useRef, useState } from "react";

import { Button, Text, cn, focusRing, springs } from "@/design-system";
import type { Person } from "@/shared/api.ts";
import { doorOf } from "@/shared/content/doorstep.ts";
import { MISTAKE } from "@/shared/content/front.ts";
import type { Gender } from "@/shared/german/decline.ts";

import { German, GenderShape } from "../art/gender.tsx";
import { Morph } from "../art/Morph.tsx";
import { Portrait, stageOf } from "../art/Portrait.tsx";
import { SentencePoster } from "../art/SentencePoster.tsx";
import { EXAMPLE_CALL, useExampleCall } from "./example-call.ts";

interface Act {
  person: Person;
  /** How they'd be addressed, and where they are. */
  name: string;
  place: string;
  asks: string;
  wrong: string;
  right: string;
  why: string;
}

const ACTS: Act[] = [
  {
    person: doorOf("hausverwaltung-heizung-kalt").person,
    name: "Frau Neumann",
    place: "Hausverwaltung",
    asks: "Hausverwaltung, Neumann, guten Tag. Was kann ich für Sie tun?",
    wrong: "Ich rufe an, weil meine Heizung ist kaputt.",
    right: "Ich rufe an, weil meine Heizung kaputt ist.",
    why: "After weil, the verb goes to the end.",
  },
  {
    person: doorOf("hausarzt-neuer-termin").person,
    name: "Frau Kowalski",
    place: "Hausarztpraxis",
    asks: "Hausarztpraxis, Kowalski, guten Morgen.",
    wrong: "Guten Morgen, ich brauche ein Termin.",
    right: "Guten Morgen, ich brauche einen Termin.",
    why: "It's der Termin. What you need is in the accusative, so ein becomes einen.",
  },
  {
    person: doorOf("buergeramt-anmeldung").person,
    name: "Herr Albrecht",
    place: "Bürgeramt",
    asks: "Haben Sie das Formular dabei?",
    wrong: "Nein, ich habe vergessen es zu Hause.",
    right: "Nein, ich habe es zu Hause vergessen.",
    why: "In the past with haben, vergessen goes to the end.",
  },
  {
    person: doorOf("baeckerei-morgens").person,
    name: "Herr Demir",
    place: "Bäckerei",
    asks: "Guten Morgen! Was darf's sein?",
    wrong: "Ich nehme der Kuchen da vorne.",
    right: "Ich nehme den Kuchen da vorne.",
    why: "What you take is in the accusative: der becomes den.",
  },
];

type Beat = "asks" | "answers" | "fixed";
const LENGTH: Record<Beat, number> = { asks: 2400, answers: 2000, fixed: 4400 };
const NEXT: Record<Beat, Beat> = { asks: "answers", answers: "fixed", fixed: "asks" };

/** Moves somebody's mouth while they speak. */
function useMouth(speaking: boolean, seconds: number, take: unknown) {
  const mouth = useMotionValue(0);
  useEffect(() => {
    if (!speaking) return;
    let step = 0;
    const timer = setInterval(() => {
      step++;
      mouth.set(step * 0.095 > seconds ? 0 : 0.2 + Math.abs(Math.sin(step * 1.9)) * 0.8);
    }, 95);
    return () => {
      clearInterval(timer);
      mouth.set(0);
    };
  }, [mouth, seconds, speaking, take]);
  return mouth;
}

/**
 * Somebody asks, you answer, and your sentence puts itself right. It starts with
 * your mistake, so the point is there at first sight. Without motion, the wrong
 * and the right sentence stand below each other, and a button shows the next.
 */
export function LiveDemo() {
  const still = useReducedMotion() ?? false;
  const frame = useRef<HTMLElement>(null);
  const seen = useInView(frame, { initial: true, amount: 0.2 });
  const [index, setIndex] = useState(0);
  const [beat, setBeat] = useState<Beat>("answers");
  const [paused, setPaused] = useState(false);
  const call = useExampleCall({
    onEnd: () => {
      // What was wrong on the call is what gets put right first
      setIndex(0);
      setBeat("answers");
      setPaused(false);
    },
  });
  const calling = call.line !== undefined;
  const act = ACTS[calling ? 0 : index]!;
  const shown = still ? "fixed" : beat;
  const running = !still && !paused && !calling && seen;

  useEffect(() => {
    if (!running) return;
    const timer = setTimeout(() => {
      if (beat === "fixed") setIndex((i) => (i + 1) % ACTS.length);
      setBeat(NEXT[beat]);
    }, LENGTH[beat]);
    return () => clearTimeout(timer);
  }, [beat, running]);

  const mouth = useMouth(
    !still && (calling ? call.line?.who === "them" : running && beat === "asks"),
    calling ? 20 : 1.6,
    call.line ?? index,
  );

  const { background, ink } = stageOf(act.person);
  return (
    <figure ref={frame} className="flex flex-col overflow-hidden rounded-sheet bg-surface">
      <figcaption className="sr-only">
        <p>For example, somebody says something, you answer, and afterwards you see what to fix:</p>
        <ul>
          {ACTS.map((each) => (
            <li key={each.name}>
              <span lang="de">
                {each.name}, {each.place}: {each.asks}
              </span>{" "}
              You say: <span lang="de">{each.wrong}</span> Better:{" "}
              <span lang="de">{each.right}</span> {each.why}
            </li>
          ))}
        </ul>
        {call.ready && (
          <>
            <p>The example call:</p>
            <ul lang="de">
              {EXAMPLE_CALL.map((line) => (
                <li key={line.at}>{line.de}</li>
              ))}
            </ul>
          </>
        )}
      </figcaption>
      <div className="relative grid flex-1 grid-cols-[7.5rem_1fr] md:grid-cols-1 md:grid-rows-[1fr_auto]">
        <motion.div
          aria-hidden
          initial={false}
          animate={{ backgroundColor: background }}
          style={{ color: ink }}
          transition={{ duration: 0.4 }}
          className="relative overflow-hidden md:min-h-90"
        >
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.div
              key={act.name}
              initial={{ y: 120, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 60, opacity: 0, transition: { duration: 0.15 } }}
              transition={{ ...springs.momentum, visualDuration: 0.5 }}
              className="absolute inset-0"
            >
              <Portrait
                person={act.person}
                bare
                mouth={mouth}
                attentive={calling ? call.line?.who === "you" : shown === "answers"}
                className="absolute -bottom-px left-1/2 h-46 -translate-x-1/2 md:right-6 md:left-auto md:h-[88%] md:translate-x-0"
              />
              <div lang="de" className="absolute top-6 left-7 max-md:hidden">
                <Text variant="title-3" as="p">
                  {act.name}
                </Text>
                <Text variant="subhead">{act.place}</Text>
              </div>
            </motion.div>
          </AnimatePresence>
        </motion.div>
        <div aria-hidden className="flex min-h-52 flex-col gap-1.5 p-4 md:min-h-52 md:gap-4 md:p-7">
          <Text variant="caption" className="md:hidden">
            You, to <span lang="de">{act.name}</span>
          </Text>
          {calling ? (
            <CallLine line={call.line!} />
          ) : (
            <Exchange key={index} act={act} shown={shown} still={still} />
          )}
        </div>
        {!calling && (
          <Button
            size="sm"
            icon
            variant="plain"
            aria-label={
              still ? "Another example" : paused ? "Play the example" : "Pause the example"
            }
            onClick={() => (still ? setIndex((i) => (i + 1) % ACTS.length) : setPaused(!paused))}
            style={{ color: ink }}
            className="absolute top-2 left-[5.25rem] hover:bg-current/15 md:top-5 md:right-5 md:left-auto"
          >
            {still ? (
              <ArrowRight />
            ) : paused ? (
              <Play className="fill-current" />
            ) : (
              <Pause className="fill-current" />
            )}
          </Button>
        )}
      </div>
      {call.ready && (
        <div className="flex flex-col items-start gap-1.5 border-t border-separator p-4 md:flex-row md:items-center md:gap-4 md:px-7">
          <Button
            size="sm"
            variant="tinted"
            tone="neutral"
            onClick={calling ? call.stop : call.play}
          >
            {calling ? <Square /> : <Volume2 />}
            {calling ? "Stop" : "Hear 20 seconds of a call"}
          </Button>
          <Text variant="caption" role={call.failed ? "status" : undefined}>
            {call.failed
              ? "The recording didn't play. Try again."
              : "Example call. Both voices are AI."}
          </Text>
        </div>
      )}
    </figure>
  );
}

function Exchange({ act, shown, still }: { act: Act; shown: Beat; still: boolean }) {
  return (
    <>
      {/* A phone has room for one voice at a time */}
      <Text tone="secondary" lang="de" className={cn(shown !== "asks" && "max-md:hidden")}>
        {act.asks}
      </Text>
      <AnimatePresence mode="wait" initial={false}>
        {shown !== "asks" && (
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={springs.default}
            className="flex flex-col gap-2"
          >
            {still && (
              <Text as="div" className="md:text-title-3">
                <Morph wrong={act.wrong} right={act.right} corrected={false} />
              </Text>
            )}
            <Text as="div" className="font-display text-title-2 font-medium md:text-title-1">
              <Morph wrong={act.wrong} right={act.right} corrected={shown === "fixed"} />
            </Text>
            <motion.div
              initial={false}
              animate={{ opacity: shown === "fixed" ? 1 : 0 }}
              transition={{ delay: shown === "fixed" ? 0.3 : 0 }}
            >
              <Text variant="subhead" tone="secondary">
                {act.why}
              </Text>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}

/** What's being said on the example call, for people who can't hear it. */
function CallLine({ line }: { line: (typeof EXAMPLE_CALL)[number] }) {
  return (
    <motion.div
      key={line.at}
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={springs.default}
      className="flex flex-col gap-1 md:gap-2"
    >
      <Text variant="caption">{line.who === "them" ? "She says" : "The learner says"}</Text>
      <Text as="p" lang="de" className="font-display text-title-2 font-medium md:text-title-1">
        {line.de}
      </Text>
    </motion.div>
  );
}

const GUESSES: { noun: string; gender: Gender; en: string; why: string }[] = [
  { noun: "Wohnung", gender: "f", en: "flat", why: "Nearly all nouns ending in -ung are die." },
  {
    noun: "Termin",
    gender: "m",
    en: "appointment",
    why: "No rule here. That's what the blue circle is for.",
  },
  {
    noun: "Mädchen",
    gender: "n",
    en: "girl",
    why: "-chen makes a word small, and small ones are always das. Even this one.",
  },
  { noun: "Freiheit", gender: "f", en: "freedom", why: "Every noun ending in -heit is die." },
  { noun: "Lehrling", gender: "m", en: "apprentice", why: "People ending in -ling are der." },
  { noun: "Zentrum", gender: "n", en: "centre", why: "Most nouns ending in -um are das." },
];
const SHAPES: { gender: Gender; article: string }[] = [
  { gender: "m", article: "der" },
  { gender: "f", article: "die" },
  { gender: "n", article: "das" },
];

/** Three shapes, one noun. You learn the system by using it. */
export function GenderGame() {
  const [at, setAt] = useState(0);
  const [given, setGiven] = useState<Gender>();
  const guess = GUESSES[at % GUESSES.length]!;
  useEffect(() => {
    if (!given) return;
    const timer = setTimeout(
      () => {
        setGiven(undefined);
        setAt((i) => i + 1);
      },
      given === guess.gender ? 2200 : 3200,
    );
    return () => clearTimeout(timer);
  }, [given, guess.gender]);
  return (
    <div className="flex flex-col gap-6">
      <div className="min-h-28" aria-live="polite">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={`${at}-${given ? "a" : "q"}`}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8, transition: { duration: 0.1 } }}
            transition={springs.default}
          >
            <Text variant="display" as="p">
              {given ? (
                <German
                  text={`${SHAPES.find((s) => s.gender === guess.gender)!.article} ${guess.noun}`}
                />
              ) : (
                <span lang="de">{guess.noun}</span>
              )}
            </Text>
            <Text tone="secondary">{given ? guess.why : guess.en}</Text>
          </motion.div>
        </AnimatePresence>
      </div>
      <div className="grid grid-cols-3 gap-3">
        {SHAPES.map(({ gender, article }) => (
          <button
            key={gender}
            type="button"
            disabled={Boolean(given)}
            onClick={() => setGiven(gender)}
            className={cn(
              "flex flex-col items-center gap-3 rounded-card bg-surface py-6 transition-[opacity,scale] duration-200 active:scale-95",
              given && gender !== guess.gender && "opacity-30",
              focusRing,
            )}
          >
            <GenderShape gender={gender} className="size-12 md:size-16" />
            <Text as="span" variant="headline" lang="de">
              {article}
            </Text>
          </button>
        ))}
      </div>
    </div>
  );
}

const WHY: { lang: string; text: string; rtl?: true }[] = [
  { lang: "en", text: "After weil, the verb goes to the end." },
  { lang: "hi", text: "weil के बाद क्रिया वाक्य के अंत में आती है।" },
  { lang: "tr", text: "weil'den sonra fiil cümlenin sonuna gider." },
  { lang: "ar", text: "بعد weil يأتي الفعل في آخر الجملة.", rtl: true },
  { lang: "uk", text: "Після weil дієслово стоїть у кінці речення." },
  { lang: "es", text: "Después de weil, el verbo va al final." },
  { lang: "pl", text: "Po weil czasownik stoi na końcu zdania." },
  { lang: "zh", text: "weil 之后，动词放在句末。" },
  { lang: "vi", text: "Sau weil, động từ đứng ở cuối câu." },
];

/** The same rule, in the language you think in. */
export function LanguageWheel() {
  const still = useReducedMotion();
  const [at, setAt] = useState(0);
  useEffect(() => {
    if (still) return;
    const timer = setInterval(() => setAt((i) => (i + 1) % WHY.length), 2200);
    return () => clearInterval(timer);
  }, [still]);
  const line = WHY[at]!;
  return (
    <div className="flex min-h-24 items-center">
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={line.lang}
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -14, transition: { duration: 0.12 } }}
          transition={springs.default}
        >
          <Text variant="title-2" as="p" lang={line.lang} dir={line.rtl ? "rtl" : "ltr"}>
            {line.text}
          </Text>
        </motion.div>
      </AnimatePresence>
    </div>
  );
}

const LANDLADY = doorOf("hausverwaltung-heizung-kalt").person;

function Said({ who, children }: { who: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5">
      <Text as="dt" variant="caption" className="text-current">
        {who}
      </Text>
      <Text as="dd" lang="de">
        {children}
      </Text>
    </div>
  );
}

function Step({
  title,
  className,
  children,
}: {
  title: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <li className={cn("flex flex-col gap-3", className)}>
      <Text variant="headline" as="h3">
        {title}
      </Text>
      {children}
    </li>
  );
}

/** One mistake in four pictures: made, put right, said from memory, and right on the next call. */
export function OneMistake() {
  const { background, ink } = stageOf(LANDLADY);
  const [before, verb, after] = MISTAKE.said;
  const [start, better, rest] = MISTAKE.answers;
  return (
    <ol className="grid gap-x-5 gap-y-7 md:grid-cols-2 lg:grid-cols-3 lg:grid-rows-[auto_1fr]">
      <Step title="You make it" className="lg:col-start-1 lg:row-start-1">
        <dl className="flex flex-1 flex-col gap-3 rounded-card bg-surface p-6">
          <Said who="Frau Neumann">{MISTAKE.asks}</Said>
          <Said who="You">
            {before}
            <span className="whitespace-nowrap text-die-ink underline decoration-wavy decoration-from-font underline-offset-4">
              {verb}
            </span>
            {after}
          </Said>
        </dl>
      </Step>
      <Step title="You see it, after the call" className="lg:col-start-1 lg:row-start-2">
        <div className="flex flex-1 flex-col gap-3 rounded-card bg-surface p-6">
          <Text variant="title-2" as="p" lang="de">
            … weil ich bis fünf <span className="font-semibold text-accent">arbeite</span>.
          </Text>
          <Text variant="subhead" tone="secondary">
            After weil, the verb goes to the end. It's on your cards now, and in your next drill.
          </Text>
        </div>
      </Step>
      <Step
        title="You say it without looking"
        className="lg:col-start-2 lg:row-span-2 lg:row-start-1"
      >
        <SentencePoster text={MISTAKE.right} className="flex-1 justify-between" />
      </Step>
      <Step
        title="She calls back, and it's right"
        className="lg:col-start-3 lg:row-span-2 lg:row-start-1"
      >
        <dl
          className="relative flex flex-1 flex-col gap-3 overflow-hidden rounded-card p-6 pb-32 lg:pb-52"
          style={{ backgroundColor: background, color: ink }}
        >
          <Said who="Frau Neumann">{MISTAKE.callsBack}</Said>
          <Said who="You">
            {start}
            <strong className="font-semibold">{better}</strong>
            {rest}
          </Said>
          <div aria-hidden className="absolute right-2 bottom-0 h-28 lg:h-48">
            <Portrait person={LANDLADY} bare className="h-full" />
          </div>
        </dl>
      </Step>
    </ol>
  );
}

/** What a letter looks like, and what's left of it. */
export function LetterDemo() {
  return (
    <div className="flex flex-col">
      <Text
        as="div"
        variant="caption"
        lang="de"
        className="mx-4 flex flex-col gap-2 rounded-t-card bg-fill p-6 pb-12 md:mx-8"
      >
        <span className="font-semibold">Stadtwerke Musterstadt</span>
        <span>
          Sehr geehrte Damen und Herren, zur Erstellung Ihrer Jahresverbrauchsabrechnung bitten wir
          Sie, uns Ihren Zählerstand bis spätestens 15. Januar mitzuteilen. Andernfalls sind wir
          berechtigt, Ihren Verbrauch zu schätzen.
        </span>
      </Text>
      <motion.div
        initial={{ y: 24, opacity: 0 }}
        whileInView={{ y: -24, opacity: 1 }}
        viewport={{ once: true, amount: 0.4 }}
        transition={{ ...springs.default, visualDuration: 0.6 }}
        className="flex flex-col gap-4 rounded-card bg-surface p-6 md:p-8"
      >
        <Text variant="title-3" as="p">
          Read the number on your electricity meter and send it to them. Otherwise they guess, and
          you might pay too much.
        </Text>
        <dl className="flex flex-wrap gap-x-10 gap-y-3">
          <div>
            <Text as="dt" variant="caption">
              By
            </Text>
            <Text as="dd" variant="headline">
              15 January
            </Text>
          </div>
          <div>
            <Text as="dt" variant="caption">
              Say it like this
            </Text>
            <Text as="dd" variant="headline" lang="de">
              Ich möchte meinen Zählerstand durchgeben.
            </Text>
          </div>
        </dl>
      </motion.div>
    </div>
  );
}
