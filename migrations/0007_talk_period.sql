-- A talk can end in a different week or on a different plan.
ALTER TABLE talk ADD COLUMN usage_period TEXT;

-- Older talks only recorded the UTC start time.
UPDATE talk SET usage_period = (
  SELECT period FROM usage
  WHERE usage.user_id = talk.user_id
    AND usage.kind = CASE WHEN talk.kind = 'exam' THEN 'exam' ELSE 'talk' END
    AND (period = 'guest' OR period = date(talk.started_at)
      OR period = substr(talk.started_at, 1, 7)
      OR period = 'w' || date(talk.started_at, '-6 days', 'weekday 1'))
  ORDER BY rowid DESC LIMIT 1
) WHERE status = 'active';
