BEGIN;

CREATE TABLE IF NOT EXISTS rj_reader_passes (
    token_key text PRIMARY KEY,
    case_id text NOT NULL,
    case_number text NOT NULL,
    expires_at timestamptz NOT NULL
);

CREATE INDEX IF NOT EXISTS rj_reader_passes_expiry ON rj_reader_passes (expires_at);

CREATE TABLE IF NOT EXISTS rj_request_windows (
    bucket text NOT NULL,
    actor text NOT NULL,
    expires_at timestamptz NOT NULL,
    used integer NOT NULL CHECK (used > 0),
    PRIMARY KEY (bucket, actor)
);

CREATE INDEX IF NOT EXISTS rj_request_windows_expiry ON rj_request_windows (expires_at);

COMMIT;
