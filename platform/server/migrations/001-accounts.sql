BEGIN;

CREATE TABLE IF NOT EXISTS rj_readers (
    id uuid PRIMARY KEY,
    google_subject text NOT NULL UNIQUE,
    display_name text NOT NULL
);

CREATE TABLE IF NOT EXISTS rj_sign_ins (
    browser_key text PRIMARY KEY,
    state text NOT NULL,
    nonce text NOT NULL,
    verifier text NOT NULL,
    destination text NOT NULL,
    expires_at timestamptz NOT NULL
);

CREATE TABLE IF NOT EXISTS rj_sessions (
    token_key text PRIMARY KEY,
    reader_id uuid NOT NULL REFERENCES rj_readers(id) ON DELETE CASCADE,
    expires_at timestamptz NOT NULL
);

CREATE TABLE IF NOT EXISTS rj_case_saves (
    reader_id uuid NOT NULL REFERENCES rj_readers(id) ON DELETE CASCADE,
    case_id text NOT NULL,
    field text NOT NULL CHECK (field IN ('notes', 'report', 'theory', 'scale')),
    value jsonb NOT NULL,
    revision integer NOT NULL DEFAULT 1 CHECK (revision > 0),
    PRIMARY KEY (reader_id, case_id, field)
);

COMMIT;
