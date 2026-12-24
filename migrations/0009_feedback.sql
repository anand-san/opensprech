-- What people tell us: whether a review helped, or anything else. It goes with the account.
CREATE TABLE feedback (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES "user" (id) ON DELETE CASCADE,
  talk_id TEXT UNIQUE REFERENCES talk (id) ON DELETE CASCADE,
  helped INTEGER,
  text TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);
CREATE INDEX feedback_user ON feedback (user_id);
CREATE INDEX feedback_created ON feedback (created_at DESC);
