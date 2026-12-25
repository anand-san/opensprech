/**
 * The learning plan: three conversations for what's coming up. src/worker/lib/learning-plan.ts
 * has the rules. Making and changing one costs nothing, so there's no limit, for guests either.
 * GET /api/today shows it.
 *
 * PUT    /api/plan        make it, or make it again. Saves the profile too
 * PATCH  /api/plan        how it felt, when the real one is, or something else for one step
 * POST   /api/plan/next   the next three
 * DELETE /api/plan
 */
import { env } from "cloudflare:workers";
import { type Context, Hono } from "hono";

import type { LearningPlan, Profile } from "@/shared/api.ts";
import { planChangeSchema, planSchema, type ProfileInput } from "@/shared/schemas.ts";

import { whenOf } from "../lib/appointments.ts";
import { HttpError, parseJson } from "../lib/errors.ts";
import {
  begunWith,
  type Current,
  currentPlan,
  doneOf,
  lookAt,
  pickAnew,
  planRow,
  type PlanRow,
  readRow,
  saidHard,
  saveRow,
  showPlan,
} from "../lib/learning-plan-rows.ts";
import {
  chooseFocus,
  firstShift,
  levelsOf,
  planSteps,
  shiftAfter,
  shiftForNext,
  type Step,
  swapStep,
} from "../lib/learning-plan.ts";
import { changed, getProfile, localDay, saveProfile } from "../lib/learner.ts";
import { capture } from "../lib/posthog.ts";
import { asLearner } from "../lib/user.ts";
import { rateLimit, requireUser } from "../middleware.ts";
import type { AuthedEnv } from "../types.ts";
import { chooseDrill, topicsOf } from "./learner.ts";

/** What goes wrong most when they're talking. */
function mistakesFirst(
  topics: Awaited<ReturnType<typeof topicsOf>>,
  profile: Profile,
  day: string,
) {
  const drill = chooseDrill(topics, profile.level, day, profile.timezone);
  return drill.reason === "mistakes" ? drill.topic : null;
}

/** Saves the new version, with the profile if that changed too, and answers with it. */
async function save(
  userId: string,
  row: Omit<PlanRow, "updated_at">,
  before: string | null,
  profile: Profile,
  profileChanged = false,
): Promise<LearningPlan> {
  const [saved] = await env.DB.batch<{ updated_at: string }>([
    saveRow(env.DB, userId, row, before),
    ...(profileChanged ? [saveProfile(env.DB, userId, profile)] : []),
  ]);
  const updated = saved!.results[0]?.updated_at;
  if (!updated) throw new HttpError(409, "plan_changed", "Your plan has just changed. Try again.");
  const day = localDay(profile.timezone);
  const [current, topics] = await Promise.all([
    currentPlan(env.DB, userId, profile, day, { ...row, updated_at: updated }),
    topicsOf(userId),
  ]);
  return showPlan(current!, profile, topics, day);
}

const loadRow = async (userId: string) =>
  readRow(await planRow(env.DB, userId).first<Record<string, unknown>>());

async function load(c: Context<AuthedEnv>) {
  const learner = asLearner(c.get("user"));
  const profile = await getProfile(env.DB, learner.id);
  const day = localDay(profile.timezone);
  const current = await currentPlan(env.DB, learner.id, profile, day, await loadRow(learner.id));
  if (!current) throw new HttpError(404, "no_plan", "You don't have a learning plan yet.");
  return { learner, profile, day, current };
}

