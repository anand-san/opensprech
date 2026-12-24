import { useMutation, useQuery } from "@tanstack/react-query";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, Navigate, useNavigate, useParams, useSearchParams } from "react-router";

import { Alert, AlertDescription, Button, Card, Field, Text, Textarea, cn } from "@/design-system";
import { type Exam, type ExamPart, type ExamPrompt, findPart } from "@/shared/content/exams.ts";

import { ScenePoster } from "../art/ScenePoster.tsx";
import { LevelBadge, LoadError, PageSkeleton, SectionTitle } from "../components/bits.tsx";
import { CorrectionCard } from "../components/CorrectionCard.tsx";
import { StartError, useStartTalk } from "../features/scenes.tsx";
import { api } from "../lib/api.ts";
import { attemptQuery, practised, queryClient } from "../lib/queries.ts";
import { ExamResult } from "../features/ExamResult.tsx";

function Back({ to, children }: { to: string; children: string }) {
  return (
    <Button variant="plain" tone="neutral" size="sm" asChild className="-ml-3 self-start">
      <Link to={to}>
        <ArrowLeft />
        {children}
      </Link>
    </Button>
  );
}

/** Pick a task, then do it the way the exam asks for it. */
export function ExamPartPage() {
  const { examId = "", partId = "" } = useParams();
  const [params, setParams] = useSearchParams();
  const start = useStartTalk();
  const found = findPart(examId, partId);
  if (!found) return <Navigate to="/app/exam" replace />;
  const { exam, part } = found;
  const prompt = part.prompts.find((p) => p.id === params.get("task"));
  if (prompt && part.skill === "writing") {
    return <Writing key={prompt.id} exam={exam} part={part} prompt={prompt} />;
  }
  return (
    <>
      <Back to="/app/exam">{exam.name}</Back>
      <header className="flex max-w-prose flex-col gap-2">
        <Text variant="title-1" lang="de">
          {part.title}
        </Text>
        <Text tone="secondary">
          {part.en} {part.minutes} minutes in the real exam
          {part.words ? `, about ${part.words} words` : ""}.
        </Text>
      </header>
      <StartError error={start.error} />
      <ul className="grid gap-4 md:grid-cols-2">
        {part.prompts.map((p) => (
          <Card key={p.id} asChild className="gap-3 p-6">
            <li>
              {p.motif && (
                <ScenePoster motif={p.motif} seed={p.id} className="w-32 rounded-control" />
              )}
              <Text variant="title-3" lang="de">
                {p.title}
              </Text>
              <Text lang="de">{p.task}</Text>
              <Button
                variant="tinted"
                className="mt-auto self-start"
                loading={
                  start.isPending &&
                  start.variables?.kind === "exam" &&
                  start.variables.promptId === p.id
                }
                onClick={() => {
                  if (part.skill === "writing") setParams({ task: p.id });
                  else
                    start.mutate({
                      kind: "exam",
                      examId: exam.id,
                      partId: part.id,
                      promptId: p.id,
                    });
                }}
              >
                {part.skill === "writing" ? "Write this" : "Take this task"}
                <ArrowRight />
              </Button>
            </li>
          </Card>
        ))}
      </ul>
    </>
  );
}

const countWords = (text: string) => text.trim().split(/\s+/).filter(Boolean).length;

