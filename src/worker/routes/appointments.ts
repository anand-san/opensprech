/**
 * The real conversations people rehearse for.
 *
 * GET /api/appointments/:id
 * PUT /api/appointments   when it is, for the rehearsal it belongs to; day null: no date
 * PUT /api/appointments/:id/outcome   how it went, and what they didn't understand there
 */
import { env } from "cloudflare:workers";
import { Hono } from "hono";

import { appointmentSchema, wentSchema } from "@/shared/schemas.ts";

import { loadComingUp, saveOutcome, setWhen, whenOf } from "../lib/appointments.ts";
import { HttpError, parseJson } from "../lib/errors.ts";
import { getProfile } from "../lib/learner.ts";
import { capture } from "../lib/posthog.ts";
import { loadTalk } from "../lib/talks.ts";
import { rateLimit, requireUser } from "../middleware.ts";
import type { AuthedEnv } from "../types.ts";

export const appointmentRoutes = new Hono<AuthedEnv>()
  .use(requireUser)
  .get("/:id", async (c) => {
    const userId = c.get("user").id;
    const { timezone } = await getProfile(env.DB, userId);
    return c.json(await loadComingUp(env.DB, userId, c.req.param("id"), timezone));
  })
  .put("/", rateLimit, async (c) => {
    const userId = c.get("user").id;
    const { talkId, ...input } = await parseJson(c.req.raw, appointmentSchema);
    const talk = await loadTalk(env.DB, userId, talkId);
    if (talk.kind !== "rehearsal") {
      throw new HttpError(404, "not_found", "Only your own rehearsals have a date.");
    }
    const { timezone } = await getProfile(env.DB, userId);
    return c.json(await setWhen(env.DB, talk, whenOf(input, timezone)));
  })
  .put("/:id/outcome", rateLimit, async (c) => {
    const userId = c.get("user").id;
    const input = await parseJson(c.req.raw, wentSchema);
    const { timezone } = await getProfile(env.DB, userId);
    const news = await saveOutcome(env.DB, userId, c.req.param("id"), input, timezone);
    if (news) capture("real conversation", userId, { outcome: input.outcome });
    return c.body(null, 204);
  });