export const planRoutes = new Hono<AuthedEnv>()
  .use(requireUser)
  .use(rateLimit)
  .put("/", async (c) => {
    const learner = asLearner(c.get("user"));
    const { need, ease, weak, realDay, examId, examDate, ...about } = await parseJson(
      c.req.raw,
      planSchema,
    );
    const [before, stored] = await Promise.all([
      getProfile(env.DB, learner.id),
      planRow(env.DB, learner.id).first<{ updated_at: string }>(),
    ]);
    const row = readRow(stored);
    const change: ProfileInput = {
      ...about,
      ...(about.goal === "exam" && { examId, ...(examDate !== undefined && { examDate }) }),
      onboarded: true,
      // Whoever has been here before has their own pace
      ...(!row &&
        !before.onboarded && {
          pace: about.level === "B2" && ease === "fine" ? ("real" as const) : ("patient" as const),
        }),
    };
    const profile = changed(before, change);
    const [around, topics, current] = await Promise.all([
      lookAt(env.DB, learner, profile),
      topicsOf(learner.id),
      currentPlan(env.DB, learner.id, before, localDay(before.timezone), row),
    ]);
    const { day, situation } = around;

    const now = new Date().toISOString();
    const same = row?.ease === ease && before.level === profile.level;
    const begun = stored ? null : begunWith(around);
    const running = current && !current.over;
    const round = running ? row!.round : (row?.round ?? 0) + 1;
    const felt = row && row.felt_round === row.round ? row.felt : null;
    const shift =
      !row || !same
        ? firstShift(ease, profile.level)
        : running
          ? row.shift
          : shiftForNext(row.shift, felt);
    const done: Step[] = running ? doneOf(current.settled) : begun ? [begun.step] : [];
    const hard = Boolean(running && same && saidHard(row!));
    const facts = { ...situation, need, ease, shift, round, hard };
    // Another level or topic doesn't change what they missed
    const missed = weak.length || row?.focus_why !== "check" ? weak : [row.focus];
    const focus = chooseFocus(facts, mistakesFirst(topics, profile, day), missed);
    const plan = await save(
      learner.id,
      {
        need,
        ease,
        real_day:
          realDay === undefined
            ? row && row.need === need && !(row.real_day && row.real_day < day)
              ? row.real_day
              : null
            : realDay === row?.real_day
              ? realDay
              : whenOf({ day: realDay }, profile.timezone).day,
        shift,
        felt: row?.felt ?? null,
        felt_round: row?.felt_round ?? 0,
        round,
        focus: focus.topic,
        focus_why: focus.why,
        steps: planSteps(facts, done),
        since: running ? row!.since : (begun?.since ?? now),
        made_at: row?.made_at ?? now,
      },
      stored?.updated_at ?? null,
      profile,
      true,
    );
    if (!before.onboarded) {
      const { level, goal, language } = profile;
      capture("onboarded", { level, goal, language, exam: profile.examId });
    }
    // Never what's coming up for them, or how speaking feels
    const { goal, level } = profile;
    capture("plan made", {
      goal,
      level,
      shift,
      round,
      guest: learner.guest,
      again: Boolean(stored),
    });
    return c.json(plan);
  })
  .patch("/", async (c) => {
    const change = await parseJson(c.req.raw, planChangeSchema);
    const { learner, profile, current } = await load(c);
    const { row } = current;
    const update = (next: Omit<PlanRow, "updated_at">, saved = profile) =>
      save(learner.id, next, row.updated_at, saved, saved !== profile);

    if ("realDay" in change) {
      const { day } = whenOf({ day: change.realDay }, profile.timezone);
      return c.json(await update({ ...row, real_day: day }));
    }
    if ("swap" in change) {
      const step = current.settled.find((s) => s.slot === change.swap);
      if (!step || step.done) {
        throw new HttpError(409, "step_done", "That one is done. Pick one that's still open.");
      }
      const { situation } = await lookAt(env.DB, learner, profile);
      const steps = swapStep({ ...row, ...situation, hard: saidHard(row) }, row.steps, change.swap);
      const plan = await update({
        ...row,
        steps: row.steps.map((s) => (s.slot === change.swap ? steps : s)),
      });
      capture("plan swapped", { kind: step.kind });
      return c.json(plan);
    }

    if (row.felt_round >= row.round) {
      throw new HttpError(409, "felt_already", "You've already said how these three are.");
    }
    const { felt } = change;
    const { shift, most } = shiftAfter(felt, { level: profile.level, shift: row.shift });
    const pace = felt === "hard" ? "patient" : felt === "easy" && most ? "real" : profile.pace;
    const { level } = profile;
    const now = levelsOf({ level, shift: row.shift });
    const then = levelsOf({ level, shift, hard: felt === "hard" });
    const said = { shift, felt, felt_round: row.round };
    const next =
      // At the lowest level there may still be something harder in the plan
      felt !== "hard" && now.start === then.start && now.back === then.back
        ? { ...row, ...said }
        : pickAnew(current, await lookAt(env.DB, learner, profile), said);
    const plan = await update(next, pace === profile.pace ? profile : changed(profile, { pace }));
    capture("plan felt", { felt, round: row.round, level: profile.level });
    return c.json<LearningPlan>(most ? { ...plan, most } : plan);
  })
  .post("/next", async (c) => {
    const { learner, profile, day, current } = await load(c);
    if (!current.over) {
      throw new HttpError(409, "plan_open", "There's still a conversation open in your plan.");
    }
    const { row } = current as Current;
    const [{ situation }, topics] = await Promise.all([
      lookAt(env.DB, learner, profile),
      topicsOf(learner.id),
    ]);
    const round = row.round + 1;
    const shift = shiftForNext(row.shift, row.felt_round === row.round ? row.felt : null);
    const facts = { ...row, ...situation, need: row.need, shift, round };
    const focus = chooseFocus(facts, mistakesFirst(topics, profile, day));
    const plan = await save(
      learner.id,
      {
        ...row,
        real_day: row.real_day && row.real_day >= day ? row.real_day : null,
        shift,
        round,
        focus: focus.topic,
        focus_why: focus.why,
        steps: planSteps(facts),
        since: new Date().toISOString(),
      },
      row.updated_at,
      profile,
    );
    const { goal, level } = profile;
    capture("plan made", { goal, level, shift, round, guest: learner.guest, again: true });
    return c.json(plan);
  })
  .delete("/", async (c) => {
    await env.DB.prepare("DELETE FROM learning_plan WHERE user_id = ?")
      .bind(c.get("user").id)
      .run();
    return c.body(null, 204);
  });
