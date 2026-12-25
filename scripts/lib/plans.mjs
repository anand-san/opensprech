/**
 * Does a learning plan help? People who made one, what they did with it, and people without one next to
 * them. Counts only, and never what a plan is for: that can say something about somebody's health.
 */

/** Conversations in which the learner said something, as in five.mjs. */
const SPOKEN = `SELECT user_id, started_at FROM talk
  WHERE EXISTS (SELECT 1 FROM turn WHERE talk_id = talk.id AND role = 'learner')`;

/** `since`: an ISO time. Plans that were made after it. */
export function plansSql(since) {
  return `WITH spoken AS (${SPOKEN}),
planned AS (
  SELECT p.round, p.felt,
    (SELECT MIN(started_at) FROM spoken s WHERE s.user_id = p.user_id AND s.started_at >= p.made_at) AS first,
    p.user_id
  FROM learning_plan p WHERE p.made_at > '${since}'),
others AS (
  SELECT user_id, MIN(started_at) AS first FROM spoken
  WHERE user_id NOT IN (SELECT user_id FROM learning_plan)
  GROUP BY user_id HAVING first > '${since}'),
again AS (
  SELECT x.user_id FROM (SELECT user_id, first FROM planned UNION ALL SELECT user_id, first FROM others) x
  WHERE EXISTS (SELECT 1 FROM spoken s WHERE s.user_id = x.user_id AND s.started_at > x.first
    AND julianday(s.started_at) - julianday(x.first) <= 7))
SELECT
  (SELECT COUNT(*) FROM planned) AS made,
  (SELECT COUNT(*) FROM planned WHERE first IS NOT NULL) AS talked,
  (SELECT COUNT(*) FROM planned WHERE user_id IN (SELECT user_id FROM again)) AS again,
  (SELECT COUNT(*) FROM planned WHERE round > 1) AS further,
  (SELECT COUNT(*) FROM planned WHERE felt = 'easy') AS easy,
  (SELECT COUNT(*) FROM planned WHERE felt = 'right') AS fits,
  (SELECT COUNT(*) FROM planned WHERE felt = 'hard') AS hard,
  (SELECT COUNT(*) FROM others) AS others,
  (SELECT COUNT(*) FROM others WHERE user_id IN (SELECT user_id FROM again)) AS othersAgain`;
}

/** The row in words, one line each. */
export function plansLines(row) {
  return [
    ["Made one", String(row.made)],
    ["  had a conversation after that", `${row.talked} of ${row.made}`],
    ["  and a second one within 7 days", `${row.again} of ${row.talked}`],
    ["  went on to the next three", `${row.further} of ${row.made}`],
    ["  too easy, about right, too hard", `${row.easy}, ${row.fits}, ${row.hard}`],
    ["Without a plan: a second one within 7 days", `${row.othersAgain} of ${row.others}`],
  ];
}
