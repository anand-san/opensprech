-- Starts stay counted even if a guest deletes their account. Only a digest of
-- the address is needed to count repeat visits.
CREATE TABLE starts (
  kind TEXT NOT NULL,
  address TEXT NOT NULL,
  at INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE INDEX starts_time ON starts (kind, at);
CREATE INDEX starts_address ON starts (kind, address, at);
CREATE INDEX live_call_started ON live_call (started_at);
CREATE INDEX guest_age ON "user" (julianday(createdAt)) WHERE isAnonymous = 1;

-- Imports and reviews can run together. Skip a new card at the limit so the
-- rest of a review still saves. Deleting a card doesn't undo the write.
CREATE TRIGGER card_limit BEFORE INSERT ON card
WHEN (SELECT count FROM usage WHERE user_id = NEW.user_id AND kind = 'card' AND period = date('now')) >= 1000
  OR ((SELECT isAnonymous FROM "user" WHERE id = NEW.user_id) = 1
      AND EXISTS (SELECT 1 FROM card WHERE user_id = NEW.user_id LIMIT 1 OFFSET 199))
BEGIN
  SELECT RAISE(IGNORE);
END;

CREATE TRIGGER count_card AFTER INSERT ON card
BEGIN
  INSERT INTO usage (user_id, kind, period, count) VALUES (NEW.user_id, 'card', date('now'), 1)
  ON CONFLICT (user_id, kind, period) DO UPDATE SET count = count + 1;
END;

-- Check the result of a write, including simultaneous uploads and corrections.
CREATE TRIGGER turn_limit AFTER INSERT ON turn
WHEN NEW.position >= 160 OR (SELECT SUM(length(text)) FROM turn WHERE talk_id = NEW.talk_id) > 40000
BEGIN
  SELECT RAISE(ABORT, 'talk_long');
END;

CREATE TRIGGER correction_limit AFTER UPDATE OF text ON turn
WHEN length(NEW.text) > length(OLD.text)
  AND (SELECT SUM(length(text)) FROM turn WHERE talk_id = NEW.talk_id) > 40000
BEGIN
  SELECT RAISE(ABORT, 'talk_long');
END;
