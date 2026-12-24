/**
 * Files for people's own calendars. The links come with what they belong to
 * (`file` in Appointment), and work without a session: see lib/calendar.ts.
 *
 * GET /api/calendar/appointment/:id.ics?until&key   a real conversation, on its day
 * GET /api/calendar/next/:id.ics?until&key&day&time what happened next, when they like
 */
import { env } from "cloudflare:workers";
import { Hono } from "hono";

import { appointmentEvent, calendarFile, nextEvent } from "@/shared/calendar.ts";
import { reminderSchema } from "@/shared/schemas.ts";

import { mayOpen } from "../lib/calendar.ts";
import { HttpError } from "../lib/errors.ts";
import { nextOf } from "../lib/sequels.ts";
import type { TalkRow } from "../lib/talks.ts";
import { rateLimit } from "../middleware.ts";
import type { AppEnv } from "../types.ts";

const FILE = {
  "content-type": "text/calendar; charset=utf-8",
  // Not "attachment": an iPhone would put it away under Files instead of asking which calendar
  "content-disposition": 'inline; filename="opensprech.ics"',
  "cache-control": "private, no-store",
};

/** Goes up with every change, and is never negative, whatever the clocks say. */
const secondsFrom = (start: string, end: number) =>
  Math.max(0, Math.floor((end - Date.parse(start)) / 1000));

const gone = () =>
  new HttpError(404, "not_found", "This link has run out. Open OpenSprech and tap it there again.");

export const calendarRoutes = new Hono<AppEnv>()
  .get("/appointment/:file{[\\w-]+\\.ics}", rateLimit, async (c) => {
    const id = c.req.param("file").slice(0, -4);
    if (!(await mayOpen("appointment", id, c.req.query()))) throw gone();
    const row = await env.DB.prepare(
      `SELECT day, time, a.updated_at, a.created_at, COALESCE(timezone, 'Europe/Berlin') AS timezone,
         (SELECT title FROM talk WHERE appointment_id = a.id ORDER BY started_at DESC LIMIT 1) AS title
       FROM appointment AS a LEFT JOIN profile USING (user_id) WHERE a.id = ?`,
    )
      .bind(id)
      .first<{
        day: string | null;
        time: string | null;
        updated_at: string;
        created_at: string;
        timezone: string;
        title: string | null;
      }>();
    if (!row?.day || !row.title) throw gone();
    const { origin } = new URL(c.req.url);
    return c.body(
      calendarFile({
        ...appointmentEvent(
          { id, title: row.title, day: row.day, time: row.time },
          row.timezone,
          origin,
        ),
        uid: `${id}@opensprech`,
        sequence: secondsFrom(row.created_at, Date.parse(row.updated_at)),
      }),
      200,
      FILE,
    );
  })
  .get("/next/:file{[\\w-]+\\.ics}", rateLimit, async (c) => {
    const id = c.req.param("file").slice(0, -4);
    if (!(await mayOpen("next", id, c.req.query()))) throw gone();
    const when = reminderSchema.safeParse(c.req.query());
    if (!when.success) throw new HttpError(400, "invalid_day", "Pick a day first.");
    const row = await env.DB.prepare(
      `SELECT talk.*, COALESCE(timezone, 'Europe/Berlin') AS timezone
       FROM talk LEFT JOIN profile USING (user_id) WHERE talk.id = ?`,
    )
      .bind(id)
      .first<TalkRow & { timezone: string }>();
    const next = row && (await nextOf(row));
    if (!next) throw gone();
    const { origin } = new URL(c.req.url);
    return c.body(
      calendarFile({
        ...nextEvent({ ...next, ...when.data }, row.timezone, origin),
        uid: `next-${id}@opensprech`,
        sequence: secondsFrom(row.started_at, Date.now()),
      }),
      200,
      FILE,
    );
  });
