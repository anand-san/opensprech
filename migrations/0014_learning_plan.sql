-- What's coming up for them, and the three conversations picked for it.
CREATE TABLE learning_plan (
  user_id TEXT PRIMARY KEY REFERENCES "user" (id) ON DELETE CASCADE,
  need TEXT NOT NULL,
  ease TEXT NOT NULL,               -- fine, freeze, english
  real_day TEXT,                    -- when the real one is
  shift INTEGER NOT NULL DEFAULT 0, -- scenes easier (-2) or harder (1) than their level
  felt TEXT,                        -- easy, right, hard: the last answer
  felt_round INTEGER NOT NULL DEFAULT 0,
  round INTEGER NOT NULL DEFAULT 1,
  focus TEXT NOT NULL,              -- a drill topic
  focus_why TEXT NOT NULL,          -- mistakes, check, need
  steps TEXT NOT NULL,              -- JSON: [{ slot, kind, id }]
  since TEXT NOT NULL,              -- conversations from here on count
  made_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
