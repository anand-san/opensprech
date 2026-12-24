-- What the browser called this answer when it sent it. Sent again because the reply
-- got lost on the way, it isn't written down twice.
ALTER TABLE turn ADD COLUMN sent_id TEXT;
CREATE UNIQUE INDEX turn_sent ON turn (talk_id, sent_id);
