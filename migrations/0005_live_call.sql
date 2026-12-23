-- Live calls. Each one costs money by the second, so this is what the budgets
-- count. Nothing that was said is in here. When the account or the conversation
-- is deleted the seconds stay: they were spent.
CREATE TABLE live_call (
  id TEXT PRIMARY KEY,
  user_id TEXT REFERENCES "user" (id) ON DELETE SET NULL,
  talk_id TEXT REFERENCES talk (id) ON DELETE SET NULL,
  guest INTEGER NOT NULL DEFAULT 0,
  -- The learner's month (YYYY-MM), or 'guest'
  period TEXT NOT NULL,
  started_at TEXT NOT NULL,
  -- What was set aside for it; its real length once it's settled
  seconds INTEGER NOT NULL,
  -- In US dollars, as Vapi billed it
  cost REAL,
  vapi_id TEXT,
  -- When its length was written down and Vapi's copy of it deleted
  settled_at TEXT
);
CREATE INDEX live_call_user ON live_call (user_id, period);
CREATE INDEX live_call_open ON live_call (settled_at, started_at);

-- Minutes of live calls a month for one account, when it should get more (or
-- fewer) than its plan gives. Set by hand.
ALTER TABLE profile ADD COLUMN live_minutes INTEGER;
