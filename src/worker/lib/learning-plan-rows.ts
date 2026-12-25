/** Learning plans in the database: what the rules need to know, what's done, and what people see. */
import { z } from "zod";

import type { LearningPlan, PlanStep, Profile, TopicProgress } from "@/shared/api.ts";
import type { ExamId } from "@/shared/content/exams.ts";
import { EASE_IDS, NEED_IDS, needFor } from "@/shared/content/needs.ts";
import { TOPIC_IDS } from "@/shared/content/topics.ts";
import { PLANS } from "@/shared/plans.ts";

import { getBilling } from "./billing.ts";
import { allowances, localDay } from "./learner.ts";
import {
  aboutStep,
  chooseFocus,
  type Focus,
  inOrder,
  mistakesIn,
  planSteps,
  type Situation,
  SLOTS,
  type Step,
  whyOf,
} from "./learning-plan.ts";
import { nextOf, openSequel, sequelScene } from "./sequels.ts";
import type { TalkRow } from "./talks.ts";

const steps = z.array(
  z
    .object({
      slot: z.enum(SLOTS),
      kind: z.enum(["scene", "own", "exam", "next", "words"]),
      id: z.string().optional(),
    })
    .refine(({ kind, id }) => kind === "own" || kind === "words" || id),
);
const rowSchema = z.object({
  need: z.enum(NEED_IDS),
  ease: z.enum(EASE_IDS),
  real_day: z.string().nullable(),
  shift: z.number(),
  felt: z.enum(["easy", "right", "hard"]).nullable(),
  felt_round: z.number(),
  round: z.number(),
  focus: z.enum(TOPIC_IDS),
  focus_why: z.enum(["mistakes", "check", "need"]),
  steps: z
    .string()
    .transform((text, ctx): unknown => {
      try {
        return JSON.parse(text);
      } catch {
        ctx.addIssue("not JSON");
        return z.NEVER;
      }
    })
    .pipe(steps),
  since: z.string(),
  made_at: z.string(),
  updated_at: z.string(),
});
export type PlanRow = z.output<typeof rowSchema>;

export const planRow = (db: D1Database, userId: string) =>
  db.prepare("SELECT * FROM learning_plan WHERE user_id = ?").bind(userId);

/** null also for a row from another release that nobody can read any more. */
export const readRow = (row: unknown): PlanRow | null => rowSchema.safeParse(row).data ?? null;

/** Only over the version that was read: another tab may have been quicker. */
export function saveRow(
  db: D1Database,
  userId: string,
  { steps: list, ...row }: Omit<PlanRow, "updated_at">,
  /** `updated_at` of the one it replaces. null: there was none. */
  before: string | null,
): D1PreparedStatement {
  // Never the same moment twice, or two changes in one millisecond would both count
  const now = Math.max(Date.now(), before ? Date.parse(before) + 1 || 0 : 0);
  const columns = { ...row, steps: JSON.stringify(list), updated_at: new Date(now).toISOString() };
  const names = Object.keys(columns);
  return db
    .prepare(
      `INSERT INTO learning_plan (user_id, ${names.join(", ")})
       VALUES (?1, ${names.map((_, i) => `?${i + 3}`).join(", ")})
       ON CONFLICT (user_id) DO UPDATE SET ${names.map((name) => `${name} = excluded.${name}`).join(", ")}
       WHERE learning_plan.updated_at = ?2
       RETURNING updated_at`,
    )
    .bind(userId, before, ...Object.values(columns));
}

/* ── what's done ───────────────────────────────────────────────────────── */

interface Finished {
  id: string;
  kind: TalkRow["kind"];
  scene_id: string | null;
  after: string | null;
}

