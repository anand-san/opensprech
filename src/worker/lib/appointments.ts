/** The real conversation behind a rehearsal: when it is, and what belongs to it. */
import type { Appointment, ComingUp, SceneMode } from "@/shared/api.ts";
import { momentOf } from "@/shared/calendar.ts";

import { calendarPath } from "./calendar.ts";
import { HttpError } from "./errors.ts";
import { addDays, localDay } from "./learner.ts";
import type { TalkRow } from "./talks.ts";

export interface AppointmentRow {
  id: string;
  user_id: string;
  day: string | null;
  time: string | null;
  outcome: Appointment["outcome"];
  missed: string;
  answered_at: string | null;
  after_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface When {
  day: string | null;
  time: string | null;
}

/** People wait, and they talk. Only then is it over. */
const LASTS = 2 * 3600_000;
/** Longer after that, nobody is asked any more. */
const ASKED_DAYS = 14;

export function isOver({ day, time }: When, timezone: string, now = new Date()): boolean {
  if (!day) return false;
  if (!time) return day < localDay(timezone, now);
  return now.getTime() >= momentOf(day, time, timezone).getTime() + LASTS;
}

/** A time needs a day, and a day has to be still to come. */
export function whenOf(
  { day, time }: { day?: string | null | undefined; time?: string | null | undefined },
  timezone: string,
): When {
  if (!day) return { day: null, time: null };
  // One day's grace: the browser can be in another time zone than the profile
  if (day < addDays(localDay(timezone), -1)) {
    throw new HttpError(400, "day_over", "That day is over. Pick one that's still to come.");
  }
  return { day, time: time ?? null };
}

const toAppointment = async (row: AppointmentRow, timezone: string): Promise<Appointment> => ({
  id: row.id,
  day: row.day,
  time: row.time,
  over: row.outcome !== null || isOver(row, timezone),
  file: await calendarPath("appointment", row.id),
  outcome: row.outcome,
  missed: row.missed,
});

export async function loadAppointment(db: D1Database, userId: string, id: string) {
  const row = await db
    .prepare("SELECT * FROM appointment WHERE id = ? AND user_id = ?")
    .bind(id, userId)
    .first<AppointmentRow>();
  if (!row) throw new HttpError(404, "not_found", "This appointment isn't here any more.");
  return row;
}

/** They've talked about what they didn't understand there. */
const REHEARSED = `EXISTS (
  SELECT 1 FROM appointment AS later JOIN talk ON talk.appointment_id = later.id
  WHERE later.after_id = a.id
    AND (talk.status = 'done' OR EXISTS (SELECT 1 FROM turn WHERE talk_id = talk.id AND role = 'learner')))`;

/** What a conversation shows about it. null: it was no rehearsal, or from before there were dates. */
export async function appointmentOf(
  db: D1Database,
  { appointment_id: id, user_id: userId }: Pick<TalkRow, "appointment_id" | "user_id">,
): Promise<Appointment | null> {
  if (!id) return null;
  const row = await db
    .prepare(
      `SELECT a.*, COALESCE(profile.timezone, 'Europe/Berlin') AS timezone, ${REHEARSED} AS rehearsed
       FROM appointment AS a LEFT JOIN profile USING (user_id)
       WHERE a.id = ? AND a.user_id = ?`,
    )
    .bind(id, userId)
    .first<AppointmentRow & { timezone: string; rehearsed: number }>();
  return row && toAppointment(row.rehearsed ? { ...row, missed: "" } : row, row.timezone);
}

function insert(
  db: D1Database,
  userId: string,
  id: string,
  { day, time }: When,
  after: string | null = null,
) {
  const now = new Date().toISOString();
  return db
    .prepare(
      `INSERT INTO appointment (id, user_id, day, time, after_id, created_at, updated_at)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?6)`,
    )
    .bind(id, userId, day, time, after, now);
}

/** Talking to them once more about what wasn't understood. */
export function appointmentAfter(db: D1Database, userId: string, after: string) {
  const id = crypto.randomUUID();
  return { id, writes: [insert(db, userId, id, { day: null, time: null }, after)] };
}

/** What they wrote about it, and the last rehearsal, for the scene that comes of it. */
export async function missedIn(db: D1Database, userId: string, id: string) {
  const { missed } = await loadAppointment(db, userId, id);
  const talk = await db
    .prepare(
      "SELECT * FROM talk WHERE appointment_id = ? AND user_id = ? ORDER BY started_at DESC LIMIT 1",
    )
    .bind(id, userId)
    .first<TalkRow>();
  if (!missed || !talk) throw new HttpError(404, "not_found", "There's nothing to rehearse here.");
  return { missed, talk };
}

/** How it went. Returns whether that's news. */
export async function saveOutcome(
  db: D1Database,
  userId: string,
  id: string,
  input: { outcome: NonNullable<Appointment["outcome"]>; missed?: string | undefined },
  timezone: string,
): Promise<boolean> {
  const before = await loadAppointment(db, userId, id);
  const { outcome, missed = before.missed } = input;
  const now = new Date().toISOString();
  const moved = () =>
    new HttpError(409, "moved", "This appointment has changed. Reload the page to see when it is.");
  // Another tab has moved it, or taken the date away
  if (!before.day || before.day > localDay(timezone)) throw moved();
  const [saved] = await db.batch([
    db
      .prepare(
        `UPDATE appointment SET outcome = ?, missed = ?, answered_at = COALESCE(answered_at, ?), updated_at = ?
         WHERE id = ? AND user_id = ? AND updated_at = ?`,
      )
      .bind(outcome, missed, now, now, id, userId, before.updated_at),
    // An earlier rehearsal was about something else
    ...(missed && missed !== before.missed
      ? [
          db
            .prepare(
              "UPDATE appointment SET after_id = NULL WHERE after_id = ? AND user_id = ? AND changes() = 1",
            )
            .bind(id, userId),
        ]
      : []),
  ]);
  if (!saved!.meta.changes) throw moved();
  return before.outcome !== outcome;
}

/** Which one a new rehearsal belongs to, and what has to be written down for that. */
export async function appointmentFor(
  db: D1Database,
  userId: string,
  when: When,
  /** The rehearsal it repeats. */
  before?: TalkRow,
): Promise<{ id: string; writes: D1PreparedStatement[] }> {
  const id = crypto.randomUUID();
  const known = before?.appointment_id;
  if (known) {
    const { outcome } = await loadAppointment(db, userId, known);
    // After it has happened, rehearsing again is for the next one
    return outcome ? { id, writes: [insert(db, userId, id, when)] } : { id: known, writes: [] };
  }
  return {
    id,
    writes: [
      insert(db, userId, id, when),
      ...(before
        ? [
            db
              .prepare(
                "UPDATE talk SET appointment_id = ? WHERE id = ? AND user_id = ? AND appointment_id IS NULL",
              )
              .bind(id, before.id, userId),
          ]
        : []),
    ],
  };
}

/** Sets, changes or removes the date. Whatever was said about how it went is out of date then. */
export async function setWhen(db: D1Database, talk: TalkRow, { day, time }: When) {
  const now = new Date().toISOString();
  if (!talk.appointment_id) {
    const id = crypto.randomUUID();
    // Two tabs can do this at once. The second finds the first one's
    await db.batch([
      db
        .prepare(
          `INSERT INTO appointment (id, user_id, created_at, updated_at)
           SELECT ?1, user_id, ?3, ?3 FROM talk WHERE id = ?2 AND appointment_id IS NULL`,
        )
        .bind(id, talk.id, now),
      db
        .prepare("UPDATE talk SET appointment_id = ? WHERE id = ? AND appointment_id IS NULL")
        .bind(id, talk.id),
    ]);
    talk.appointment_id = await db
      .prepare("SELECT appointment_id FROM talk WHERE id = ?")
      .bind(talk.id)
      .first<string>("appointment_id");
    // Deleted in the meantime, in another tab
    if (!talk.appointment_id) throw new HttpError(404, "not_found", "That rehearsal is gone.");
  }
  await db
    .prepare(
      `UPDATE appointment SET day = ?, time = ?, outcome = NULL, missed = '', answered_at = NULL, updated_at = ?
       WHERE id = ? AND user_id = ?`,
    )
    .bind(day, time, now, talk.appointment_id, talk.user_id)
    .run();
  const saved = await appointmentOf(db, talk);
  if (!saved) throw new HttpError(404, "not_found", "This appointment isn't here any more.");
  return saved;
}

/**
 * Runs with the deletion of a conversation. With the last one nothing says any more
 * what the appointment is about, so it goes too, and so do rehearsals nobody spoke in.
 */
export const forgetAppointment = (db: D1Database, userId: string, id: string) => [
  db
    .prepare(
      `DELETE FROM talk WHERE appointment_id = ?1 AND user_id = ?2 AND status = 'empty'
       AND NOT EXISTS (SELECT 1 FROM talk WHERE appointment_id = ?1 AND status != 'empty')`,
    )
    .bind(id, userId),
  db
    .prepare(
      `DELETE FROM appointment WHERE id = ?1 AND user_id = ?2
       AND NOT EXISTS (SELECT 1 FROM talk WHERE appointment_id = ?1)`,
    )
    .bind(id, userId),
];

/** With what there is to open for it. */
const WITH_TALKS = `SELECT a.*, t.id AS talk_id, t.title, json_extract(t.scene, '$.mode') AS mode,
         CASE WHEN t.status != 'active' THEN 'over'
           WHEN EXISTS (SELECT 1 FROM turn WHERE talk_id = t.id AND role = 'learner') THEN 'begun'
           ELSE 'fresh' END AS talk,
         (SELECT id FROM talk WHERE appointment_id = a.id AND status = 'done' AND review IS NOT NULL
          ORDER BY started_at DESC LIMIT 1) AS sheet_id
       FROM appointment AS a JOIN talk AS t ON t.id =
         (SELECT id FROM talk WHERE appointment_id = a.id ORDER BY started_at DESC LIMIT 1)`;

/** What Today shows: today's and later ones, the next one first, then those we'd ask about. */
export function comingUp(db: D1Database, userId: string, day: string) {
  return db
    .prepare(
      `${WITH_TALKS}
       WHERE a.user_id = ? AND a.day >= ? AND (a.outcome IS NULL OR a.missed != '' AND NOT ${REHEARSED})
       ORDER BY a.day < ?, a.day, COALESCE(a.time, '~') LIMIT 20`,
    )
    .bind(userId, addDays(day, -ASKED_DAYS), day);
}

export type ComingUpRow = AppointmentRow & {
  talk_id: string;
  talk: ComingUp["talk"];
  title: string;
  mode: SceneMode;
  sheet_id: string | null;
};

export const toComingUp = async (row: ComingUpRow, timezone: string): Promise<ComingUp> => ({
  ...(await toAppointment(row, timezone)),
  title: row.title,
  mode: row.mode,
  talkId: row.talk_id,
  talk: row.talk,
  sheetId: row.sheet_id,
});

export async function loadComingUp(
  db: D1Database,
  userId: string,
  id: string,
  timezone: string,
): Promise<ComingUp> {
  const row = await db
    .prepare(`${WITH_TALKS} WHERE a.user_id = ? AND a.id = ?`)
    .bind(userId, id)
    .first<ComingUpRow>();
  if (!row) throw new HttpError(404, "not_found", "This appointment isn't here any more.");
  return toComingUp(row, timezone);
}
