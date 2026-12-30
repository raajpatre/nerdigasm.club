BEGIN;

CREATE TABLE IF NOT EXISTS rj_case_attempts (
    reader_id uuid NOT NULL REFERENCES rj_readers(id) ON DELETE CASCADE,
    case_id text NOT NULL,
    id text NOT NULL,
    score jsonb NOT NULL,
    report jsonb NOT NULL,
    notes text NOT NULL,
    filed_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (reader_id, case_id, id)
);

COMMIT;
