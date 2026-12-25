/**
 * GET   /api/today      everything the home screen shows
 * GET   /api/profile
 * PATCH /api/profile
 * GET   /api/progress
 * POST  /api/feedback   whether a review helped, or anything else they want to say
 * GET   /api/export     all of the learner's data, as one file
 */
import { env } from "cloudflare:workers";
import { Hono } from "hono";

import type { Goal, Metrics, Progress, SceneCard, Today, TopicProgress } from "@/shared/api.ts";
import { EXAM_BY_ID } from "@/shared/content/exams.ts";
import { TOPICS, type TopicId, isTopicId } from "@/shared/content/topics.ts";
import { hash } from "@/shared/random.ts";
import { feedbackSchema, profileSchema } from "@/shared/schemas.ts";

import { comingUp, type ComingUpRow, toComingUp } from "../lib/appointments.ts";
import { getBilling } from "../lib/billing.ts";
import { HttpError, parseJson } from "../lib/errors.ts";
import {
  activitySince,
  addDays,
  allowances,
  changed,
  currentStrength,
  getProfile,
  localDay,
  saveProfile,
} from "../lib/learner.ts";
import {
  currentPlan,
  lookAt,
  pickAnew,
  planRow,
  readRow,
  saveRow,
  showPlan,
} from "../lib/learning-plan-rows.ts";
import { firstShift } from "../lib/learning-plan.ts";
import { capture } from "../lib/posthog.ts";
import { LOVE, inSeason, SCENE_BY_ID, type Scene, SCENES } from "../lib/scenes.ts";
import { liveAllowance } from "../lib/live.ts";
import { nextOf, openSequel } from "../lib/sequels.ts";
import type { TalkRow } from "../lib/talks.ts";
import { asLearner } from "../lib/user.ts";
import { rateLimit, requireUser } from "../middleware.ts";
import type { AuthedEnv } from "../types.ts";
import { sceneCard } from "./talks.ts";

const LEVELS = ["A1", "A2", "B1", "B2"];

interface TopicRow {
  topic: string;
  correct: number;
  wrong: number;
  mistakes: number;
  strength: number;
  practiced_at: string | null;
}

const toTopic = (row: TopicRow): TopicProgress => ({
  topic: row.topic,
  correct: row.correct,
  wrong: row.wrong,
  mistakes: row.mistakes,
  strength: currentStrength(row),
  practicedAt: row.practiced_at,
});

export async function topicsOf(userId: string): Promise<TopicProgress[]> {
  const { results } = await env.DB.prepare("SELECT * FROM topic_progress WHERE user_id = ?")
    .bind(userId)
    .all<TopicRow>();
  return results.map(toTopic);
}

/**
 * What to drill: first the topic that keeps going wrong in speech or writing, then what
 * their learning plan needs, then something shaky, then something new at the learner's level.
 */
export function chooseDrill(
  topics: TopicProgress[],
  level: string,
  day: string,
  timezone = "UTC",
  /** From their learning plan. */
  focus?: TopicId,
): Today["drill"] {
  const known = new Map(topics.filter((t) => isTopicId(t.topic)).map((t) => [t.topic, t]));
  const doneToday = (t: TopicProgress) =>
    t.practicedAt !== null && localDay(timezone, new Date(t.practicedAt)) === day;
  const needed = [...known.values()]
    .filter((t) => t.mistakes > 0 && t.strength < 0.75 && !doneToday(t))
    .sort((a, b) => b.mistakes * (1 - b.strength) - a.mistakes * (1 - a.strength))[0];
  if (needed) {
    return { topic: needed.topic as TopicId, reason: "mistakes", mistakes: needed.mistakes };
  }
  const planned = focus && known.get(focus);
  if (focus && !(planned && (planned.strength >= 0.75 || doneToday(planned)))) {
    return { topic: focus, reason: "plan", mistakes: 0 };
  }
  const weak = [...known.values()]
    .filter((t) => t.practicedAt && t.strength < 0.75 && !doneToday(t))
    .sort((a, b) => a.strength - b.strength)[0];
  if (weak) return { topic: weak.topic as TopicId, reason: "weak", mistakes: 0 };
  const reach = LEVELS.indexOf(level);
  const fresh =
    TOPICS.find((t) => !known.has(t.id) && LEVELS.indexOf(t.level) === reach) ??
    TOPICS.find((t) => !known.has(t.id));
  if (fresh) return { topic: fresh.id, reason: "new", mistakes: 0 };
  const available = TOPICS.filter((t) => !doneToday(known.get(t.id)!));
  const pool = available.length ? available : TOPICS;
  return { topic: pool[hash(day) % pool.length]!.id, reason: "weak", mistakes: 0 };
}

const THEMES: Partial<Record<Goal, string>> = { work: "Arbeit", love: LOVE };