/** Steps that can still be found, with what came of them. */
async function settle(db: D1Database, userId: string, { steps: list, since }: PlanRow) {
  const [talks, exams, waiting, sequels] = await db.batch<Record<string, unknown>>([
    db
      .prepare(
        `SELECT id, kind, scene_id, json_extract(scene, '$.after') AS after FROM talk
         WHERE user_id = ? AND status = 'done' AND started_at >= ? ORDER BY started_at DESC`,
      )
      .bind(userId, since),
    db
      .prepare(
        `SELECT exam_id || '/' || part_id AS id, talk_id FROM exam_attempt
         WHERE user_id = ? AND created_at >= ? ORDER BY created_at DESC`,
      )
      .bind(userId, since),
    db
      .prepare(
        `SELECT id FROM talk WHERE user_id = ? AND kind = 'rehearsal' AND status = 'active' AND started_at >= ?
           AND NOT EXISTS (SELECT 1 FROM turn WHERE talk_id = talk.id AND role = 'learner')
         ORDER BY started_at DESC LIMIT 1`,
      )
      .bind(userId, since),
    db
      .prepare("SELECT * FROM talk WHERE user_id = ? AND id IN (SELECT value FROM json_each(?))")
      .bind(userId, JSON.stringify(list.flatMap((s) => (s.kind === "next" ? s.id! : [])))),
  ]);
  const finished = talks!.results as unknown as Finished[];
  const attempts = exams!.results as { id: string; talk_id: string | null }[];
  const before = new Map((sequels!.results as unknown as TalkRow[]).map((row) => [row.id, row]));

  return list.flatMap((step) => {
    const from = step.kind === "next" ? before.get(step.id!) : undefined;
    if (step.kind === "next" && !(from && sequelScene(from))) return [];
    if ((step.kind === "scene" || step.kind === "exam") && !aboutStep(step)) return [];
    const attempt = step.kind === "exam" && attempts.find((a) => a.id === step.id);
    const talk = finished.find((t) =>
      step.kind === "scene"
        ? t.scene_id === step.id
        : step.kind === "own"
          ? t.kind === "rehearsal"
          : step.kind === "words"
            ? t.kind === "words"
            : step.kind === "next" && t.after === step.id,
    );
    const open = step.kind === "own" ? ((waiting!.results[0]?.id as string) ?? null) : null;
    return [
      {
        ...step,
        done: Boolean(attempt || talk),
        talkId: (attempt ? attempt.talk_id : (talk?.id ?? open)) ?? null,
        from,
      },
    ];
  });
}
type Settled = Awaited<ReturnType<typeof settle>>;

/** The steps that are done, as the rules want them. */
export const doneOf = (settled: Settled): Step[] =>
  settled
    .filter((s) => s.done)
    .map(({ slot, kind, id }) => ({ slot, kind, ...(id !== undefined && { id }) }));

const examDays = ({ goal, examDate }: Profile, day: string) =>
  goal === "exam" && examDate
    ? Math.round((Date.parse(examDate) - Date.parse(day)) / 86_400_000)
    : null;

export interface Current {
  row: PlanRow;
  settled: Settled;
  over: boolean;
}

/** The plan as it stands today. null: none, or nothing of it is left. */
export async function currentPlan(
  db: D1Database,
  userId: string,
  profile: Profile,
  day: string,
  row: PlanRow | null,
): Promise<Current | null> {
  if (!row) return null;
  const settled = await settle(db, userId, row);
  if (!settled.length) return null;
  const left = examDays(profile, day);
  return { row, settled, over: settled.every((s) => s.done) || (left !== null && left < 0) };
}

export async function showPlan(
  { row, settled, over }: Current,
  profile: Profile,
  topics: readonly TopicProgress[],
  day: string,
): Promise<LearningPlan> {
  const situation = { ...profile, shift: row.shift };
  const shown = await Promise.all(
    settled.map(async ({ from, done, talkId, ...step }): Promise<PlanStep> => {
      const base = { slot: step.slot, kind: step.kind, done, talkId };
      if (from) {
        const next = (await nextOf(from))!;
        const { level } = sequelScene(from)!;
        const { title, teaser, mode, motif } = next;
        return { ...base, title, summary: teaser, why: teaser, level, mode, motif, next };
      }
      const about = aboutStep(step);
      const why = whyOf(step, row.steps, situation, day, row.real_day);
      if (!about) {
        const motif = step.kind === "own" ? "calendar" : "book";
        return { ...base, title: null, summary: null, why, level: null, mode: null, motif };
      }
      const { title, summary, level, mode, motif, text } = about;
      const card = { ...base, title, summary, why: why || text, level, mode, motif };
      if (step.kind === "scene") return { ...card, sceneId: step.id! };
      const [examId, partId] = step.id!.split("/") as [ExamId, string];
      return { ...card, examId, partId };
    }),
  );
  return {
    need: needFor(profile.goal, row.need),
    ease: row.ease,
    round: row.round,
    realDay: row.real_day,
    level: profile.level,
    askHow: row.felt_round < row.round,
    over,
    focus: { topic: row.focus, why: row.focus_why, mistakes: mistakesIn(topics, row.focus) },
    steps: inOrder(shown, day, row.real_day),
  };
}

/* ── what the rules look at ────────────────────────────────────────────── */

