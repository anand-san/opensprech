import type { Turn } from "./api.ts";
import { plain, words } from "./german/text.ts";

/** Match the learner word count in measure() and the minimum in finish(). */
export function canReview(turns: Turn[]): boolean {
  let count = 0;
  for (const turn of turns) {
    if (turn.role === "learner") count += words(plain(turn.text)).length;
    if (count >= 3) return true;
  }
  return false;
}