function Writing({ exam, part, prompt }: { exam: Exam; part: ExamPart; prompt: ExamPrompt }) {
  const navigate = useNavigate();
  const key = `writing:${prompt.id}`;
  const [text, setText] = useState(() => localStorage.getItem(key) ?? "");
  const [startedAt] = useState(() => Date.now());
  const [minutes, setMinutes] = useState(0);
  useEffect(() => localStorage.setItem(key, text), [key, text]);
  useEffect(() => {
    const timer = setInterval(
      () => setMinutes(Math.floor((Date.now() - startedAt) / 60_000)),
      5000,
    );
    return () => clearInterval(timer);
  }, [startedAt]);
  const submit = useMutation({
    mutationFn: () =>
      api.submitWriting({ examId: exam.id, partId: part.id, promptId: prompt.id, text }),
    onSuccess: (attempt) => {
      localStorage.removeItem(key);
      queryClient.setQueryData(attemptQuery(attempt.id).queryKey, attempt);
      practised("exams");
      void navigate(`/app/exam/try/${attempt.id}`, { replace: true });
    },
  });
  const words = countWords(text);
  const wanted = part.words ?? 80;
  const left = part.minutes - minutes;
  return (
    <>
      <Back to={`/app/exam/${exam.id}/${part.id}`}>{part.title}</Back>
      <div className="grid gap-6 lg:grid-cols-[2fr_3fr] lg:items-start">
        <Card className="gap-4 p-6 lg:sticky lg:top-24">
          <div className="flex items-center gap-2">
            {exam.id === "dtz" ? (
              <Text variant="subhead">A2–B1</Text>
            ) : (
              <LevelBadge level={exam.level} />
            )}
            <Text as="span" variant="subhead" tone="secondary" numeric>
              {left > 0 ? `${left} min left` : "Time's up. Finish your sentence."}
            </Text>
          </div>
          <Text variant="title-2" lang="de">
            {prompt.title}
          </Text>
          <Text lang="de">{prompt.task}</Text>
          <ul className="flex flex-col gap-1.5" lang="de">
            {prompt.points.map((point) => (
              <li key={point} className="flex gap-2.5">
                <span aria-hidden className="mt-[0.45em] size-2 shrink-0 bg-die" />
                <Text as="span">{point}</Text>
              </li>
            ))}
          </ul>
        </Card>
        <form
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            submit.mutate();
          }}
        >
          <Field
            label="Your text"
            id="exam-text"
            hint="No spell checker, as in the exam. It's saved on this device while you write."
          >
            <Textarea
              rows={16}
              lang="de"
              spellCheck={false}
              autoCorrect="off"
              maxLength={5000}
              value={text}
              disabled={submit.isPending}
              onChange={(event) => setText(event.target.value)}
            />
          </Field>
          <StartError error={submit.error} />
          {submit.isPending && (
            <Alert tone="accent">
              <AlertDescription>
                Reading your text twice. That can take half a minute.
              </AlertDescription>
            </Alert>
          )}
          <div className="flex items-center justify-between gap-4">
            <Text
              as="p"
              variant="subhead"
              numeric
              className={cn(words >= wanted * 0.9 ? "text-success" : "text-ink-secondary")}
            >
              {words} of about {wanted} words
            </Text>
            <Button
              type="submit"
              size="lg"
              loading={submit.isPending}
              disabled={words < 5 || text.trim().length < 20}
            >
              Hand it in
            </Button>
          </div>
        </form>
      </div>
    </>
  );
}

/** A scored text. */
export function AttemptPage() {
  const { id = "" } = useParams();
  const { data: attempt, error, refetch } = useQuery(attemptQuery(id));
  if (error) return <LoadError error={error} retry={() => void refetch()} />;
  if (!attempt) return <PageSkeleton />;
  const found = findPart(attempt.examId, attempt.partId);
  const prompt = found?.part.prompts.find((p) => p.id === attempt.promptId);
  const { corrections = [], model } = attempt.feedback;
  return (
    <>
      <Back to="/app/exam">{found?.exam.name ?? "Exam"}</Back>
      <Text variant="title-1" lang="de">
        {prompt?.title ?? found?.part.title}
      </Text>
      <ExamResult feedback={attempt.feedback} />
      {corrections.length > 0 && (
        <section className="flex flex-col gap-4">
          <SectionTitle>Fix these</SectionTitle>
          <ul className="flex flex-col gap-4">
            {corrections.map((c) => (
              <CorrectionCard key={c.wrong} correction={c} speech={false} />
            ))}
          </ul>
        </section>
      )}
      <div className="grid gap-4 md:grid-cols-2">
        {attempt.text && (
          <Card className="p-6">
            <Text variant="title-3">What you wrote</Text>
            <Text lang="de" className="whitespace-pre-wrap">
              {attempt.text}
            </Text>
          </Card>
        )}
        {model && (
          <Card className="p-6">
            <Text variant="title-3">A good answer</Text>
            <Text lang="de" className="whitespace-pre-wrap">
              {model}
            </Text>
          </Card>
        )}
      </div>
      <Button size="lg" asChild className="self-start">
        <Link to={`/app/exam/${attempt.examId}/${attempt.partId}`}>
          Next task
          <ArrowRight />
        </Link>
      </Button>
    </>
  );
}
