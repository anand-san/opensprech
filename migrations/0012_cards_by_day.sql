-- Cards now come back in the morning, not at the minute they were last answered. Those on their way too.
UPDATE card SET due_at = substr(due_at, 1, 10) || 'T03:00:00.000Z'
WHERE reps > 0 AND substr(due_at, 12) > '03:00:00.000Z'
  AND due_at > strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '+6 hours');
