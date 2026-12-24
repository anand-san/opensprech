/**
 * The five numbers that say whether this works. People, not percentages: below
 * a hundred of them a percentage is noise. One SELECT with one row, and nothing
 * in it but counts and a price.
 */
import { PLANS } from "../../src/shared/plans.ts";

/** Conversations in which the learner said something. Opening one to look doesn't count. */
const SPOKEN = `SELECT id, user_id, started_at,
    ROW_NUMBER() OVER (PARTITION BY user_id ORDER BY started_at) AS nth,
    MIN(started_at) OVER (PARTITION BY user_id) AS first
  FROM talk WHERE EXISTS (SELECT 1 FROM turn WHERE talk_id = talk.id AND role = 'learner')`;

/** Less than a minute left is used up: no call starts for that (SHORTEST in live.ts). */
const USED_UP = (PLANS.free.liveMinutes - 1) * 60;

/** `since`: an ISO time. The cost is always for the last seven days. */
export function fiveSql(since, now = new Date()) {
  const week = new Date(now.getTime() - 7 * 86_400_000).toISOString();
  const month = now.toISOString().slice(0, 7);
  return `WITH spoken AS (${SPOKEN})
SELECT
  (SELECT COUNT(*) FROM spoken WHERE nth = 1 AND started_at > '${since}') AS spoke,
  (SELECT COUNT(*) FROM talk WHERE status = 'done' AND started_at > '${since}') AS reviewed,
  (SELECT COUNT(*) FROM talk WHERE started_at > '${since}'
    AND json_array_length(review, '$.dismissed') > 0) AS dismissed,
  (SELECT COUNT(*) FROM talk WHERE started_at > '${since}'
    AND json_array_length(review, '$.misheard') > 0) AS misheard,
  (SELECT COUNT(*) FROM spoken WHERE nth = 2 AND started_at > '${since}'
    AND julianday(started_at) - julianday(first) <= 7) AS again,
  (SELECT COALESCE(SUM(cost), 0) FROM live_call WHERE started_at > '${week}') AS cost,
  (SELECT COUNT(*) FROM (
    SELECT user_id FROM spoken WHERE started_at > '${week}'
    UNION SELECT user_id FROM activity WHERE day > date('${week}'))) AS active,
  (SELECT COUNT(*) FROM billing
    WHERE plan <> 'free' AND status IN ('active', 'trialing')) AS paying,
  (SELECT COUNT(*) FROM (
    SELECT l.user_id FROM live_call l
      JOIN "user" u ON u.id = l.user_id AND COALESCE(u.isAnonymous, 0) = 0
      LEFT JOIN billing b ON b.user_id = l.user_id
      LEFT JOIN profile p ON p.user_id = l.user_id
    WHERE l.period = '${month}' AND COALESCE(b.plan, 'free') = 'free' AND p.live_minutes IS NULL
    GROUP BY l.user_id HAVING SUM(l.seconds) > ${USED_UP})) AS emptied`;
}

const people = (n) => (n === 1 ? "1 person" : `${n} people`);

/** The row in words, one line each. */
export function fiveLines(row) {
  const each = row.active
    ? `$${(row.cost / row.active).toFixed(2)} ($${row.cost.toFixed(2)} for ${people(row.active)})`
    : "nobody was here";
  return [
    ["1. Said a first sentence", people(row.spoke)],
    ["2. Conversations with an 'I didn't say that'", `${row.dismissed} of ${row.reviewed}`],
    ["   with something we took for misheard", `${row.misheard} of ${row.reviewed}`],
    ["3. Had a second one within 7 days", people(row.again)],
    ["4. Live cost per active person, last 7 days", each],
    ["5. Pay", people(row.paying)],
    ["   used up this month's free minutes", people(row.emptied)],
  ];
}
