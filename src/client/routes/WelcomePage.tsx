/** A few questions, one at a time, and three conversations picked for the answers. Works without an account. */
import { useMutation, useQuery } from "@tanstack/react-query";
import { ArrowLeft, Briefcase, GraduationCap, Heart, House, Sparkles } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router";
import { toast } from "sonner";

import {
  Alert,
  AlertDescription,
  Button,
  DatePicker,
  Field,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Skeleton,
  Text,
  cn,
  focusRing,
  pressable,
  springs,
} from "@/design-system";
import type { Goal, Level, Today } from "@/shared/api.ts";
import { DOORSTEP } from "@/shared/content/doorstep.ts";
import { EXAM_BY_ID, type ExamId, EXAMS } from "@/shared/content/exams.ts";
import {
  type CheckAnswer,
  checkLength,
  checkResult,
  checkState,
} from "@/shared/content/level-check.ts";
import { COMING_UP, type Ease, type NeedId, playedFor } from "@/shared/content/needs.ts";

import { Portrait } from "../art/Portrait.tsx";
import { ScenePoster } from "../art/ScenePoster.tsx";
import { Brand } from "../components/Brand.tsx";
import { becomeGuest, guessLanguage, sessionNow, timezone } from "../features/guest.ts";
import { CheckQuestion } from "../features/level-check.tsx";
import { PlanReady } from "../features/plan-ready.tsx";
import { track } from "../lib/analytics.ts";
import {
  type Answers,
  answersWait,
  type Claim,
  checkStart,
  forgetAnswers,
  isStep,
  type Known,
  levelOf,
  loadAnswers,
  openStep,
  planInput,
  saveAnswers,
  STEPS,
  stepAfter,
  stepBefore,
  type WelcomeStep,
} from "../lib/answers.ts";
import { api, isLimit, messageOf } from "../lib/api.ts";
import { authClient } from "../lib/auth.ts";
import { loadCheck } from "../lib/check.ts";
import { today as deviceDay } from "../lib/dates.ts";
import { profileQuery, queryClient, talksQuery, todayQuery } from "../lib/queries.ts";

export const LEVEL_TEXT: Record<Level, { name: string; can: string }> = {
  A1: { name: "Just starting", can: "I can introduce myself and order a coffee." },
  A2: { name: "Getting by", can: "I manage the supermarket and simple appointments." },
  B1: { name: "Holding a conversation", can: "I can explain a problem and give my opinion." },
  B2: { name: "Fairly fluent", can: "I follow most things and want to sound better." },
};

export const GOALS: { id: Goal; title: string; text: string; icon: ReactNode }[] = [
  {
    id: "life",
    title: "Life here",
    text: "Offices, doctors, landlords, neighbours.",
    icon: <House />,
  },
  {
    id: "exam",
    title: "An exam",
    text: "Goethe A1 to B2, telc B1 or DTZ (A2–B1).",
    icon: <GraduationCap />,
  },
  { id: "work", title: "Work", text: "Interviews, meetings, colleagues.", icon: <Briefcase /> },
  {
    id: "love",
    title: "My partner",
    text: "At home, on dates, with the in-laws.",
    icon: <Heart />,
  },
  { id: "fun", title: "Because I like it", text: "No deadline, no pressure.", icon: <Sparkles /> },
];

/** What each topic looks like. */
const PICTURES: Record<NeedId, string> = {
  home: "key",
  health: "pill",
  office: "stamp",
  people: "glass",
  everyday: "basket",
  any: "sun",
  colleagues: "cup",
  calls: "phone",
  interview: "briefcase",
  partner: "pair",
  dates: "candle",
  family: "bread",
  exam: "book",
};

const EASE: { id: Ease; title: string; text: string }[] = [
  { id: "fine", title: "I answer in German", text: "Not perfect, but it works." },
  {
    id: "freeze",
    title: "I understand, but the words don't come",
    text: "You know more than you can say.",
  },
  { id: "english", title: "We end up in English", text: "They switch, or you do." },
];

