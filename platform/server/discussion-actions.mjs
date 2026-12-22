import { randomUUID } from 'node:crypto';
import { discussionAccess } from './discussion.mjs';
import { moderate } from './moderation.mjs';
import { pool } from './db.mjs';

const denied = { status: 403, error: 'Publish your theory to unlock this case’s discussion.' };
const missing = { status: 404, error: 'Discussion item not found.' };

async function reply(db, readerId, threadId, { requestId, body, exhibits }) {
  const { rows } = await db.query(
    'INSERT INTO rj_theory_replies (id, theory_id, reader_id, body, exhibits) VALUES ($1, $2, $3, $4, $5) '
      + 'ON CONFLICT DO NOTHING RETURNING id',
    [requestId, threadId, readerId, body, exhibits]
  );
  if (rows.length) return { status: 201, replyId: rows[0].id };
  const existing = await db.query(
    'SELECT id FROM rj_theory_replies WHERE id = $1 AND theory_id = $2 AND reader_id = $3 AND NOT is_hidden',
    [requestId, threadId, readerId]
  );
  return existing.rowCount ? { status: 200, replyId: requestId } : { status: 409, error: 'This reply could not be added.' };
}

async function vote(db, readerId, threadId, target, { replyId, value }) {
  if (target.reader_id === readerId) return { status: 403, error: 'You can’t vote on your own post.' };
  const table = replyId ? 'rj_reply_votes' : 'rj_theory_votes';
  const id = replyId ?? threadId;
  if (value === 0) {
    await db.query('DELETE FROM ' + table + ' WHERE item_id = $1 AND reader_id = $2', [id, readerId]);
  } else {
    await db.query(
      'INSERT INTO ' + table + ' (item_id, reader_id, value) VALUES ($1, $2, $3) '
        + 'ON CONFLICT (item_id, reader_id) DO UPDATE SET value = excluded.value',
      [id, readerId, value]
    );
  }
  const { rows: [totals] } = await db.query(
    'SELECT coalesce(sum(value), 0)::integer AS score FROM ' + table + ' WHERE item_id = $1', [id]
  );
  return { status: 200, score: totals.score, vote: value };
}

async function report(db, readerId, { threadId, replyId, reason }) {
  const result = await db.query(
    'INSERT INTO rj_discussion_reports (id, theory_id, reply_id, reporter_id, reason) VALUES ($1, $2, $3, $4, $5) '
      + 'ON CONFLICT DO NOTHING RETURNING id',
    [randomUUID(), threadId, replyId, readerId, reason]
  );
  return { status: result.rowCount ? 201 : 200, reported: true };
}

async function act(db, readerId, caseId, data) {
  const { action, threadId, replyId } = data;
  if (!(await discussionAccess(readerId, caseId, db))) return denied;
  if (action === 'moderate') {
    const permission = await db.query(
      'SELECT 1 FROM rj_discussion_moderators WHERE case_id = $1 AND reader_id = $2 FOR SHARE',
      [caseId, readerId]
    );
    if (!permission.rowCount) return { status: 403, error: 'Moderator access required.' };
  }

  // Every write holds the same thread lock, including a moderator hiding a
  // reply. A concurrent vote or reply sees the state left by the earlier write.
  const { rows: [thread] } = await db.query(
    'SELECT id, reader_id, is_hidden, is_locked FROM rj_opening_theories WHERE case_id = $1 AND id = $2 FOR UPDATE',
    [caseId, threadId]
  );
  if (!thread || (thread.is_hidden && action !== 'moderate')) return missing;
  let target = thread;
  if (replyId) {
    const { rows: [child] } = await db.query(
      'SELECT id, reader_id, is_hidden FROM rj_theory_replies WHERE theory_id = $1 AND id = $2',
      [threadId, replyId]
    );
    if (!child || (child.is_hidden && action !== 'moderate')) return missing;
    target = child;
  }

  if (action === 'moderate') return moderate(db, readerId, caseId, data);
  if (action === 'report') return report(db, readerId, data);
  if (thread.is_locked) return { status: 409, error: 'This thread is locked.' };
  if (action === 'reply') return reply(db, readerId, threadId, data);
  return vote(db, readerId, threadId, target, data);
}

export async function actOnDiscussion(readerId, caseId, data) {
  const db = await pool.connect();
  try {
    await db.query('BEGIN');
    const result = await act(db, readerId, caseId, data);
    await db.query('COMMIT');
    return result;
  } catch (error) {
    await db.query('ROLLBACK');
    throw error;
  } finally {
    db.release();
  }
}
