-- The required level column has a default even when the learner hasn't chosen one.
ALTER TABLE profile ADD COLUMN level_known INTEGER NOT NULL DEFAULT 1;
