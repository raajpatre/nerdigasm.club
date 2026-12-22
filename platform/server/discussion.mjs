import { randomUUID } from 'node:crypto';
import { pool } from './db.mjs';

const pageSize = 24;
const columns = 'p.id, p.theory, p.exhibit_1 AS "exhibit1", p.exhibit_2 AS "exhibit2", '
  + 'p.challenge, p.published_at AS "publishedAt", r.display_name AS author, p.is_locked AS locked';
const openingSelect = 'SELECT ' + columns + ', ' + voteColumns()
  + ' FROM rj_opening_theories p JOIN rj_readers r ON r.id = p.reader_id '
  + voteJoin('rj_theory_votes') + ' WHERE p.case_id = $1 AND NOT p.is_hidden';
const replySelect = 'SELECT p.id, p.body, p.exhibits, p.published_at AS "publishedAt", r.display_name AS author, '
  + voteColumns() + ' FROM rj_theory_replies p JOIN rj_readers r ON r.id = p.reader_id '
  + 'JOIN rj_opening_theories t ON t.id = p.theory_id '
  + voteJoin('rj_reply_votes') + ' WHERE p.theory_id = $1 AND NOT p.is_hidden AND NOT t.is_hidden';

function voteColumns() {
  return 'votes.score, votes.vote, p.reader_id <> $2 AS "canVote"';
}

function voteJoin(table) {
  return 'LEFT JOIN LATERAL (SELECT COALESCE(sum(v.value), 0)::integer AS score, '
    + 'COALESCE(max(v.value) FILTER (WHERE v.reader_id = $2), 0)::integer AS vote '
    + 'FROM ' + table + ' v WHERE v.item_id = p.id) votes ON true';
}

export function validDiscussionText(value, max) {
  return typeof value === 'string' && value.trim().length > 0
    && value.length <= max && !value.includes('\0') && value.isWellFormed();
}

export function validExhibits(entry, ids) {
  const exhibits = entry.reader.exhibits.flatMap(group => group.ids);
  return ids.every(id => exhibits.includes(id)) && new Set(ids).size === ids.length;
}

export function validOpening(entry, { theory, exhibit1, exhibit2, challenge }) {
  return validDiscussionText(theory, 6000) && validDiscussionText(challenge, 2400)
    && validExhibits(entry, [exhibit1, exhibit2]);
}

export async function discussionAccess(readerId, caseId, db = pool) {
  const { rows } = await db.query(
    'SELECT id, is_hidden AS hidden, EXISTS (SELECT 1 FROM rj_discussion_moderators m '
      + 'WHERE m.reader_id = $1 AND m.case_id = $2) AS moderator '
      + 'FROM rj_opening_theories WHERE reader_id = $1 AND case_id = $2',
    [readerId, caseId]
  );
  return rows[0] ?? null;
}

export async function publishOpening(readerId, caseId, { theory, exhibit1, exhibit2, challenge }) {
  // Membership is the opening theory row itself, so publication and access are atomic.
  const { rows } = await pool.query(
    'INSERT INTO rj_opening_theories (id, reader_id, case_id, theory, exhibit_1, exhibit_2, challenge) '
      + 'VALUES ($1, $2, $3, $4, $5, $6, $7) '
      + 'ON CONFLICT (reader_id, case_id) DO NOTHING RETURNING id',
    [randomUUID(), readerId, caseId, theory, exhibit1, exhibit2, challenge]
  );
  if (rows.length) return { thread: rows[0].id, published: true };
  return { thread: (await discussionAccess(readerId, caseId))?.id ?? null, published: false };
}

async function pageOf(select, scope, readerId, after, sort) {
  const keys = sort === 'top' ? 'score, "publishedAt", id' : '"publishedAt", id';
  const order = sort === 'top' ? 'score DESC, "publishedAt" DESC, id DESC' : '"publishedAt" DESC, id DESC';
  const { rows } = await pool.query(
    'WITH visible AS (' + select + ') SELECT * FROM visible '
      + 'WHERE $3::uuid IS NULL OR (' + keys + ') < (SELECT ' + keys + ' FROM visible WHERE id = $3) '
      + 'ORDER BY ' + order + ' LIMIT $4',
    [scope, readerId, after ?? null, pageSize + 1]
  );
  const items = rows.slice(0, pageSize);
  return { items, after: rows.length > pageSize ? items.at(-1).id : null };
}

export async function readDiscussion(readerId, caseId, { thread, after, accessOnly, sort } = {}) {
  const access = await discussionAccess(readerId, caseId);
  if (!access) return null;
  const ownThread = access.hidden ? null : access.id;
  if (accessOnly) return { ownThread, ...(access.hidden && { published: true }) };
  const viewer = { accountId: readerId, moderator: access.moderator };
  if (thread) {
    const { rows: [post] } = await pool.query(openingSelect + ' AND p.id = $3', [caseId, readerId, thread]);
    if (!post) return { ownThread, post: null };
    const replies = await pageOf(replySelect, thread, readerId, after, sort ?? 'new');
    return { ownThread, viewer, post, replies: replies.items, after: replies.after };
  }

  const theories = await pageOf(openingSelect, caseId, readerId, after, sort ?? 'top');
  return { ownThread, viewer, posts: theories.items, after: theories.after };
}
