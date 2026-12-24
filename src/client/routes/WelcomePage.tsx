/** Three questions, then straight in. */
import { useMutation, useQuery } from "@tanstack/react-query";
import { ArrowLeft, Briefcase, GraduationCap, Heart, House, Sparkles } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { type ReactNode, useState } from "react";
import { Link, Navigate, useNavigate } from "react-router";

import {
  Button,
  DatePicker,
  Field,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Text,
  cn,
  focusRing,
  pressable,
  springs,
} from "@/design-system";
import type { Goal, Level } from "@/shared/api.ts";
import { type ExamId, EXAMS } from "@/shared/content/exams.ts";
import { LANGUAGES, type LanguageCode } from "@/shared/languages.ts";

import { Brand } from "../components/Brand.tsx";
import { PageSkeleton } from "../components/bits.tsx";
import { guessLanguage, timezone } from "../features/guest.ts";
import { track } from "../lib/analytics.ts";
import { api, messageOf } from "../lib/api.ts";
import { authClient } from "../lib/auth.ts";
import { checkedLevel } from "../lib/check.ts";
import { profileQuery, queryClient } from "../lib/queries.ts";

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

export function WelcomePage() {
  const navigate = useNavigate();
  const { data: session, isPending } = authClient.useSession();
  const { data: profile } = useQuery({ ...profileQuery, enabled: Boolean(session) });
  const [step, setStep] = useState(0);
  const [level, setLevel] = useState<Level | null>(checkedLevel);
  const [goal, setGoal] = useState<Goal | null>(null);
  const [examId, setExamId] = useState<ExamId>("goethe-b1");
  const [examDate, setExamDate] = useState("");
  const [language, setLanguage] = useState<LanguageCode>(guessLanguage);

  const save = useMutation({
    mutationFn: () =>
      api.saveProfile({
        level: level ?? "A2",
        goal: goal ?? "life",
        language,
        timezone: timezone(),
        onboarded: true,
        pace: level === "B2" ? "real" : "patient",
        ...(goal === "exam" && { examId, examDate: examDate.slice(0, 10) || null }),
      }),
    onSuccess: (saved) => {
      track("onboarded", { level: saved.level, goal: saved.goal, language: saved.language });
      queryClient.setQueryData(profileQuery.queryKey, saved);
      void queryClient.invalidateQueries({ queryKey: ["today"] });
      void navigate("/app", { replace: true });
    },
  });

  if (isPending) return <PageSkeleton />;
  if (!session) return <Navigate to="/sign-in" replace />;
  if (profile?.onboarded && !save.isSuccess) return <Navigate to="/app" replace />;

  const steps = [
    <Question
      key="level"
      title="How is your German?"
      hint={
        <>
          Not sure?{" "}
          <Button variant="link" asChild>
            <Link to="/check">Take the two-minute check</Link>
          </Button>
        </>
      }
    >
      {(Object.keys(LEVEL_TEXT) as Level[]).map((id) => (
        <Choice
          key={id}
          chosen={level === id}
          onChoose={() => {
            setLevel(id);
            setStep(1);
          }}
          art={
            <Text as="span" variant="title-2" className="w-10">
              {id}
            </Text>
          }
          title={LEVEL_TEXT[id].name}
          text={LEVEL_TEXT[id].can}
        />
      ))}
    </Question>,
    <Question key="goal" title="What do you need it for?">
      {GOALS.map((option) => (
        <Choice
          key={option.id}
          chosen={goal === option.id}
          onChoose={() => {
            setGoal(option.id);
            if (option.id !== "exam") setStep(2);
          }}
          art={<span className="w-10 [&_svg]:size-6">{option.icon}</span>}
          title={option.title}
          text={option.text}
        />
      ))}
      {goal === "exam" && (
        <motion.div
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={springs.default}
          className="flex flex-col gap-4 rounded-card bg-surface p-5"
        >
          <Field label="Which one?" id="welcome-exam">
            <Select value={examId} onValueChange={(value) => setExamId(value as ExamId)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {EXAMS.map((exam) => (
                  <SelectItem key={exam.id} value={exam.id}>
                    {exam.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <DatePicker
            label="When?"
            hint="Leave it empty if you haven't booked yet."
            value={examDate}
            onChange={(date) => setExamDate(date ?? "")}
            minDate={new Date()}
          />
          <Button onClick={() => setStep(2)}>Continue</Button>
        </motion.div>
      )}
    </Question>,
    <Question
      key="language"
      title="Explain things in"
      hint="German sentences stay German. This is for the reasons behind them."
    >
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {(Object.keys(LANGUAGES) as LanguageCode[]).map((code) => (
          <button
            key={code}
            type="button"
            aria-pressed={language === code}
            lang={code}
            onClick={() => setLanguage(code)}
            className={cn(
              "rounded-control border px-3 py-2.5 text-start text-body",
              language === code
                ? "border-accent bg-accent-soft font-semibold"
                : "border-separator bg-surface hover:bg-fill",
              focusRing,
              pressable,
            )}
          >
            {LANGUAGES[code].own}
          </button>
        ))}
      </div>
      {save.error && (
        <Text tone="danger" variant="subhead">
          {messageOf(save.error)}
        </Text>
      )}
      <Button size="lg" loading={save.isPending} onClick={() => save.mutate()} className="mt-2">
        Let's talk
      </Button>
    </Question>,
  ];

  return (
    <div className="flex min-h-dvh flex-col bg-canvas">
      <header className="mx-auto flex w-full max-w-xl items-center justify-between px-4 py-4">
        <Brand />
        <Text variant="caption" numeric>
          {step + 1} of {steps.length}
        </Text>
      </header>
      <main className="mx-auto flex w-full max-w-xl flex-1 flex-col px-4 py-8 md:py-16">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={step}
            initial={{ opacity: 0, x: 24 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -24, transition: { duration: 0.12 } }}
            transition={springs.default}
          >
            {steps[step]}
          </motion.div>
        </AnimatePresence>
        {step > 0 && (
          <Button
            variant="plain"
            tone="neutral"
            className="mt-6 self-start"
            onClick={() => setStep(step - 1)}
          >
            <ArrowLeft />
            Back
          </Button>
        )}
      </main>
    </div>
  );
}

function Question({
  title,
  hint,
  children,
}: {
  title: string;
  hint?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3">
      <div className="mb-3 flex flex-col gap-1">
        <Text variant="title-1">{title}</Text>
        {hint && <Text tone="secondary">{hint}</Text>}
      </div>
      {children}
    </div>
  );
}

function Choice({
  chosen,
  onChoose,
  art,
  title,
  text,
}: {
  chosen: boolean;
  onChoose: () => void;
  art: ReactNode;
  title: string;
  text: string;
}) {
  return (
    <button
      type="button"
      aria-pressed={chosen}
      onClick={onChoose}
      className={cn(
        "flex items-center gap-4 rounded-card border p-4 text-left",
        chosen
          ? "border-accent bg-accent-soft"
          : "border-transparent bg-surface hover:border-separator",
        focusRing,
        pressable,
      )}
    >
      {art}
      <span className="flex flex-col">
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