/** Where somebody is right now, apart from the plan itself. */
export async function lookAt(
  db: D1Database,
  learner: { id: string; guest: boolean },
  profile: Profile,
  now = new Date(),
) {
  const day = localDay(profile.timezone, now);
  const ago = (days: number) => new Date(now.getTime() - days * 86_400_000).toISOString();
  const { plan } = await getBilling(db, learner.id);
  const [scenes, tried, rehearsed, cards, sequel, latest] = await db.batch<Record<string, unknown>>(
    [
      db
        .prepare(
          "SELECT scene_id, COUNT(*) AS n FROM talk WHERE user_id = ? AND scene_id IS NOT NULL AND status = 'done' GROUP BY scene_id",
        )
        .bind(learner.id),
      // SQLite takes percent from the row with the latest date in each group.
      db
        .prepare(
          "SELECT part_id, percent, MAX(created_at) FROM exam_attempt WHERE user_id = ? AND exam_id = ? GROUP BY part_id",
        )
        .bind(learner.id, profile.examId),
      db
        .prepare(
          "SELECT 1 FROM talk WHERE user_id = ? AND kind = 'rehearsal' AND status = 'done' AND started_at > ? LIMIT 1",
        )
        .bind(learner.id, ago(14)),
      db
        .prepare(
          "SELECT COUNT(*) AS n FROM card WHERE user_id = ? AND kind IN ('word', 'phrase') AND stability < 21",
        )
        .bind(learner.id),
      openSequel(db, learner.id, ago(30)),
      db
        .prepare(
          `SELECT kind, scene_id, started_at, json_extract(scene, '$.after') AS after,
                  json_extract(scene, '$.exam.examId') AS exam, json_extract(scene, '$.exam.partId') AS part
           FROM talk WHERE user_id = ? AND status = 'done' AND started_at > ? ORDER BY started_at DESC LIMIT 1`,
        )
        .bind(learner.id, ago(7)),
    ],
  );
  const { exam } = await allowances(db, learner, plan, day);
  const goesOn = sequel!.results[0] as unknown as TalkRow | undefined;
  return {
    day,
    latest: (latest!.results[0] as unknown as Latest | undefined) ?? null,
    situation: {
      goal: profile.goal,
      level: profile.level,
      examId: profile.examId,
      examDays: examDays(profile, day),
      // What a guest sees is what a free account can do: that's what the plan asks them for
      examTasks: learner.guest ? PLANS.free.limits.exam.count : exam.limit - exam.used,
      tried: new Map(tried!.results.map((r) => [r.part_id as string, r.percent as number])),
      played: new Map(scenes!.results.map((r) => [r.scene_id as string, r.n as number])),
      own: !rehearsed!.results.length,
      sequel: goesOn && sequelScene(goesOn) ? goesOn.id : null,
      words: cards!.results[0]!.n as number,
    } satisfies Partial<Situation>,
  };
}
type Around = Awaited<ReturnType<typeof lookAt>>;

interface Latest {
  kind: TalkRow["kind"];
  scene_id: string | null;
  started_at: string;
  after: string | null;
  exam: string | null;
  part: string | null;
}

/** Whoever has just had a conversation has begun already: it's the first of the three. */
export function begunWith({ latest, situation }: Around): { step: Step; since: string } | null {
  if (!latest) return null;
  const step = ((): Step | null => {
    const slot = "first";
    if (latest.kind === "rehearsal") return { slot, kind: "own" };
    if (latest.kind === "words") return { slot, kind: "words" };
    if (latest.kind === "exam") {
      const theirs = situation.goal === "exam" && latest.exam === situation.examId;
      return theirs ? { slot, kind: "exam", id: `${latest.exam}/${latest.part}` } : null;
    }
    if (latest.after) return { slot, kind: "next", id: latest.after };
    return latest.scene_id ? { slot, kind: "scene", id: latest.scene_id } : null;
  })();
  return step &&
    (step.kind === "own" || step.kind === "words" || step.kind === "next" || aboutStep(step))
    ? { step, since: latest.started_at }
    : null;
}

export const saidHard = ({ felt, felt_round, round }: PlanRow) =>
  felt === "hard" && felt_round === round;

/** The open steps picked anew, because something about the learner has changed. What's done stays. */
export function pickAnew(
  { row, settled }: Current,
  { situation }: Around,
  change: Partial<Pick<PlanRow, "shift" | "felt" | "felt_round">> = {},
): PlanRow {
  const next = { ...row, ...change, need: needFor(situation.goal, row.need) };
  // "Nothing coming up" was an answer
  const wanted = row.need !== next.need || row.steps.some((s) => s.kind === "own");
  const all = { ...next, ...situation, hard: saidHard(next), own: situation.own && wanted };
  const focus: Focus =
    row.focus_why === "need" ? chooseFocus(all, null) : { topic: row.focus, why: row.focus_why };
  return {
    ...next,
    focus: focus.topic,
    focus_why: focus.why,
    steps: planSteps(all, doneOf(settled)),
  };
}
