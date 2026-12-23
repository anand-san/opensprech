-- The words from the learner's cards that a conversation was built around, as
-- JSON: [{ id, de, meaning, used }]. `used` is null until the talk is over.
ALTER TABLE talk ADD COLUMN words TEXT NOT NULL DEFAULT '[]';
