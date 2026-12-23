/**
 * GET  /api/exams           readiness per skill, past attempts, real results
 * POST /api/exams/writing   score a text
 * GET  /api/exams/attempts/:id
 * POST /api/exams/outcome   what happened in the real exam
 *
 * Speaking parts are conversations (kind "exam") and are scored when they end.
 */
import { env } from "cloudflare:workers";
import { Hono } from "hono";

import type { ExamAttempt, ExamFeedback, ExamsResponse } from "@/shared/api.ts";
import { EXAMS, type ExamId, findPart, readiness } from "@/shared/content/exams.ts";
import { outcomeSchema, writingSchema } from "@/shared/schemas.ts";

import { addCards } from "../lib/cards.ts";
import { HttpError, parseJson } from "../lib/errors.ts";
import {
  getProfile,
  localDay,
  recordActivity,
  recordMistake,
  useAllowance,
} from "../lib/learner.ts";
import { capture } from "../lib/posthog.ts";
import { gradeWriting } from "../lib/review.ts";
import { asLearner } from "../lib/user.ts";
import { rateLimit, requireUser } from "../middleware.ts";
import type { AuthedEnv } from "../types.ts";

interface AttemptRow {
  id: string;
  exam_id: ExamId;
  part_id: string;
  prompt_id: string;
  talk_id: string | null;
  text: string | null;
  percent: number;
  feedback: string;
  created_at: string;
}

const toAttempt = (row: AttemptRow): ExamAttempt => ({
  id: row.id,
  examId: row.exam_id,
  partId: row.part_id,
  promptId: row.prompt_id,
  talkId: row.talk_id,
  text: row.text,
  createdAt: row.created_at,
  feedback: JSON.parse(row.feedback) as ExamFeedback,
});

export const examRoutes = new Hono<AuthedEnv>()
  .use(requireUser)
  .get("/", async (c) => {
    const userId = c.get("user").id;
    const [attempts, outcomes] = await Promise.all([
      env.DB.prepare(
        "SELECT * FROM exam_attempt WHERE user_id = ? ORDER BY created_at DESC LIMIT 200",
      )
        .bind(userId)
        .all<AttemptRow>(),
      env.DB.prepare("SELECT exam_id, passed FROM exam_outcome WHERE user_id = ?")
        .bind(userId)
        .all<{ exam_id: ExamId; passed: number }>(),
    ]);
    const response: ExamsResponse = {
      readiness: {},
      attempts: attempts.results.map((row) => {
        const { text: _, ...attempt } = toAttempt(row);
        return attempt;
      }),
      outcomes: Object.fromEntries(
        outcomes.results.map((o) => [o.exam_id, { passed: o.passed === 1 }]),
      ),
    };
    for (const exam of EXAMS) {
      // Newest first, so the first one seen per part is the latest
      const latest = new Map<string, ExamFeedback>();
      for (const attempt of response.attempts) {
        if (attempt.examId === exam.id && !latest.has(attempt.partId))
          latest.set(attempt.partId, attempt.feedback);
      }
      const scores = (key: "percent" | "low" | "high") =>
        new Map([...latest].map(([part, feedback]) => [part, feedback[key]]));
      response.readiness[exam.id] = (["speaking", "writing"] as const).map((skill) => ({
        ...readiness(exam, skill, scores("percent")),
        low: readiness(exam, skill, scores("low")).percent,
        high: readiness(exam, skill, scores("high")).percent,
      }));
    }
    return c.json(response);
  })
  .get("/attempts/:id", async (c) => {
    const row = await env.DB.prepare("SELECT * FROM exam_attempt WHERE id = ? AND user_id = ?")
      .bind(c.req.param("id"), c.get("user").id)
      .first<AttemptRow>();
    if (!row) throw new HttpError(404, "not_found", "That attempt doesn't exist.");
    return c.json(toAttempt(row));
  })
  .post("/writing", rateLimit, async (c) => {
    const user = c.get("user");
    const input = await parseJson(c.req.raw, writingSchema);
    const found = findPart(input.examId, input.partId);
    const prompt = found?.part.prompts.find((p) => p.id === input.promptId);
    if (!found || !prompt || found.part.kind !== "writing") {
      throw new HttpError(404, "not_found", "That task doesn't exist.");
    }
    const profile = await getProfile(env.DB, user.id);
    const day = localDay(profile.timezone);
    const giveBack = await useAllowance(env.DB, asLearner(user), "exam", day);
    try {
      const feedback = await gradeWriting({
        userId: user.id,
        ...found,
        prompt,
        text: input.text,
        language: profile.language,
      });
      const now = new Date();
      const row: AttemptRow = {
        id: crypto.randomUUID(),
        exam_id: input.examId,
        part_id: input.partId,
        prompt_id: input.promptId,
        talk_id: null,
        text: input.text,
        percent: feedback.percent,
        feedback: JSON.stringify(feedback),
        created_at: now.toISOString(),
      };
      const corrections = feedback.corrections ?? [];
      await env.DB.batch([
        env.DB.prepare(
          `INSERT INTO exam_attempt (id, user_id, exam_id, part_id, prompt_id, text, percent, feedback, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        ).bind(
          row.id,
          user.id,
          row.exam_id,
          row.part_id,
          row.prompt_id,
          row.text,
          row.percent,
          row.feedback,
          row.created_at,
        ),
        ...(await addCards(
          env.DB,
          user.id,
          corrections.map((correction) => ({
            kind: "mistake",
            front: correction.right,
            wrong: correction.wrong,
            topic: correction.topic,
            why: correction.why,
            source: `exam:${row.id}`,
          })),
          now,
        )),
        ...corrections.map((correction) => recordMistake(env.DB, user.id, correction.topic)),
        recordActivity(env.DB, user.id, day, "exam"),
      ]);
      capture("exam writing scored", user.id, {
        exam: input.examId,
        part: input.partId,
        percent: feedback.percent,
      });
      return c.json(toAttempt(row), 201);
    } catch (error) {
      await giveBack();
      throw error;
    }
  })
  .post("/outcome", rateLimit, async (c) => {
    const userId = c.get("user").id;
    const input = await parseJson(c.req.raw, outcomeSchema);
    await env.DB.prepare(
      `INSERT INTO exam_outcome (user_id, exam_id, speaking, writing, passed, created_at) VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT (user_id, exam_id) DO UPDATE SET speaking = excluded.speaking, writing = excluded.writing,
         passed = excluded.passed, created_at = excluded.created_at`,
    )
      .bind(
        userId,
        input.examId,
        input.speaking,
        input.writing,
        input.passed ? 1 : 0,
        new Date().toISOString(),
      )
      .run();
    capture("exam outcome", userId, input);
    return c.body(null, 204);
  });
