BEGIN;

ALTER TABLE rj_readers
    ADD COLUMN IF NOT EXISTS google_name text,
    ADD COLUMN IF NOT EXISTS email text,
    ADD COLUMN IF NOT EXISTS birth_date date,
    ADD COLUMN IF NOT EXISTS bio text NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS avatar_version bigint;

COMMIT;