/** Who's here, before the first question: some of them needn't be asked. */
export function WelcomePage() {
  const { data: session, isPending } = authClient.useSession();
  const signedIn = Boolean(session);
  const today = useQuery({ ...todayQuery, enabled: signedIn });
  // What they've talked about marks an answer
  const talks = useQuery({
    ...talksQuery,
    enabled: signedIn && today.data !== undefined && !today.data.learningPlan,
  });
  const loading =
    (isPending && !session) ||
    (signedIn && (today.isPending || (talks.isPending && talks.fetchStatus !== "idle")));
  // Once it has begun, becoming a guest on the way doesn't start it again
  const [begun, setBegun] = useState(false);
  if (!loading && !begun) setBegun(true);
  if (!begun) {
    return (
      <Frame value={0}>
        <div className="flex flex-col gap-3" aria-busy>
          <Skeleton className="mb-3 h-9 w-72 max-w-full" />
          {Array.from({ length: 5 }, (_, i) => (
            <Skeleton key={i} className="h-19 rounded-card" />
          ))}
        </div>
      </Frame>
    );
  }
  const last = talks.data?.talks.find((talk) => talk.status === "done" && talk.sceneId);
  return <Flow today={today.data} last={last?.sceneId ?? null} />;
}

/** What they've said elsewhere, as an answer that's already marked. */
function marksFrom(today: Today | undefined, last: string | null): Answers {
  if (!today) return {};
  const { learningPlan: plan, profile, day, guest } = today;
  const { goal, examId, examDate } = profile;
  const exam = {
    ...(examId && { examId }),
    ...(examDate && examDate >= day && { examDate }),
  };
  if (plan) return { goal, need: plan.need, ease: plan.ease, ...exam };
  // Everybody starts out with "life", so it says nothing about a guest
  const chosen = goal !== "life" ? goal : undefined;
  const examTask = last?.includes(":") ? (last.split(":")[0] as ExamId) : undefined;
  if (!chosen && examTask && EXAM_BY_ID.has(examTask)) {
    return { goal: "exam", examId: examTask, ...exam };
  }
  const played = last ? playedFor(last, chosen) : null;
  if (played && (!chosen || played.goal === chosen)) return { ...played, ...exam };
  return { ...((chosen ?? (profile.onboarded && !guest)) && { goal }), ...exam };
}

