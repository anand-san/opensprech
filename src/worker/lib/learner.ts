/** The learner's profile, their days, what they've used of their plan, and topic strength. */
import type { ActivityKind, Allowance, Profile } from "@/shared/api.ts";
import type { ExamId } from "@/shared/content/exams.ts";
import { GUEST_LIMITS } from "@/shared/plans.ts";
import type { Metered, PlanSlug } from "@/shared/plans.ts";
import type { ProfileInput } from "@/shared/schemas.ts";

import { getBilling, limitsFor } from "./billing.ts";
import { HttpError } from "./errors.ts";
import { useGuestAllowance } from "./plans.ts";

interface ProfileRow {
  level: Profile["level"];
  level_known: number;
  goal: Profile["goal"];
  language: Profile["language"];
  pace: Profile["pace"];
  timezone: string;
  exam_id: ExamId | null;
  exam_date: string | null;
  onboarded_at: string | null;
}

const DEFAULTS: Profile = {
  level: "A2",
  levelKnown: false,
  goal: "life",
  language: "en",
  pace: "patient",
  timezone: "Europe/Berlin",
  examId: null,
  examDate: null,
  onboarded: false,
};

export async function getProfile(db: D1Database, userId: string): Promise<Profile> {
  const row = await db
    .prepare("SELECT * FROM profile WHERE user_id = ?")
    .bind(userId)
    .first<ProfileRow>();
  if (!row) return DEFAULTS;
  return {
    level: row.level,
    levelKnown: Boolean(row.level_known),
    goal: row.goal,
    language: row.language,
    pace: row.pace,
    timezone: row.timezone,
    examId: row.exam_id,
    examDate: row.exam_date,
    onboarded: row.onboarded_at !== null,
  };
}

/** The profile with a change in it. */
export const changed = (before: Profile, change: ProfileInput): Profile =>
  ({
    ...before,
    ...change,
    levelKnown: before.levelKnown || change.level !== undefined,
  }) as Profile;

export function saveProfile(db: D1Database, userId: string, next: Profile): D1PreparedStatement {
  const now = new Date().toISOString();
  return db
    .prepare(
      `INSERT INTO profile (user_id, level, goal, language, pace, timezone, exam_id, exam_date, onboarded_at, updated_at, level_known)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11)
       ON CONFLICT (user_id) DO UPDATE SET
         level = excluded.level, level_known = excluded.level_known, goal = excluded.goal, language = excluded.language, pace = excluded.pace,
         timezone = excluded.timezone, exam_id = excluded.exam_id, exam_date = excluded.exam_date,
         onboarded_at = COALESCE(profile.onboarded_at, excluded.onboarded_at), updated_at = excluded.updated_at`,
    )
    .bind(
      userId,
      next.level,
      next.goal,
      next.language,
      next.pace,
      next.timezone,
      next.examId,
      next.examDate,
      next.onboarded ? now : null,
      now,
      Number(next.levelKnown),
    );
}

/* ── days ──────────────────────────────────────────────────────────────── */

/** YYYY-MM-DD where the learner is. */
export function localDay(timezone: string, at = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: timezone }).format(at);
}

