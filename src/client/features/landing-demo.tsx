/** The product, played out on the front page: somebody asks, you answer, the sentence fixes itself. */
import { AnimatePresence, motion, useMotionValue, useReducedMotion } from "motion/react";
import { type ReactNode, useEffect, useState } from "react";

import { Text, cn, focusRing, springs } from "@/design-system";
import type { Person } from "@/shared/api.ts";
import { DOORSTEP } from "@/shared/content/doorstep.ts";
import type { Gender } from "@/shared/german/decline.ts";

import { German, GenderShape } from "../art/gender.tsx";
import { Morph } from "../art/Morph.tsx";
import { Portrait, stageOf } from "../art/Portrait.tsx";

interface Act {
  person: Pick<Person, "name" | "role" | "seed" | "gender" | "age" | "mood">;
  asks: string;
  wrong: string;
  right: string;
  why: string;
}

const ACTS: Act[] = [
  {
    person: {
      name: "Herr Brandt",
      role: "Hausverwaltung",
      seed: 5,
      gender: "male",
      age: 58,
      mood: "ernst",
    },
    asks: "Hausverwaltung Brandt, was kann ich für Sie tun?",
    wrong: "Ich rufe an, weil meine Heizung ist kaputt.",
    right: "Ich rufe an, weil meine Heizung kaputt ist.",
    why: "After weil, the verb goes to the end.",
  },
  {
    person: {
      name: "Herr Demir",
      role: "Bäckerei",
      seed: 7932,
      gender: "male",
      age: 41,
      mood: "gut gelaunt",
    },
    asks: "Guten Morgen! Was darf's sein?",
    wrong: "Ich nehme der Kuchen da vorne.",
    right: "Ich nehme den Kuchen da vorne.",
    why: "What you take is in the accusative: der becomes den.",
  },
  {
    person: {
      name: "Frau Nowak",
      role: "Bürgeramt",
      seed: 110,
      gender: "female",
      age: 63,
      mood: "ungeduldig",
    },
    asks: "Haben Sie das Formular dabei?",
    wrong: "Nein, ich habe vergessen es zu Hause.",
    right: "Nein, ich habe es zu Hause vergessen.",
    why: "With haben, the second verb waits until the very end.",
  },
];

type Beat = "asks" | "answers" | "fixed";
const LENGTH: Record<Beat, number> = { asks: 2400, answers: 2200, fixed: 3800 };
const NEXT: Record<Beat, Beat> = { asks: "answers", answers: "fixed", fixed: "asks" };

export function LiveDemo() {
  const still = useReducedMotion();
  const [index, setIndex] = useState(0);
  const [beat, setBeat] = useState<Beat>("asks");
  const mouth = useMotionValue(0);
  const act = ACTS[index]!;

  useEffect(() => {
    if (still) return;
    const timer = setTimeout(() => {
      if (beat === "fixed") setIndex((i) => (i + 1) % ACTS.length);
      setBeat(NEXT[beat]);
    }, LENGTH[beat]);
    return () => clearTimeout(timer);
  }, [beat, still]);

  useEffect(() => {
    if (beat !== "asks" || still) return;
    let step = 0;
    const timer = setInterval(() => {
      step++;
      mouth.set(step > 17 ? 0 : 0.2 + Math.abs(Math.sin(step * 1.9)) * 0.8);
    }, 95);
    return () => {
      clearInterval(timer);
      mouth.set(0);
    };
  }, [beat, index, mouth, still]);

  const shown = still ? "fixed" : beat;
  const { background, ink } = stageOf(act.person);
  return (
    <div
      role="img"
      aria-label={`${act.asks} You say: ${act.wrong} It becomes: ${act.right} ${act.why}`}
      className="flex flex-col overflow-hidden rounded-sheet bg-surface"
    >
      <motion.div
        animate={{ backgroundColor: background }}
        style={{ color: ink }}
        transition={{ duration: 0.4 }}
        className="relative h-72 overflow-hidden md:h-80"
      >
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.div
            key={index}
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
              attentive={shown === "answers"}
              className="absolute bottom-0 right-2 h-[92%] md:right-6"
            />
            <div lang="de" aria-hidden className="absolute left-5 top-5 md:left-7 md:top-6">
              <Text variant="title-3" as="p">
                {act.person.name}
              </Text>
              <Text variant="subhead">{act.person.role}</Text>
            </div>
          </motion.div>
        </AnimatePresence>
      </motion.div>
      <div aria-hidden className="flex min-h-52 flex-col gap-4 p-5 md:p-7">
        <Text tone="secondary" lang="de">
          {act.asks}
        </Text>
        <AnimatePresence mode="wait">
          {shown !== "asks" && (
            <motion.div
              key={index}
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, transition: { duration: 0.12 } }}
              transition={springs.default}
              className="flex flex-col gap-2"
            >
              <Text variant="title-1" as="div" className="font-medium">
                <Morph wrong={act.wrong} right={act.right} corrected={shown === "fixed"} />
              </Text>
              <motion.div
                animate={{ opacity: shown === "fixed" ? 1 : 0 }}
                transition={{ delay: 0.3 }}
              >
                <Text variant="subhead" tone="secondary">
                  {act.why}
                </Text>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}

const GUESSES: { noun: string; gender: Gender; en: string; why: string }[] = [
  { noun: "Wohnung", gender: "f", en: "flat", why: "Nouns ending in -ung are die." },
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
  { noun: "Lehrling", gender: "m", en: "apprentice", why: "Every noun ending in -ling is der." },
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

const LANDLADY = DOORSTEP[2]!.person;

function Said({ who, children }: { who: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5">
      <Text as="dt" variant="caption">
        {who}
      </Text>
      <Text as="dd" lang="de">
        {children}
      </Text>
    </div>
  );
}

/** One story in three pictures: the call, what it showed, and the call after it. */
export function SecondCall() {
  const { background, ink } = stageOf(LANDLADY);
  return (
    <ol className="grid gap-5 md:grid-cols-3">
      <li className="flex flex-col gap-4 rounded-card bg-surface p-6">
        <Text variant="subhead" tone="secondary" className="font-medium">
          Tuesday
        </Text>
        <dl className="flex flex-col gap-3">
          <Said who="Frau Neumann">
            Der Techniker kann am Donnerstag zwischen sieben und zwölf.
          </Said>
          <Said who="You">Das geht nicht, weil ich arbeite bis fünf.</Said>
          <Said who="Frau Neumann">Dann schaue ich, was ich machen kann.</Said>
        </dl>
      </li>
      <li className="flex flex-col gap-4 rounded-card bg-surface p-6">
        <Text variant="subhead" tone="secondary" className="font-medium">
          Right after
        </Text>
        <Text variant="title-2" as="p" lang="de">
          Das geht nicht, weil ich bis fünf <span className="text-success">arbeite</span>.
        </Text>
        <Text variant="subhead" tone="secondary">
          After weil, the verb goes to the end. It's on your cards now, and in your next drill.
        </Text>
      </li>
      <li
        className="relative flex min-h-80 flex-col gap-4 overflow-hidden rounded-card p-6"
        style={{ backgroundColor: background, color: ink }}
      >
        <Text variant="subhead" className="font-medium">
          Thursday
        </Text>
        <Text variant="title-3" as="p" lang="de" className="relative z-10">
          „Neumann, Hausverwaltung. Sie arbeiten ja bis fünf, das weiß ich noch. Aber mit dem Termin
          gibt es ein Problem.“
        </Text>
        <Portrait person={LANDLADY} bare className="absolute right-2 bottom-0 h-3/5" />
      </li>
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