function Flow({ today, last }: { today: Today | undefined; last: string | null }) {
  const navigate = useNavigate();
  const { state } = useLocation() as { state: { level?: Level; inside?: boolean } | null };
  const [params] = useSearchParams();
  const session = authClient.useSession();
  const plan = today?.learningPlan ?? null;
  const [marks] = useState(() => marksFrom(today, last));
  const [answers, setAnswers] = useState<Answers>(() => ({
    ...(plan && marks),
    ...loadAnswers(),
  }));
  // As it was when they came. Straight from the level check, that's the newest
  const [levelKnown, setLevelKnown] = useState<Level | null>(
    () =>
      state?.level ??
      (today?.profile.levelKnown ? today.profile.level : (loadCheck()?.level ?? null)),
  );
  const knownFor = ({ examId }: Answers): Known => ({
    level: levelKnown,
    examLevel: (examId && EXAM_BY_ID.get(examId)?.level) || null,
  });
  const known = knownFor(answers);

  const make = useMutation({
    mutationFn: async (given: Answers) => {
      const check = loadCheck();
      const input = planInput(
        given,
        knownFor(given),
        check?.level === levelKnown ? check!.weak : [],
      );
      if (!input) throw new Error("Something is still missing");
      // Right after signing in, this page may still think nobody's here. Becoming a guest would sign them out
      const here = session.data ?? (await sessionNow({ data: null, error: null, isPending: true }));
      if (!here) await becomeGuest();
      const before =
        today ?? (here && (await queryClient.fetchQuery({ ...todayQuery, staleTime: 0 })));
      // Signed in to an account that has a plan already: that one stays
      if (today || !before?.learningPlan) {
        await api.makePlan({
          ...input,
          ...(!before?.profile.onboarded && { language: guessLanguage(), timezone: timezone() }),
        });
      }
      forgetAnswers();
      // The page may have asked for Today as soon as there was an account: that answer knows no plan
      await queryClient.cancelQueries(todayQuery);
      const now = await queryClient.fetchQuery({ ...todayQuery, staleTime: 0 });
      queryClient.setQueryData(profileQuery.queryKey, now.profile);
      void queryClient.invalidateQueries({ queryKey: ["progress"] });
    },
    onSuccess: () => {
      if (asked !== "plan") go("plan", step === "plan");
    },
    onError: (error, given) => {
      // Signing in leads back here, and then it's made from these
      if (isLimit(error)) saveAnswers(given, true);
    },
  });

  const open = openStep(answers, known);
  // As it was when they came: once the plan is made, the answers are gone
  const [waited] = useState(answersWait);
  const asked = params.get("step");
  const wanted = isStep(asked) ? asked : waited ? "plan" : "goal";
  const step =
    wanted === "plan" && plan
      ? "plan"
      : STEPS.indexOf(wanted) <= STEPS.indexOf(open)
        ? wanted
        : open;

  const go = (to: WelcomeStep, replace = false) =>
    void navigate(
      { search: `?step=${to}` },
      { replace, state: { ...state, inside: replace ? state?.inside : true } },
    );

  /** `quiet`: nothing was tapped that could show that the plan is on its way. */
  function answer(change: Answers, quiet = false) {
    const next = { ...answers, ...change };
    setAnswers(next);
    saveAnswers(next);
    const to = stepAfter(step, next, knownFor(next));
    if (to === "plan" && !quiet) make.mutate(next);
    else go(to, quiet);
  }

  const dismiss = useMutation({
    mutationFn: async () => {
      if (!session.data && !(await sessionNow({ data: null, error: null, isPending: true }))) {
        return "/";
      }
      const profile = await queryClient.fetchQuery(profileQuery);
      if (!profile.onboarded) {
        const { goal, examId, examDate, claim, check } = answers;
        const level = (claim ?? check) && levelOf(answers, known);
        const saved = await api.saveProfile({
          onboarded: true,
          language: guessLanguage(),
          timezone: timezone(),
          ...(goal && { goal }),
          ...(level && { level }),
          ...(goal === "exam" && examId && { examId, examDate: examDate ?? null }),
        });
        queryClient.setQueryData(profileQuery.queryKey, saved);
        void queryClient.invalidateQueries(todayQuery);
        forgetAnswers();
      }
      return "/app";
    },
    onSuccess: (to) => navigate(to, { replace: true }),
    onError: (error) => toast.error(messageOf(error)),
  });

  useEffect(() => {
    track("welcome step", { step });
    window.scrollTo(0, 0);
  }, [step]);

  const start = checkStart(answers, known);
  const from: Claim =
    answers.goal === "exam" ? (known.examLevel ?? "unsure") : (answers.claim ?? "unsure");
  const list = answers.asked?.from === from ? answers.asked.list : [];
  const checking = checkState(list, start);
  const inCheck = step === "check" && !checking.done ? checking.asked / checkLength(start) : 0;

  function answerCheck(given: CheckAnswer) {
    const all = [...list, given];
    if (!checkState(all, start).done) {
      const next = { ...answers, asked: { from, list: all } };
      setAnswers(next);
      saveAnswers(next);
      return;
    }
    const { level, weak, total } = checkResult(all, start);
    track("level checked", { level, questions: total, from: "welcome" });
    answer({ check: { from, level, weak }, asked: undefined }, true);
  }

  const before = stepBefore(step, answers, known);
  const back = before && {
    // The browser's own button does the same, so neither leads in circles
    onClick: () => (state?.inside ? void navigate(-1) : go(before, true)),
  };

  const goal = answers.goal ?? marks.goal;
  const need = answers.need ?? (marks.goal === answers.goal ? marks.need : undefined);
  const ease = answers.ease ?? marks.ease;
  const busy = make.isPending;
  const tapped = <T,>(key: keyof Answers, id: T) => busy && make.variables?.[key] === id;

  const problem = make.error && (
    <Problem error={make.error} retry={() => make.mutate(answers)} busy={busy} />
  );

  const steps: Record<WelcomeStep, () => ReactNode> = {
    goal: () => (
      <Question title="What do you need German for?">
        {GOALS.map((option) => (
          <Choice
            key={option.id}
            chosen={goal === option.id}
            onChoose={() => answer({ goal: option.id })}
            art={<span className="shrink-0 [&_svg]:size-6">{option.icon}</span>}
            title={option.title}
            text={option.text}
          />
        ))}
      </Question>
    ),
    need: () => (
      <Question
        title={COMING_UP[answers.goal!].title}
        hint={`${answers.goal === "exam" ? "" : "Pick what matters most right now. "}You can change it any time.`}
      >
        {answers.goal === "exam" ? (
          <WhichExam
            exam={answers.examId ?? marks.examId}
            date={answers.examDate ?? marks.examDate ?? null}
            busy={busy}
            onDone={(examId, examDate) => answer({ need: "exam", examId, examDate })}
          />
        ) : (
          COMING_UP[answers.goal!].options.map((option) => (
            <Choice
              key={option.id}
              chosen={need === option.id}
              busy={tapped("need", option.id)}
              disabled={busy}
              onChoose={() => answer({ need: option.id })}
              art={
                <ScenePoster
                  motif={PICTURES[option.id]}
                  seed={option.id}
                  className="h-12 w-14 shrink-0 rounded-xs"
                />
              }
              title={option.title}
              text={option.text}
            />
          ))
        )}
        {problem}
      </Question>
    ),
    level: () => (
      <Question
        title="How is your German?"
        hint="Your best guess is enough. A few questions follow."
      >
        {(Object.keys(LEVEL_TEXT) as Level[]).map((id) => (
          <Choice
            key={id}
            chosen={answers.claim === id}
            onChoose={() => answer({ claim: id })}
            art={
              <Text as="span" variant="title-2" className="w-8 shrink-0">
                {id}
              </Text>
            }
            title={LEVEL_TEXT[id].name}
            text={LEVEL_TEXT[id].can}
          />
        ))}
        <Choice
          chosen={answers.claim === "unsure"}
          onChoose={() => answer({ claim: "unsure" })}
          art={
            <Text as="span" variant="title-2" className="w-8 shrink-0" aria-hidden>
              ?
            </Text>
          }
          title="I'm not sure"
          text="The questions will find out."
        />
      </Question>
    ),
    check: () => (
      <CheckQuestion answers={list} start={start} onAnswer={answerCheck}>
        <div className="flex flex-col gap-1">
          <Heading variant="headline" tone="secondary">
            What fits?
          </Heading>
          {list.length === 0 && (
            <Text variant="subhead" tone="secondary">
              {from === "unsure" ? "Twelve questions at most." : "About six questions."} No tricks,
              and nobody sees the result but you.
            </Text>
          )}
        </div>
      </CheckQuestion>
    ),
    speaking: () => (
      <Question
        title="Somebody speaks German to you. What happens?"
        picture={
          <Portrait person={DOORSTEP[1]!.person} className="size-20 rounded-card md:size-24" />
        }
      >
        {EASE.map((option) => (
          <Choice
            key={option.id}
            chosen={ease === option.id}
            busy={tapped("ease", option.id)}
            disabled={busy}
            onChoose={() => answer({ ease: option.id })}
            title={option.title}
            text={option.text}
          />
        ))}
        {problem}
      </Question>
    ),
    plan: () =>
      today && plan ? (
        <PlanReady
          today={today}
          plan={plan}
          claim={
            answers.goal === "exam" || answers.claim === "unsure" ? null : (answers.claim ?? null)
          }
          checked={answers.check?.level ?? null}
          back={back ?? undefined}
          onLevel={(level) => {
            // Going back and forth keeps what they've picked here
            const weak = answers.check?.weak ?? [];
            const on = answers.goal === "exam" ? known.examLevel! : level;
            setAnswers({ ...answers, claim: level, check: { from: on, level, weak } });
            if (levelKnown) setLevelKnown(level);
          }}
        />
      ) : (
        <Making make={() => make.mutate(answers)} idle={make.isIdle}>
          {problem}
        </Making>
      ),
  };

  return (
    <Frame
      value={(STEPS.indexOf(step) + inCheck) / (STEPS.length - 1)}
      aside={
        // On the plan, "Look around first" is the same
        step !== "plan" && (
          <Button
            variant="plain"
            tone="neutral"
            loading={dismiss.isPending}
            onClick={() => {
              track("welcome left", { step });
              dismiss.mutate();
            }}
          >
            Not now
          </Button>
        )
      }
    >
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={step}
          initial={{ opacity: 0, x: 24 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -24, transition: { duration: 0.1 } }}
          transition={springs.default}
          className="flex flex-1 flex-col"
        >
          {steps[step]()}
          {step === "check" ? (
            <Button
              variant="plain"
              tone="neutral"
              className="mt-6 self-start"
              onClick={() => answer({ check: { from, level: null, weak: [] } }, true)}
            >
              Skip the questions
            </Button>
          ) : (
            back &&
            step !== "plan" && (
              <Button
                variant="plain"
                tone="neutral"
                className="mt-6 self-start"
                disabled={busy}
                {...back}
              >
                <ArrowLeft />
                Back
              </Button>
            )
          )}
        </motion.div>
      </AnimatePresence>
    </Frame>
  );
}

