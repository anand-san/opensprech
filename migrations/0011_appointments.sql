-- The real conversations people rehearse for: when they are, and how they went.
-- What they're about is in the rehearsals that belong to them.
CREATE TABLE appointment (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES "user" (id) ON DELETE CASCADE,
  -- On the learner's own clock. Both can be missing
  day TEXT,
  time TEXT,
  -- Once it has happened: 'german', 'partly' or 'english'
  outcome TEXT,
  -- What they didn't understand there, in their own words
  missed TEXT NOT NULL DEFAULT '',
  answered_at TEXT,
  -- The one before, when this one's rehearsal is about what was missed there
  after_id TEXT REFERENCES appointment (id) ON DELETE SET NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX appointment_user ON appointment (user_id, day);
CREATE INDEX appointment_after ON appointment (after_id);

-- Every rehearsal of the same conversation shares one.
ALTER TABLE talk ADD COLUMN appointment_id TEXT REFERENCES appointment (id) ON DELETE SET NULL;
CREATE INDEX talk_appointment ON talk (appointment_id, started_at);
