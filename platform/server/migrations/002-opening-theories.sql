BEGIN;

CREATE TABLE IF NOT EXISTS rj_opening_theories (
    id uuid PRIMARY KEY,
    reader_id uuid NOT NULL REFERENCES rj_readers(id) ON DELETE CASCADE,
    case_id text NOT NULL,
    theory text NOT NULL CHECK (char_length(theory) BETWEEN 1 AND 6000),
    exhibit_1 text NOT NULL,
    exhibit_2 text NOT NULL CHECK (exhibit_1 <> exhibit_2),
    challenge text NOT NULL CHECK (char_length(challenge) BETWEEN 1 AND 2400),
    published_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (reader_id, case_id)
);

CREATE INDEX IF NOT EXISTS rj_opening_theories_case_recent
    ON rj_opening_theories (case_id, published_at DESC, id DESC);

COMMIT;