export function addDays(day: string, days: number): string {
  const date = new Date(`${day}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/** The Monday of that week. */
export function weekOf(day: string): string {
  const weekday = new Date(`${day}T12:00:00Z`).getUTCDay();
  return addDays(day, -((weekday + 6) % 7));
}

export function recordActivity(
  db: D1Database,
  userId: string,
  day: string,
  kind: ActivityKind,
  count = 1,
): D1PreparedStatement {
  return db
    .prepare(
      `INSERT INTO activity (user_id, day, kind, count) VALUES (?1, ?2, ?3, ?4)
       ON CONFLICT (user_id, day, kind) DO UPDATE SET count = count + excluded.count`,
    )
    .bind(userId, day, kind, count);
}

export async function activitySince(db: D1Database, userId: string, from: string, to: string) {
  const { results } = await db
    .prepare("SELECT day, kind, count FROM activity WHERE user_id = ? AND day >= ? ORDER BY day")
    .bind(userId, from)
    .all<{ day: string; kind: ActivityKind; count: number }>();
  const days = new Map<string, Partial<Record<ActivityKind, number>>>();
  for (let day = from; day <= to; day = addDays(day, 1)) days.set(day, {});
  for (const row of results) {
    const counts = days.get(row.day);
    if (counts) counts[row.kind] = row.count;
  }
  return [...days].map(([day, counts]) => ({ day, counts }));
}

/* ── plan limits ───────────────────────────────────────────────────────── */

const periodKey = (per: Allowance["per"], day: string) =>
  ({
    day: new Date().toISOString().slice(0, 10),
    week: `w${weekOf(day)}`,
    month: day.slice(0, 7),
    guest: "guest",
  })[per];

const GUEST_TEXT = { talk: "conversation", letter: "letter", exam: "exam task" };
const LIMIT_TEXT: Record<Metered, string> = {
  talk: "conversations",
  letter: "letters",
  exam: "exam tasks",
};

const guestLimit = (kind: Metered) => ({ count: GUEST_LIMITS[kind], per: "guest" as const });

const unused = `status = 'active' AND NOT EXISTS (
  SELECT 1 FROM turn WHERE talk_id = talk.id AND role = 'learner'
)`;
const reserved = `talk.user_id = usage.user_id AND usage_period = usage.period
  AND usage.kind = CASE WHEN talk.kind = 'exam' THEN 'exam' ELSE 'talk' END`;

/** Refund and close the same talks in one transaction, even if another tab is open. */
export function emptyTalks(db: D1Database, userId: string, ended: string, id?: string) {
  const match = id ? "status = 'active' AND id = ?2" : unused;
  const args = id ? [userId, id] : [userId];
  return [
    db
      .prepare(
        `UPDATE usage SET count = MAX(0, count - (
         SELECT COUNT(*) FROM talk WHERE ${reserved} AND ${match}
       )) WHERE user_id = ?1 AND count > 0 AND kind IN ('talk', 'exam')`,
      )
      .bind(...args),
    db
      .prepare(
        `UPDATE talk SET status = 'empty', ended_at = ?${args.length + 1}
       WHERE user_id = ?1 AND ${match} RETURNING id`,
      )
      .bind(...args, ended),
  ];
}

/** Counts one use against the plan, or refuses. Atomic, so two requests can't share the last one. */
export async function useAllowance(
  db: D1Database,
  user: { id: string; guest: boolean },
  kind: Metered,
  day: string,
  /** With this, talks nobody said anything in are closed first, so they don't count. */
  onEmpty?: (talkId: string) => void,
) {
  const limit = user.guest
    ? guestLimit(kind)
    : limitsFor((await getBilling(db, user.id)).plan)[kind];
  const period = periodKey(limit.per, day);
  const empty = onEmpty ? emptyTalks(db, user.id, new Date().toISOString()) : [];
  const claimed = user.guest
    ? await useGuestAllowance(db, user.id, kind, limit.count, empty)
    : await db.batch([
        ...empty,
        db
          .prepare(
            `INSERT INTO usage (user_id, kind, period, count) VALUES (?1, ?2, ?3, 1)
             ON CONFLICT (user_id, kind, period) DO UPDATE SET count = count + 1 WHERE usage.count < ?4
             RETURNING count`,
          )
          .bind(user.id, kind, period, limit.count),
      ]);
  if (onEmpty) {
    for (const row of claimed[1]!.results) onEmpty((row as { id: string }).id);
  }
  if (!claimed[empty.length]!.results.length) {
    if (user.guest) {
      const used = await db
        .prepare("SELECT 1 FROM usage WHERE user_id = ? AND kind = ? AND period = ? AND count > 0")
        .bind(user.id, kind, period)
        .first();
      throw new HttpError(
        403,
        "guest_limit",
        used
          ? `You've used your guest ${GUEST_TEXT[kind]}. Sign in for free to keep going.`
          : "Many people are trying OpenSprech without an account today. Sign in for free and start right away.",
      );
    }
    throw new HttpError(
      403,
      "plan_limit",
      `You've used your ${limit.count} ${LIMIT_TEXT[kind]} for this ${limit.per}.`,
    );
  }
  /** Gives it back when what it paid for didn't happen. */
  const giveBack = async () => {
    await db
      .prepare(
        "UPDATE usage SET count = MAX(0, count - 1) WHERE user_id = ? AND kind = ? AND period = ?",
      )
      .bind(user.id, kind, period)
      .run();
  };
  return Object.assign(giveBack, { period });
}

