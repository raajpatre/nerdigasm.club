BEGIN;

ALTER TABLE rj_opening_theories
    ADD COLUMN IF NOT EXISTS is_hidden boolean NOT NULL DEFAULT false,
    ADD COLUMN IF NOT EXISTS is_locked boolean NOT NULL DEFAULT false;

CREATE TABLE IF NOT EXISTS rj_theory_replies (
    id uuid PRIMARY KEY,
    theory_id uuid NOT NULL REFERENCES rj_opening_theories(id) ON DELETE CASCADE,
    reader_id uuid NOT NULL REFERENCES rj_readers(id) ON DELETE CASCADE,
    body text NOT NULL CHECK (char_length(body) BETWEEN 1 AND 4000),
    exhibits text[] NOT NULL DEFAULT '{}' CHECK (cardinality(exhibits) <= 2),
    published_at timestamptz NOT NULL DEFAULT now(),
    is_hidden boolean NOT NULL DEFAULT false
);

CREATE INDEX IF NOT EXISTS rj_theory_replies_thread_recent
    ON rj_theory_replies (theory_id, published_at DESC, id DESC);

CREATE TABLE IF NOT EXISTS rj_theory_votes (
    item_id uuid NOT NULL REFERENCES rj_opening_theories(id) ON DELETE CASCADE,
    reader_id uuid NOT NULL REFERENCES rj_readers(id) ON DELETE CASCADE,
    value smallint NOT NULL CHECK (value IN (-1, 1)),
    PRIMARY KEY (item_id, reader_id)
);

CREATE TABLE IF NOT EXISTS rj_reply_votes (
    item_id uuid NOT NULL REFERENCES rj_theory_replies(id) ON DELETE CASCADE,
    reader_id uuid NOT NULL REFERENCES rj_readers(id) ON DELETE CASCADE,
    value smallint NOT NULL CHECK (value IN (-1, 1)),
    PRIMARY KEY (item_id, reader_id)
);

CREATE TABLE IF NOT EXISTS rj_discussion_moderators (
    case_id text NOT NULL,
    reader_id uuid NOT NULL REFERENCES rj_readers(id) ON DELETE CASCADE,
    PRIMARY KEY (case_id, reader_id)
);

CREATE TABLE IF NOT EXISTS rj_discussion_reports (
    id uuid PRIMARY KEY,
    theory_id uuid NOT NULL REFERENCES rj_opening_theories(id) ON DELETE CASCADE,
    reply_id uuid REFERENCES rj_theory_replies(id) ON DELETE CASCADE,
    reporter_id uuid NOT NULL REFERENCES rj_readers(id) ON DELETE CASCADE,
    reason text NOT NULL CHECK (char_length(reason) BETWEEN 1 AND 1200),
    created_at timestamptz NOT NULL DEFAULT now(),
    resolved_at timestamptz,
    UNIQUE NULLS NOT DISTINCT (theory_id, reply_id, reporter_id)
);

CREATE INDEX IF NOT EXISTS rj_discussion_reports_open
    ON rj_discussion_reports (theory_id, created_at, id) WHERE resolved_at IS NULL;

CREATE TABLE IF NOT EXISTS rj_moderation_actions (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    case_id text NOT NULL,
    moderator_id uuid REFERENCES rj_readers(id) ON DELETE SET NULL,
    theory_id uuid NOT NULL,
    reply_id uuid,
    report_id uuid,
    action text NOT NULL CHECK (action IN ('hide', 'restore', 'lock', 'unlock', 'resolve')),
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS rj_moderation_actions_case
    ON rj_moderation_actions (case_id, id DESC);

COMMIT;
