import { useMutation, useQuery } from "@tanstack/react-query";
import { Check, Clock, MessageCircle, PenLine } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router";
import { toast } from "sonner";

import {
  Badge,
  type BadgeTone,
  Button,
  Card,
  DatePicker,
  List,
  ListItem,
  ListSection,
  PageHeader,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Text,
} from "@/design-system";
import type { ExamsResponse, ProfileInput, Today } from "@/shared/api.ts";
import {
  type Exam,
  EXAM_BY_ID,
  type ExamId,
  EXAMS,
  type Readiness,
  readiness,
  type SkillReadiness,
  skillTarget,
} from "@/shared/content/exams.ts";

import { AllowanceNote, LoadError, PageSkeleton, SectionTitle } from "../components/bits.tsx";
import { RangeBar } from "../features/exam.tsx";
import { api, messageOf } from "../lib/api.ts";
import { daysBetween, longDay, shortDay } from "../lib/dates.ts";
import { examsQuery, practised, profileQuery, queryClient, todayQuery } from "../lib/queries.ts";

const DEFAULT: Record<string, ExamId> = {
  A1: "goethe-a1",
  A2: "goethe-a2",
  B1: "goethe-b1",
  B2: "goethe-b2",
};

export function ExamPage() {
  const { data: today, error: todayError, refetch: reloadToday } = useQuery(todayQuery);
  const { data, error, refetch } = useQuery(examsQuery);
  const save = useMutation({
    mutationFn: (input: ProfileInput) => api.saveProfile(input),
    onSuccess: (profile) => {
      queryClient.setQueryData(profileQuery.queryKey, profile);
      practised();
    },
    onError: (error) => toast.error(messageOf(error)),
  });
  if (todayError && !today)
    return <LoadError error={todayError} retry={() => void reloadToday()} />;
  if (error && !data) return <LoadError error={error} retry={() => void refetch()} />;
  if (!today || !data) return <PageSkeleton />;
  const examId = today.profile.examId ?? DEFAULT[today.profile.level]!;
  const exam = EXAM_BY_ID.get(examId)!;
  return (
    <>
      <PageHeader
        title="Exam"
        description={`${exam.rule} Here you practise the speaking and the writing.`}
        actions={
          <Select
            value={examId}
            onValueChange={(value) => save.mutate({ examId: value as ExamId })}
          >
            <SelectTrigger aria-label="Your exam" className="w-56">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {EXAMS.map((e) => (
                <SelectItem key={e.id} value={e.id}>
                  {e.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        }
      />
      <When today={today} onChange={(examDate) => save.mutate({ examId, examDate })} />
      <Ready exam={exam} data={data} />
      <Parts exam={exam} data={data} />
      <AllowanceNote allowance={today.allowance.exam} one="exam task" many="exam tasks" />
      <Outcome key={exam.id} exam={exam} data={data} today={today} />
      <Attempts exam={exam} data={data} />
      <Text variant="caption" className="max-w-prose">
        {exam.about} OpenSprech's tasks are our own, in the format of the exam. OpenSprech has no
        connection to the Goethe-Institut, telc, BAMF or the DTZ. All scores are estimates.
      </Text>
    </>
  );
}

const VERDICTS: Record<Readiness, { tone: BadgeTone; text: string }> = {
  estimate: { tone: "neutral", text: "Estimate" },
  unknown: { tone: "neutral", text: "Not known yet" },
  "not-yet": { tone: "danger", text: "Not yet" },
  close: { tone: "warning", text: "Close" },
  ready: { tone: "success", text: "Ready" },
};

function Ready({ exam, data }: { exam: Exam; data: ExamsResponse | undefined }) {
  const skills =
    data?.readiness[exam.id] ??
    (["speaking", "writing"] as const).map((skill) => readiness(exam, skill, new Map()));
  return (
    <section aria-label="Am I ready?" className="grid gap-4 md:grid-cols-2">
      {skills
        .filter((s) => s.parts > 0)
        .map((skill) => (
          <Skill key={skill.skill} skill={skill} target={skillTarget(exam, skill.skill)} />
        ))}
    </section>
  );
}

function Skill({ skill, target }: { skill: SkillReadiness; target: number | undefined }) {
  const { score, tried, parts, verdict } = skill;
  return (
    <Card className="gap-5 p-6">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2 text-ink-secondary [&_svg]:size-5">
          {skill.skill === "speaking" ? <MessageCircle aria-hidden /> : <PenLine aria-hidden />}
          <Text variant="title-3" className="text-ink">
            {skill.skill === "speaking" ? "Speaking" : "Writing"}
          </Text>
        </div>
        <Badge tone={VERDICTS[verdict].tone}>{VERDICTS[verdict].text}</Badge>
      </div>
      {score === null ? (
        <>
          <div
            aria-hidden
            className="grid gap-1"
            style={{ gridTemplateColumns: `repeat(${parts}, 1fr)` }}
          >
            {Array.from({ length: parts }, (_, i) => (
              <span key={i} className={i < tried ? "h-4 bg-der" : "h-4 bg-fill-strong"} />
            ))}
          </div>
          <Text tone="secondary">
            {tried === 0
              ? `Do ${parts === 1 ? "its one part" : parts === 2 ? "both parts" : `all ${parts} parts`} once to see where you stand.`
              : `${tried} of ${parts} parts done. ${parts - tried} to go before an estimate means anything.`}
          </Text>
        </>
      ) : (
        <>
          <Text as="p" variant="display" numeric>
            {score.low}–{score.high}%
          </Text>
          {target !== undefined && <RangeBar low={score.low} high={score.high} pass={target} />}
          <Text variant="subhead" tone="secondary">
            From your latest try at each part.{" "}
            {target !== undefined && `The minimum for this skill is ${target}%.`}
          </Text>
        </>
      )}
      {skill.skill === "speaking" && (
        <Text variant="caption">
          Pronunciation counts in the real exam. This estimate doesn't include it.
        </Text>
      )}
    </Card>
  );
}

function Parts({ exam, data }: { exam: Exam; data: ExamsResponse | undefined }) {
  const latest = new Map<string, string>();
  for (const attempt of data?.attempts ?? []) {
    if (attempt.examId === exam.id && !latest.has(attempt.partId)) {
      latest.set(attempt.partId, `${attempt.feedback.low}–${attempt.feedback.high}%`);
    }
  }
  return (
    <div className="grid gap-x-8 gap-y-8 md:grid-cols-2">
      {(["speaking", "writing"] as const).map((skill) => (
        <section key={skill} className="flex flex-col gap-3">
          <SectionTitle>{skill === "speaking" ? "Speaking" : "Writing"}</SectionTitle>
          <List>
            {exam.parts
              .filter((part) => part.skill === skill)
              .map((part) => (
                <ListItem
                  key={part.id}
                  asChild
                  title={
                    <span lang="de" className="font-semibold">
                      {part.title}
                    </span>
                  }
                  description={
                    <span className="flex flex-col gap-1">
                      {part.en}
                      <span className="flex items-center gap-1 text-caption">
                        <Clock aria-hidden className="size-3" />
                        {part.minutes} min
                        {part.words ? `, about ${part.words} words` : ""}
                      </span>
                    </span>
                  }
                  trailing={
                    latest.has(part.id) && (
                      <span className="tabular-nums">{latest.get(part.id)}</span>
                    )
                  }
                  chevron
                >
                  <Link to={`/app/exam/${exam.id}/${part.id}`} />
                </ListItem>
              ))}
          </List>
        </section>
      ))}
    </div>
  );
}

function When({ today, onChange }: { today: Today; onChange: (day: string | null) => void }) {
  const { examDate } = today.profile;
  const days = examDate ? daysBetween(today.day, examDate) : null;
  return (
    <Card className="gap-5 md:flex-row md:items-center">
      <div className="flex flex-1 flex-col gap-1">
        <Text variant="title-3" as="h2">
          {days === null
            ? "When is it?"
            : days >= 0
              ? `${days} ${days === 1 ? "day" : "days"} to go`
              : `It was on ${longDay(examDate!)}`}
        </Text>
        <Text variant="subhead" tone="secondary">
          {days === null
            ? "With a date, your home screen counts down with you."
            : days >= 0
              ? longDay(examDate!)
              : "You can change the date for your next exam."}
        </Text>
      </div>
      <DatePicker
        className="md:w-64"
        value={examDate ? `${examDate}T00:00:00.000Z` : ""}
        placeholder="Pick a date"
        onChange={(date) => onChange(date ? date.slice(0, 10) : null)}
      />
    </Card>
  );
}

/** The only number that counts: what happened on the day. */
function Outcome({
  exam,
  data,
  today,
}: {
  exam: Exam;
  data: ExamsResponse | undefined;
  today: Today;
}) {
  const known = data?.outcomes[exam.id];
  const dtz = exam.id === "dtz";
  const past = today.profile.examDate !== null && today.profile.examDate < today.day;
  const [open, setOpen] = useState(false);
  const save = useMutation({
    mutationFn: (passed: boolean) => api.saveOutcome({ examId: exam.id, passed }),
    onSuccess: (_, passed) => {
      void queryClient.invalidateQueries({ queryKey: ["exams"] });
      void queryClient.invalidateQueries(todayQuery);
      setOpen(false);
      toast.success(
        dtz ? "Result saved." : passed ? "Herzlichen Glückwunsch!" : "Saved. Next time it's yours.",
      );
    },
    onError: (error) => toast.error(messageOf(error)),
  });
  if (known && !open) {
    return (
      <Card variant={known.passed ? "accent" : "inset"} className="flex-row items-center gap-4 p-6">
        {known.passed && <Check aria-hidden className="size-8" />}
        <Text variant="title-3" className="flex-1">
          {dtz
            ? known.passed
              ? "You reached B1 in the DTZ."
              : "Your DTZ result was below B1."
            : known.passed
              ? `You passed your ${exam.name}.`
              : "Not passed this time. The next one counts."}
        </Text>
        <Button size="sm" variant="plain" tone="neutral" onClick={() => setOpen(true)}>
          Change
        </Button>
      </Card>
    );
  }
  if (!past && !open) return null;
  return (
    <Card className="gap-4 p-6 md:flex-row md:items-center">
      <div className="flex flex-1 flex-col gap-1">
        <Text variant="title-3">{dtz ? "Did you reach B1 overall?" : "Did you pass?"}</Text>
        <Text variant="subhead" tone="secondary">
          Real results are how the estimates here get better.
        </Text>
      </div>
      <div className="flex gap-2">
        <Button loading={save.isPending} onClick={() => save.mutate(true)}>
          Yes
        </Button>
        <Button variant="tinted" tone="neutral" onClick={() => save.mutate(false)}>
          {dtz ? "No" : "Not yet"}
        </Button>
      </div>
    </Card>
  );
}

function Attempts({ exam, data }: { exam: Exam; data: ExamsResponse | undefined }) {
  const attempts = data?.attempts.filter((a) => a.examId === exam.id) ?? [];
  if (!attempts.length) return null;
  return (
    <ListSection title="Your tries">
      <List>
        {attempts.slice(0, 12).map((attempt) => {
          const part = exam.parts.find((p) => p.id === attempt.partId);
          const prompt = part?.prompts.find((p) => p.id === attempt.promptId);
          return (
            <ListItem
              key={attempt.id}
              asChild
              title={<span lang="de">{prompt?.title ?? part?.title}</span>}
              description={
                <>
                  {prompt && <span lang="de">{part?.title}, </span>}
                  {shortDay(attempt.createdAt)}
                </>
              }
              trailing={
                <span className="tabular-nums">
                  {attempt.feedback.low}–{attempt.feedback.high}%
                </span>
              }
              chevron
            >
              <Link
                to={attempt.talkId ? `/app/talk/${attempt.talkId}` : `/app/exam/try/${attempt.id}`}
              />
            </ListItem>
          );
        })}
      </List>
    </ListSection>
  );
}
