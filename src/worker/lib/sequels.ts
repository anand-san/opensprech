/** Meeting somebody again: which conversations go on, and what the other person remembers. */
import type { Next, Person, Review } from "@/shared/api.ts";

import { SEQUELS, type SequelText } from "../content/sequels.ts";
import { calendarPath } from "./calendar.ts";
import { byGender } from "./people.ts";
import type { Scene } from "./scenes.ts";
import type { TalkRow } from "./talks.ts";

type Finished = Pick<TalkRow, "id" | "scene_id" | "status" | "scene" | "person" | "review">;

/** Texts name the person and use the right word for a man or a woman. */
function fill(text: string, person: Person, polite: boolean): string {
  const woman = person.gender === "female";
  const called = (title: string) =>
    polite ? `${title} ${person.name.split(" ").at(-1)}` : person.name;
  return byGender(text, person)
    .replaceAll("{name}", called(woman ? "Frau" : "Herr"))
    .replaceAll("{namen}", called(woman ? "Frau" : "Herrn"));
}

function branchOf(row: Finished): { id: string; text: SequelText } | null {
  const sequel = row.scene_id === null ? undefined : SEQUELS[row.scene_id];
  if (!sequel || row.status !== "done" || !row.review) return null;
  const review = JSON.parse(row.review) as Review;
  if (review.care) return null;
  const branch = review.outcome === "reached" ? "done" : "open";
  return { id: `${row.scene_id}/${branch}`, text: sequel[branch] };
}

/** The scene that follows, with the same person. */
export function sequelScene(row: Finished): Scene | null {
  const next = branchOf(row);
  if (!next) return null;
  const first = JSON.parse(row.scene) as Scene;
  const person = JSON.parse(row.person) as Person;
  const say = (text: string) => fill(text, person, first.register === "Sie");
  const { text } = next;
  return {
    ...first,
    id: next.id,
    mode: text.mode,
    title: say(text.title),
    summary: say(text.teaser),
    place: say(text.place),
    goal: say(text.goal),
    complication: say(text.complication),
    learnerSituation: say(text.learnerSituation),
    mission: say(text.mission),
    keyVocab: text.vocab.map(([de]) => de),
    glosses: Object.fromEntries(text.vocab),
    ...(text.bye && { bye: text.bye }),
    after: row.id,
  };
}

/** What the review and Today say about it. */
export async function nextOf(row: Finished): Promise<Next | null> {
  const scene = sequelScene(row);
  if (!scene) return null;
  return {
    talkId: row.id,
    title: scene.title,
    teaser: scene.summary,
    mode: scene.mode,
    motif: scene.motif,
    person: JSON.parse(row.person) as Person,
    file: await calendarPath("next", row.id),
  };
}

/** The last conversation somebody could go on with, unless they already have. */
export function openSequel(db: D1Database, userId: string, since: string) {
  return db
    .prepare(
      `SELECT id, scene_id, status, scene, person, review FROM talk
       WHERE user_id = ?1 AND status = 'done' AND started_at > ?2 AND scene_id IN (SELECT value FROM json_each(?3))
         AND NOT EXISTS (
           SELECT 1 FROM talk AS later
           WHERE later.user_id = ?1 AND later.scene_id IN (talk.scene_id || '/done', talk.scene_id || '/open')
             AND (later.status = 'done' OR EXISTS (SELECT 1 FROM turn WHERE talk_id = later.id AND role = 'learner'))
         )
       ORDER BY started_at DESC LIMIT 1`,
    )
    .bind(userId, since, JSON.stringify(Object.keys(SEQUELS)));
}

/** What was said the last time. Gone when the learner has deleted that conversation. */
export async function saidBefore(db: D1Database, userId: string, scene: Scene): Promise<string> {
  if (scene.recap) return scene.recap;
  if (!scene.after) return "";
  const { results } = await db
    .prepare(
      `SELECT role, text FROM turn WHERE talk_id = (SELECT id FROM talk WHERE id = ? AND user_id = ?)
       ORDER BY position DESC LIMIT 24`,
    )
    .bind(scene.after, userId)
    .all<{ role: "learner" | "partner"; text: string }>();
  return results
    .toReversed()
    .map(
      ({ role, text }) => `${role === "learner" ? "Dein Gegenüber" : "Du"}: ${text.slice(0, 300)}`,
    )
    .join("\n");
}
