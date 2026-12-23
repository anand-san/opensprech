/** Puts together a set of exercises for a topic. */
import { TOPIC_BY_ID, type TopicId } from "../content/topics.ts";
import { type Exercise, solution } from "../exercise.ts";
import { type Random, shuffle } from "../random.ts";
import { GENERATORS } from "./generate.ts";

export const SESSION_LENGTH = 10;

/**
 * Up to `count` different exercises. Where a topic has a generator, about half
 * come from it and half are the hand-written ones, which cover the odd cases.
 */
export function topicSession(topic: TopicId, random: Random, count = SESSION_LENGTH): Exercise[] {
  const written = shuffle(TOPIC_BY_ID.get(topic)?.exercises ?? [], random).map((exercise) =>
    exercise.type === "choice"
      ? { ...exercise, options: shuffle(exercise.options, random) }
      : exercise,
  );
  const generate = GENERATORS[topic];
  if (!generate) return written.slice(0, count);

  const chosen: Exercise[] = written.slice(0, Math.min(written.length, Math.floor(count / 2)));
  const seen = new Set(chosen.map(solution));
  for (let tries = 0; chosen.length < count && tries < count * 20; tries++) {
    const exercise = generate(random);
    const key = solution(exercise);
    if (seen.has(key)) continue;
    seen.add(key);
    chosen.push(exercise);
  }
  return shuffle(chosen, random);
}
