/** Reading and writing conversations. */
import type {
  ExamFeedback,
  Metrics,
  Pace,
  Person,
  Review,
  Talk,
  TalkKind,
  TalkWord,
  TalkStatus,
  Turn,
} from "@/shared/api.ts";

import { gotRight } from "@/shared/german/corrected.ts";

import { appointmentOf } from "./appointments.ts";
import { HttpError } from "./errors.ts";
import type { TimedTurn } from "./review.ts";
import { briefingOf, type Scene, SCENE_BY_ID } from "./scenes.ts";
import { nextOf } from "./sequels.ts";

export interface TalkRow {
  id: string;
  user_id: string;
  kind: TalkKind;
  scene_id: string | null;
  title: string;
  scene: string;
  person: string;
  pace: Pace;
  status: TalkStatus;
  review: string | null;
  metrics: string | null;
  words: string;
  appointment_id: string | null;
  started_at: string;
  ended_at: string | null;
}

export async function loadTalk(db: D1Database, userId: string, id: string): Promise<TalkRow> {
  const row = await db
    .prepare("SELECT * FROM talk WHERE id = ? AND user_id = ?")
    .bind(id, userId)
    .first<TalkRow>();
  if (!row) throw new HttpError(404, "not_found", "That conversation doesn't exist.");
  return row;
}

export async function loadTurns(db: D1Database, talkId: string): Promise<TimedTurn[]> {
  const { results } = await db
    .prepare(
      "SELECT position, role, text, seconds, thinking FROM turn WHERE talk_id = ? ORDER BY position",
    )
    .bind(talkId)
    .all<TimedTurn>();
  return results;
}

/** What an answer the browser sent before was written down as. null: it never got here. */
export const sentBefore = (db: D1Database, talkId: string, sentId: string) =>
  db
    .prepare("SELECT text FROM turn WHERE talk_id = ? AND sent_id = ?")
    .bind(talkId, sentId)
    .first<string>("text");

/** Its position. null: the same answer, sent twice, is there already. */
export async function saveTurn(
  db: D1Database,
  talkId: string,
  turn: {
    role: Turn["role"];
    text: string;
    seconds?: number | null;
    thinking?: number | null;
    sentId?: string | null;
  },
): Promise<number | null> {
  const saved = await db
    .prepare(
      `INSERT INTO turn (id, talk_id, position, role, text, seconds, thinking, sent_id)
       SELECT ?1, ?2, COALESCE(MAX(position), -1) + 1, ?3, ?4, ?5, ?6, ?7 FROM turn WHERE talk_id = ?2
       ON CONFLICT (talk_id, sent_id) DO NOTHING
       RETURNING position`,
    )
    .bind(
      crypto.randomUUID(),
      talkId,
      turn.role,
      turn.text,
      turn.seconds ?? null,
      turn.thinking ?? null,
      turn.sentId ?? null,
    )
    .first<{ position: number }>();
  return saved && saved.position;
}

/**
 * Two requests can be answering the same words, when the browser lost the first
 * and asked again. What the learner got to see stays, and that's the later one.
 */
export async function saveReply(
  db: D1Database,
  talkId: string,
  reply: { position: number; text: string; askedAgain: boolean },
) {
  await db
    .prepare(
      `INSERT INTO turn (id, talk_id, position, role, text) VALUES (?1, ?2, ?3, 'partner', ?4)
       ON CONFLICT (talk_id, position) DO UPDATE SET text = excluded.text
       WHERE turn.role = 'partner' AND ?5`,
    )
    .bind(crypto.randomUUID(), talkId, reply.position, reply.text, reply.askedAgain ? 1 : 0)
    .run();
}

/** What the browser heard on a live call. Sent again, a turn replaces its earlier version. */
export async function saveLiveTurns(db: D1Database, talkId: string, turns: TimedTurn[]) {
  await db.batch(
    turns.map((turn) =>
      db
        .prepare(
          `INSERT INTO turn (id, talk_id, position, role, text, seconds, thinking) VALUES (?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT (talk_id, position) DO UPDATE SET
             text = excluded.text, seconds = excluded.seconds, thinking = excluded.thinking
           WHERE turn.role = excluded.role`,
        )
        .bind(
          crypto.randomUUID(),
          talkId,
          turn.position,
          turn.role,
          turn.text,
          turn.seconds,
          turn.thinking,
        ),
    ),
  );
}

export async function toTalk(
  db: D1Database,
  row: TalkRow,
  turns: Turn[],
  /** Minutes the next live call may last (lib/live.ts). */
  live: number | null = null,
): Promise<Talk> {
  const attempt =
    row.kind === "exam" && row.status === "done"
      ? await db
          .prepare("SELECT feedback FROM exam_attempt WHERE talk_id = ? AND user_id = ?")
          .bind(row.id, row.user_id)
          .first<{ feedback: string }>()
      : null;
  const scene = JSON.parse(row.scene) as Scene;
  return {
    id: row.id,
    kind: row.kind,
    status: row.status,
    // The second part of a story isn't in the list of scenes
    sceneId: row.scene_id !== null && SCENE_BY_ID.has(row.scene_id) ? row.scene_id : null,
    briefing: briefingOf(scene),
    person: JSON.parse(row.person) as Person,
    pace: row.pace,
    startedAt: row.started_at,
    endedAt: row.ended_at,
    turns: turns.map(({ position, role, text }) => ({ position, role, text })),
    review: row.review ? (JSON.parse(row.review) as Review) : null,
    metrics: row.metrics ? (JSON.parse(row.metrics) as Metrics) : null,
    exam: attempt ? (JSON.parse(attempt.feedback) as ExamFeedback) : null,
    words: JSON.parse(row.words) as TalkWord[],
    live,
    next: await nextOf(row),
    after: scene.after ?? null,
    appointment: await appointmentOf(db, row),
    gotRight: await gotRightIn(db, row, turns),
  };
}

/** How many conversations back a mistake is still remembered. */
const LOOK_BACK = 20;

async function gotRightIn(db: D1Database, row: TalkRow, turns: Turn[]) {
  if (row.status !== "done" || !row.review) return null;
  const { results } = await db
    .prepare(
      `SELECT started_at AS at, json_extract(review, '$.corrections') AS corrections FROM talk
       WHERE user_id = ? AND started_at < ? AND status = 'done' AND review IS NOT NULL
       ORDER BY started_at DESC LIMIT ?`,
    )
    .bind(row.user_id, row.started_at, LOOK_BACK)
    .all<{ at: string; corrections: string | null }>();
  return gotRight(
    turns.filter((turn) => turn.role === "learner").map((turn) => turn.text),
    JSON.parse(row.review) as Review,
    results.map(({ at, corrections }) => ({ at, corrections: JSON.parse(corrections ?? "[]") })),
  );
}