const EASY = ["arbeit-erster-tag", "paar-was-essen-wir", "cafe-kaffee-bestellen"].map((id) =>
  SCENE_BY_ID.get(id)!,
);
/** A first day at work or dinner with a partner is a good beginning only for those who came for that. */
const themeFits = (scene: Scene, goal: Goal) =>
  scene.category === THEMES[goal] || !Object.values(THEMES).includes(scene.category);

/**
 * The scene of the day: the learner's level, not played yet, the same all day.
 * Whoever needs German for work or for love gets that first, then what only happens at this time of year.
 */
export function chooseScene(
  played: ReadonlyMap<string, number>,
  level: string,
  day: string,
  seed: string,
  goal: Goal = "life",
): SceneCard {
  const fits = SCENES.filter(
    // Nobody's first conversations here should be with someone who speaks English
    (s) => s.level === level && inSeason(s, day) && !(s.english && played.size < 3),
  );
  // The very first one is easy, so that it goes well
  const first = played.size ? undefined : EASY.find((s) => fits.includes(s) && themeFits(s, goal));
  if (first) return sceneCard(first, 0);
  const fresh = fits.filter((s) => !played.has(s.id));
  const theirs = fresh.filter((s) => s.category === THEMES[goal]);
  // Colleagues, or the one at home, who speak English are why many people need it
  const pool = [
    theirs.filter((s) => s.english),
    theirs,
    fresh.filter((s) => s.season),
    fresh,
    fits,
  ].find((scenes) => scenes.length)!;
  const scene = pool[hash(seed) % pool.length]!;
  return sceneCard(scene, played.get(scene.id) ?? 0);
}