export async function allowances(
  db: D1Database,
  user: { id: string; guest: boolean },
  plan: PlanSlug,
  day: string,
): Promise<Record<Metered, Allowance>> {
  const { results } = await db
    .prepare(
      `SELECT kind, period, MAX(0, count - (
         SELECT COUNT(*) FROM talk WHERE ${reserved} AND ${unused}
       )) AS count FROM usage WHERE user_id = ? AND period IN (?, ?, ?, ?)`,
    )
    .bind(user.id, "guest", periodKey("day", day), periodKey("week", day), periodKey("month", day))
    .all<{ kind: Metered; period: string; count: number }>();
  const read = (kind: Metered): Allowance => {
    const limit = user.guest ? guestLimit(kind) : limitsFor(plan)[kind];
    const period = periodKey(limit.per, day);
    const used = results.find((r) => r.kind === kind && r.period === period)?.count ?? 0;
    return {
      used,
      limit: limit.count,
      per: limit.per,
      ...(limit.per === "week" && { nextWeek: addDays(weekOf(day), 7) }),
    };
  };
  return { talk: read("talk"), letter: read("letter"), exam: read("exam") };
}

/* ── topics ────────────────────────────────────────────────────────────── */

/** Each answer moves strength a fifth of the way towards right or wrong, so old sessions fade. */
export function strengthAfter(before: number, answers: boolean[]): number {
  return answers.reduce((s, right) => s + ((right ? 1 : 0) - s) * 0.2, before);
}

/** Without practice, strength halves every three weeks. */
export function currentStrength(
  row: { strength: number; practiced_at: string | null },
  now = new Date(),
) {
  if (!row.practiced_at) return row.strength;
  const days = Math.max(0, Math.floor((now.getTime() - Date.parse(row.practiced_at)) / 86_400_000));
  return row.strength * 0.5 ** (days / 21);
}

export async function recordDrill(
  db: D1Database,
  userId: string,
  topic: string,
  answers: boolean[],
): Promise<D1PreparedStatement> {
  const before = await db
    .prepare("SELECT strength, practiced_at FROM topic_progress WHERE user_id = ? AND topic = ?")
    .bind(userId, topic)
    .first<{ strength: number; practiced_at: string | null }>();
  const right = answers.filter(Boolean).length;
  return db
    .prepare(
      `INSERT INTO topic_progress (user_id, topic, correct, wrong, strength, practiced_at)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6)
       ON CONFLICT (user_id, topic) DO UPDATE SET
         correct = correct + excluded.correct, wrong = wrong + excluded.wrong,
         strength = excluded.strength, practiced_at = excluded.practiced_at`,
    )
    .bind(
      userId,
      topic,
      right,
      answers.length - right,
      strengthAfter(before ? currentStrength(before) : 0, answers),
      new Date().toISOString(),
    );
}

/** A mistake in speech or writing weighs more than one in a drill. */
/** A correction was taken back, or put back. */
export function countMistake(db: D1Database, userId: string, topic: string, by: 1 | -1) {
  return db
    .prepare(
      "UPDATE topic_progress SET mistakes = MAX(0, mistakes + ?) WHERE user_id = ? AND topic = ?",
    )
    .bind(by, userId, topic);
}

export function recordMistake(db: D1Database, userId: string, topic: string): D1PreparedStatement {
  return db
    .prepare(
      `INSERT INTO topic_progress (user_id, topic, mistakes, strength) VALUES (?1, ?2, 1, 0)
       ON CONFLICT (user_id, topic) DO UPDATE SET mistakes = mistakes + 1, strength = strength * 0.7`,
    )
    .bind(userId, topic);
}
