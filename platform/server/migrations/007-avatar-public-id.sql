BEGIN;

ALTER TABLE rj_readers
    ADD COLUMN IF NOT EXISTS avatar_public_id text;

COMMIT;