export const learnerRoutes = new Hono<AuthedEnv>()
  .get("/today", requireUser, rateLimit, async (c) => {
    const user = c.get("user");
    const now = new Date();
    const profile = await getProfile(env.DB, user.id);
    const day = localDay(profile.timezone, now);
    const { plan } = await getBilling(env.DB, user.id);
    const [
      cards,
      topics,
      played,
      open,
      letters,
      outcome,
      sequel,
      attempts,
      activity,
      mistake,
      coming,
      planned,
    ] = await env.DB.batch<Record<string, unknown>>([
      env.DB.prepare(
        "SELECT COUNT(*) AS total, COALESCE(SUM(due_at <= ?2), 0) AS due, MIN(due_at) FILTER (WHERE due_at > ?2) AS nextDueAt FROM card WHERE user_id = ?1",
      ).bind(user.id, now.toISOString()),
      env.DB.prepare("SELECT * FROM topic_progress WHERE user_id = ?").bind(user.id),
      env.DB.prepare(
        "SELECT scene_id, COUNT(*) AS n FROM talk WHERE user_id = ? AND scene_id IS NOT NULL AND status = 'done' GROUP BY scene_id",
      ).bind(user.id),
      env.DB.prepare(
        `SELECT id, title, json_extract(scene, '$.motif') AS motif
         FROM talk WHERE user_id = ? AND status = 'active'
         AND EXISTS (SELECT 1 FROM turn WHERE talk_id = talk.id AND role = 'learner' AND trim(text) != '')
         AND started_at > ? ORDER BY started_at DESC LIMIT 1`,
      ).bind(user.id, new Date(now.getTime() - 48 * 3600_000).toISOString()),
      env.DB.prepare(
        "SELECT id, title, deadline, COALESCE(json_extract(analysis, '$.deadlineSource'), 'printed') AS deadlineSource FROM letter WHERE user_id = ? AND done_at IS NULL AND deadline >= ? ORDER BY deadline LIMIT 3",
      ).bind(user.id, addDays(day, -7)),
      env.DB.prepare("SELECT 1 FROM exam_outcome WHERE user_id = ? AND exam_id = ?").bind(
        user.id,
        profile.examId,
      ),
      openSequel(env.DB, user.id, new Date(now.getTime() - 30 * 86_400_000).toISOString()),
      // SQLite takes percent from the row with the latest date in each group.
      env.DB.prepare(
        `SELECT part_id, percent, MAX(created_at) AS latest FROM exam_attempt
         WHERE user_id = ? AND exam_id = ? GROUP BY part_id ORDER BY percent, latest`,
      ).bind(user.id, profile.examId),
      env.DB.prepare("SELECT COUNT(DISTINCT day) AS days FROM activity WHERE user_id = ?").bind(
        user.id,
      ),
      // Slept on: saying it again right after the review proves nothing
      env.DB.prepare(
        `SELECT id, wrong, front, back FROM card WHERE user_id = ?1 AND kind = 'mistake' AND wrong IS NOT NULL
         AND due_at <= ?2 AND created_at < ?3 ORDER BY created_at DESC LIMIT 1`,
      ).bind(user.id, now.toISOString(), new Date(now.getTime() - 6 * 3600_000).toISOString()),
      comingUp(env.DB, user.id, day),
      planRow(env.DB, user.id),
    ]);
    const goesOn = sequel!.results[0] as unknown as TalkRow | undefined;
    const parts = profile.examId ? EXAM_BY_ID.get(profile.examId)?.parts : undefined;
    const tried = attempts!.results.map((a) => a.part_id as string);
    const counts = cards!.results[0] as unknown as Today["cards"];
    const progress = (topics!.results as unknown as TopicRow[]).map(toTopic);
    const seen = new Map(
      (played!.results as unknown as { scene_id: string; n: number }[]).map((r) => [
        r.scene_id,
        r.n,
      ]),
    );
    const learner = asLearner(user);
    const current = await currentPlan(env.DB, user.id, profile, day, readRow(planned!.results[0]));
    const today: Today = {
      name: learner.guest ? "" : user.name,
      guest: learner.guest,
      profile,
      plan,
      allowance: await allowances(env.DB, learner, plan, day),
      live: await liveAllowance(env.DB, learner, profile.timezone),
      day,
      cards: counts,
      drill: chooseDrill(progress, profile.level, day, profile.timezone, current?.row.focus),
      learningPlan: current && (await showPlan(current, profile, progress, day)),
      next: goesOn ? await nextOf(goesOn) : null,
      scene: chooseScene(seen, profile.level, day, `${user.id}:${day}`, profile.goal),
      openTalk: (open!.results[0] as unknown as Today["openTalk"]) ?? null,
      letters: letters!.results as unknown as Today["letters"],
      mistake: (mistake!.results[0] as Today["mistake"] | undefined) ?? null,
      activeDays: activity!.results[0]!.days as number,
      examPart: parts?.find((part) => !tried.includes(part.id))?.id ?? tried[0] ?? null,
      examRecorded: outcome!.results.length > 0,
      appointments: await Promise.all(
        (coming!.results as unknown as ComingUpRow[]).map((row) =>
          toComingUp(row, profile.timezone),
        ),
      ),
      week: await activitySince(env.DB, user.id, addDays(day, -6), day),
    };
    return c.json(today);
  })
  .get("/profile", requireUser, rateLimit, async (c) =>
    c.json(await getProfile(env.DB, c.get("user").id)),
  )
  .patch("/profile", requireUser, rateLimit, async (c) => {
    const user = c.get("user");
    const change = await parseJson(c.req.raw, profileSchema);
    const before = await getProfile(env.DB, user.id);
    const profile = changed(before, change);
    const moved = (["level", "goal", "examId"] as const).some(
      (key) => before[key] !== profile[key],
    );
    const current =
      moved &&
      (await currentPlan(
        env.DB,
        user.id,
        profile,
        localDay(profile.timezone),
        readRow(await planRow(env.DB, user.id).first()),
      ));
    const statements = [saveProfile(env.DB, user.id, profile)];
    if (current) {
      const { row } = current;
      // Another level is a new start: easier than before says nothing about it
      const shift =
        before.level === profile.level ? row.shift : firstShift(row.ease, profile.level);
      const around = await lookAt(env.DB, asLearner(user), profile);
      statements.push(
        saveRow(env.DB, user.id, pickAnew(current, around, { shift }), row.updated_at),
      );
    }
    await env.DB.batch(statements);
    if (change.onboarded) {
      capture("onboarded", {
        level: change.level,
        goal: profile.goal,
        language: profile.language,
        exam: profile.examId,
      });
    }
    return c.json(profile);
  })
  .get("/progress", requireUser, rateLimit, async (c) => {
    const userId = c.get("user").id;
    const day = localDay((await getProfile(env.DB, userId)).timezone);
    const [talks, topics, cards, real] = await env.DB.batch<Record<string, never>>([
      env.DB.prepare(
        "SELECT id, title, started_at, metrics FROM talk WHERE user_id = ? AND status = 'done' AND metrics IS NOT NULL ORDER BY started_at",
      ).bind(userId),
      env.DB.prepare("SELECT * FROM topic_progress WHERE user_id = ?").bind(userId),
      env.DB.prepare(
        `SELECT COALESCE(SUM(stability < 21 AND reps > 0), 0) AS learning,
                COALESCE(SUM(stability >= 21), 0) AS known,
                COALESCE(SUM(kind = 'mistake'), 0) AS mistakes,
                COALESCE(SUM(kind = 'mistake' AND json_extract(memory, '$.scheduleStatus') = 'review'), 0) AS right,
                COALESCE(SUM(kind = 'mistake' AND stability >= 21), 0) AS fixed
         FROM card WHERE user_id = ?`,
      ).bind(userId),
      env.DB.prepare(
        "SELECT COUNT(outcome) AS total, COALESCE(SUM(outcome = 'german'), 0) AS german FROM appointment WHERE user_id = ?",
      ).bind(userId),
    ]);
    const done = (
      talks!.results as unknown as {
        id: string;
        title: string;
        started_at: string;
        metrics: string;
      }[]
    ).map((t) => ({
      id: t.id,
      title: t.title,
      startedAt: t.started_at,
      metrics: JSON.parse(t.metrics) as Metrics,
    }));
    const progress: Progress = {
      days: await activitySince(env.DB, userId, addDays(day, -83), day),
      talks: done,
      topics: (topics!.results as unknown as TopicRow[]).map(toTopic),
      cards: cards!.results[0] as unknown as Progress["cards"],
      spokenWords: done.reduce((sum, t) => sum + t.metrics.words, 0),
      real: real!.results[0] as unknown as Progress["real"],
    };
    return c.json(progress);
  })
  .post("/feedback", requireUser, rateLimit, async (c) => {
    const userId = c.get("user").id;
    const { talkId = null, helped, text } = await parseJson(c.req.raw, feedbackSchema);
    // Their own conversation, and never more than anybody would write
    const saved = await env.DB.prepare(
      `INSERT INTO feedback (id, user_id, talk_id, helped, text, created_at)
       SELECT ?1, ?2, ?3, ?4, COALESCE(?5, ''), ?6
       WHERE (?3 IS NULL OR EXISTS (SELECT 1 FROM talk WHERE id = ?3 AND user_id = ?2))
         AND ((SELECT COUNT(*) FROM feedback WHERE user_id = ?2) < 200
           OR EXISTS (SELECT 1 FROM feedback WHERE talk_id = ?3))
       ON CONFLICT (talk_id) DO UPDATE SET helped = excluded.helped, text = COALESCE(?5, feedback.text)
       RETURNING id`,
    )
      .bind(
        crypto.randomUUID(),
        userId,
        talkId,
        helped === undefined ? null : Number(helped),
        text ?? null,
        new Date().toISOString(),
      )
      .first();
    if (!saved && talkId) throw new HttpError(404, "not_found", "That conversation doesn't exist.");
    if (!saved) throw new HttpError(429, "enough", "That's a lot of messages. We have them all.");
    // Never what they wrote: only that they did
    capture("feedback", { about: talkId ? "review" : "app", helped, wrote: Boolean(text) });
    return c.body(null, 204);
  })
  .get("/export", requireUser, rateLimit, async (c) => {
    const user = c.get("user");
    const own = async (sql: string) => (await env.DB.prepare(sql).bind(user.id).all()).results;
    const data = {
      exportedAt: new Date().toISOString(),
      account: { name: user.name, email: user.email, createdAt: user.createdAt },
      profile: await getProfile(env.DB, user.id),
      plan: await own(
        "SELECT plan, status, current_period_end, cancel_at_period_end FROM billing WHERE user_id = ?",
      ),
      learningPlan: await own(
        "SELECT need, ease, real_day, shift, felt, round, focus, focus_why, steps, since, made_at, updated_at FROM learning_plan WHERE user_id = ?",
      ),
      sessions: await own(
        "SELECT createdAt, expiresAt, ipAddress, userAgent FROM session WHERE userId = ?",
      ),
      liveCalls: await own("SELECT talk_id, started_at, seconds FROM live_call WHERE user_id = ?"),
      cards: await own(
        "SELECT kind, front, back, example, wrong, topic, why, source, due_at, reps, lapses, created_at FROM card WHERE user_id = ?",
      ),
      conversations: await own(
        "SELECT id, kind, title, scene, person, review, metrics, words, appointment_id, started_at, ended_at FROM talk WHERE user_id = ?",
      ),
      appointments: await own(
        "SELECT id, day, time, outcome, missed, answered_at, created_at FROM appointment WHERE user_id = ?",
      ),
      turns: await own(
        "SELECT turn.talk_id, turn.position, turn.role, turn.text FROM turn JOIN talk ON talk.id = turn.talk_id WHERE talk.user_id = ? ORDER BY turn.talk_id, turn.position",
      ),
      examAttempts: await own(
        "SELECT exam_id, part_id, prompt_id, text, percent, feedback, created_at FROM exam_attempt WHERE user_id = ?",
      ),
      examResults: await own("SELECT * FROM exam_outcome WHERE user_id = ?"),
      letters: await own(
        "SELECT title, sender, text, analysis, deadline, done_at, created_at FROM letter WHERE user_id = ?",
      ),
      topics: await own("SELECT * FROM topic_progress WHERE user_id = ?"),
      activity: await own("SELECT day, kind, count FROM activity WHERE user_id = ?"),
      feedback: await own(
        "SELECT talk_id, helped, text, created_at FROM feedback WHERE user_id = ?",
      ),
    };
    c.header("Content-Disposition", 'attachment; filename="opensprech-export.json"');
    return c.json(data);
  });