function Frame({
  value,
  aside,
  children,
}: {
  /** How far they've come, from 0 to 1. */
  value: number;
  aside?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="flex min-h-dvh flex-col overflow-x-clip bg-canvas">
      <header className="mx-auto flex w-full max-w-xl flex-col gap-3 px-4 pb-2 pt-4">
        <div className="flex min-h-10 items-center justify-between gap-4">
          <Brand />
          {aside}
        </div>
        <div
          role="progressbar"
          aria-label="Progress"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(value * 100)}
          className="h-1 bg-fill-strong"
        >
          <motion.div
            className="h-full bg-ink"
            initial={false}
            animate={{ width: `${value * 100}%` }}
            transition={springs.default}
          />
        </div>
      </header>
      <main className="mx-auto flex w-full max-w-xl flex-1 flex-col px-4 pb-6 pt-6 md:pt-12">
        {children}
      </main>
    </div>
  );
}

/** Takes the focus, so that a screen reader reads every new question. */
function Heading({
  variant = "title-1",
  tone,
  children,
}: {
  variant?: "title-1" | "headline";
  tone?: "secondary";
  children: ReactNode;
}) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => ref.current?.focus({ preventScroll: true }), []);
  return (
    <Text
      ref={ref}
      as="h1"
      variant={variant}
      tone={tone}
      tabIndex={-1}
      className="text-balance outline-none"
    >
      {children}
    </Text>
  );
}

