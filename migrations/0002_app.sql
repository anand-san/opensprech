-- The app's own tables. Migrations run in file name order, once each, on the
-- first request after a deploy (src/worker/lib/migrations.ts). Never edit a
-- migration that has shipped: add a new file instead.

-- Each user's plan, mirrored from Polar (src/worker/lib/billing.ts).
CREATE TABLE billing (
  user_id TEXT PRIMARY KEY REFERENCES "user" (id) ON DELETE CASCADE,
  plan TEXT NOT NULL DEFAULT 'free',
  status TEXT,
  subscription_id TEXT,
  current_period_end TEXT,
  cancel_at_period_end INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL
);

-- What the learner told us about themselves.
CREATE TABLE profile (
  user_id TEXT PRIMARY KEY REFERENCES "user" (id) ON DELETE CASCADE,
  level TEXT NOT NULL DEFAULT 'A2',
  goal TEXT NOT NULL DEFAULT 'life',
  language TEXT NOT NULL DEFAULT 'en',
  pace TEXT NOT NULL DEFAULT 'patient',
  timezone TEXT NOT NULL DEFAULT 'Europe/Berlin',
  exam_id TEXT,
  exam_date TEXT,
  onboarded_at TEXT,
  updated_at TEXT NOT NULL
);

-- Everything that comes back for review: words, phrases and the learner's own mistakes.
CREATE TABLE card (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES "user" (id) ON DELETE CASCADE,
  kind TEXT NOT NULL,
  -- Normalized German, so the same word is never added twice
  key TEXT NOT NULL,
  front TEXT NOT NULL,
  back TEXT NOT NULL DEFAULT '',
  example TEXT NOT NULL DEFAULT '',
  -- Mistakes only: what was said, the grammar topic, and why it was wrong
  wrong TEXT,
  topic TEXT,
  why TEXT,
  source TEXT NOT NULL DEFAULT 'own',
  -- The scheduler's own state (ts-fsrs), as JSON
  memory TEXT NOT NULL,
  due_at TEXT NOT NULL,
  reps INTEGER NOT NULL DEFAULT 0,
  lapses INTEGER NOT NULL DEFAULT 0,
  stability REAL NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);
CREATE UNIQUE INDEX card_unique ON card (user_id, kind, key);
CREATE INDEX card_due ON card (user_id, due_at);

-- One conversation: a scene, a rehearsal of a real one, or an exam part.
CREATE TABLE talk (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES "user" (id) ON DELETE CASCADE,
  kind TEXT NOT NULL,
  scene_id TEXT,
  title TEXT NOT NULL,
  -- The scene and the character as they were played, as JSON
  scene TEXT NOT NULL,
  person TEXT NOT NULL,
  pace TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active',
  review TEXT,
  metrics TEXT,
  started_at TEXT NOT NULL,
  ended_at TEXT
);
CREATE INDEX talk_user_started ON talk (user_id, started_at DESC);

CREATE TABLE turn (
  id TEXT PRIMARY KEY,
  talk_id TEXT NOT NULL REFERENCES talk (id) ON DELETE CASCADE,
  position INTEGER NOT NULL,
  role TEXT NOT NULL,
  text TEXT NOT NULL,
  -- Learner turns: how long they spoke and how long they thought first
  seconds REAL,
  thinking REAL
);
CREATE UNIQUE INDEX turn_position ON turn (talk_id, position);

CREATE TABLE exam_attempt (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES "user" (id) ON DELETE CASCADE,
  exam_id TEXT NOT NULL,
  part_id TEXT NOT NULL,
  prompt_id TEXT NOT NULL,
  talk_id TEXT REFERENCES talk (id) ON DELETE SET NULL,
  -- Writing only: the learner's text
  text TEXT,
  percent INTEGER NOT NULL,
  feedback TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX exam_attempt_user ON exam_attempt (user_id, exam_id, created_at DESC);

-- What really happened, to check our estimates against.
CREATE TABLE exam_outcome (
  user_id TEXT NOT NULL REFERENCES "user" (id) ON DELETE CASCADE,
  exam_id TEXT NOT NULL,
  speaking INTEGER,
  writing INTEGER,
  passed INTEGER NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (user_id, exam_id)
);

CREATE TABLE letter (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES "user" (id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  sender TEXT NOT NULL DEFAULT '',
  text TEXT NOT NULL,
  analysis TEXT NOT NULL,
  deadline TEXT,
  done_at TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX letter_user_created ON letter (user_id, created_at DESC);

-- What was done on which day, in the learner's own time zone.
CREATE TABLE activity (
  user_id TEXT NOT NULL REFERENCES "user" (id) ON DELETE CASCADE,
  day TEXT NOT NULL,
  kind TEXT NOT NULL,
  count INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, day, kind)
);

CREATE TABLE topic_progress (
  user_id TEXT NOT NULL REFERENCES "user" (id) ON DELETE CASCADE,
  topic TEXT NOT NULL,
  correct INTEGER NOT NULL DEFAULT 0,
  wrong INTEGER NOT NULL DEFAULT 0,
  -- Mistakes made while speaking or writing freely
  mistakes INTEGER NOT NULL DEFAULT 0,
  -- 0 to 1, recent answers count most
  strength REAL NOT NULL DEFAULT 0,
  practiced_at TEXT,
  PRIMARY KEY (user_id, topic)
);

-- What a plan limits, counted per period.
CREATE TABLE usage (
  user_id TEXT NOT NULL REFERENCES "user" (id) ON DELETE CASCADE,
  kind TEXT NOT NULL,
  period TEXT NOT NULL,
  count INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, kind, period)
);
