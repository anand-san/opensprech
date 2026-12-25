-- Guests at one address can't use up the live minutes of all others. A keyed
-- hash, as in `starts`, and only kept for a day.
ALTER TABLE live_call ADD COLUMN address TEXT;

-- What everybody together did in a day, without who.
CREATE TABLE day_total (
  kind TEXT NOT NULL,
  day TEXT NOT NULL,
  count INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (kind, day)
);