function Question({
  title,
  hint,
  picture,
  children,
}: {
  title: string;
  hint?: string;
  picture?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-2.5">
      {picture}
      <div className="mb-3 flex flex-col gap-1">
        <Heading>{title}</Heading>
        {hint && <Text tone="secondary">{hint}</Text>}
      </div>
      {children}
    </div>
  );
}

function Choice({
  chosen,
  busy = false,
  disabled = false,
  onChoose,
  art,
  title,
  text,
}: {
  chosen: boolean;
  busy?: boolean;
  disabled?: boolean;
  onChoose: () => void;
  art?: ReactNode;
  title: string;
  text: string;
}) {
  return (
    <button
      type="button"
      aria-pressed={chosen || busy}
      aria-busy={busy}
      disabled={disabled}
      onClick={onChoose}
      className={cn(
        "flex items-center gap-4 rounded-card border p-4 text-left",
        chosen || busy
          ? "border-accent bg-accent-soft"
          : "border-transparent bg-surface enabled:hover:border-separator",
        busy && "animate-pulse",
        focusRing,
        pressable,
      )}
    >
      {art}
      <span className="flex min-w-0 flex-col">
        <Text as="span" variant="headline">
          {title}
        </Text>
        <Text as="span" variant="subhead" tone="secondary">
          {text}
        </Text>
      </span>
    </button>
  );
}

function WhichExam({
  exam = "goethe-b1",
  date,
  busy,
  onDone,
}: {
  exam?: ExamId;
  date: string | null;
  busy: boolean;
  onDone: (exam: ExamId, date: string | null) => void;
}) {
  const [examId, setExamId] = useState(exam);
  const [examDate, setExamDate] = useState(date && date >= deviceDay() ? date : null);
  return (
    <form
      className="flex flex-col gap-5 rounded-card bg-surface p-5"
      onSubmit={(event) => {
        event.preventDefault();
        onDone(examId, examDate);
      }}
    >
      <Field label="Which one?" id="welcome-exam">
        <Select value={examId} onValueChange={(value) => setExamId(value as ExamId)}>
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {EXAMS.map(({ id, name }) => (
              <SelectItem key={id} value={id}>
                {name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>
      <DatePicker
        label="When?"
        hint="Leave it empty if you haven't booked yet."
        value={examDate ? `${examDate}T00:00:00.000Z` : ""}
        onChange={(day) => setExamDate(day?.slice(0, 10) ?? null)}
        minDate={new Date()}
      />
      <Button type="submit" size="lg" loading={busy}>
        Continue
      </Button>
    </form>
  );
}

function Problem({ error, retry, busy }: { error: Error; retry: () => void; busy: boolean }) {
  const limit = isLimit(error);
  const ref = useRef<HTMLDivElement>(null);
  // Below the answers, a small phone wouldn't show it
  useEffect(() => {
    // Newer browsers return a promise here, which React would take for a cleanup
    ref.current?.scrollIntoView({ block: "nearest" });
  }, []);
  return (
    <Alert ref={ref} tone={limit ? "accent" : "danger"} className="mt-2 scroll-mb-4">
      <AlertDescription className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <span className="flex-1 basis-56">{messageOf(error)}</span>
        {limit ? (
          <Button size="sm" asChild>
            <Link to="/sign-in">Sign in for free</Link>
          </Button>
        ) : (
          <Button size="sm" variant="tinted" tone="neutral" loading={busy} onClick={retry}>
            Try again
          </Button>
        )}
      </AlertDescription>
    </Alert>
  );
}

/** Everything is said already: after the last question of the check, a reload, or signing in. */
function Making({
  make,
  idle,
  children,
}: {
  make: () => void;
  idle: boolean;
  children: ReactNode;
}) {
  const begun = useRef(false);
  useEffect(() => {
    if (begun.current || !idle) return;
    begun.current = true;
    make();
  });
  return (
    <div className="flex flex-col gap-6">
      <Heading>Three conversations, picked for you</Heading>
      {children || (
        <div className="flex flex-col gap-3" role="status" aria-label="One moment">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-24 rounded-card" />
          ))}
        </div>
      )}
    </div>
  );
}
