import { pool } from './db.mjs';

export async function readModeration(caseId) {
  const [reports, managed, actions] = await Promise.all([
    pool.query(
      'SELECT q.id AS "reportId", t.id AS "threadId", q.reply_id AS "replyId", q.reason, '
        + 'q.created_at AS "createdAt", reporter.display_name AS reporter, '
        + 'coalesce(p.body, t.theory) AS body, coalesce(p.is_hidden, t.is_hidden) AS hidden, t.is_locked AS locked '
        + 'FROM rj_discussion_reports q JOIN rj_opening_theories t ON t.id = q.theory_id '
        + 'JOIN rj_readers reporter ON reporter.id = q.reporter_id '
        + 'LEFT JOIN rj_theory_replies p ON p.id = q.reply_id '
        + 'WHERE t.case_id = $1 AND q.resolved_at IS NULL ORDER BY q.created_at, q.id LIMIT 40',
      [caseId]
    ),
    pool.query(
      'SELECT t.id AS "threadId", null::uuid AS "replyId", left(t.theory, 300) AS body, '
        + 't.is_hidden AS hidden, t.is_locked AS locked FROM rj_opening_theories t '
        + 'WHERE t.case_id = $1 AND (t.is_hidden OR t.is_locked) '
        + 'UNION ALL SELECT t.id, p.id, left(p.body, 300), p.is_hidden, t.is_locked '
        + 'FROM rj_theory_replies p JOIN rj_opening_theories t ON t.id = p.theory_id '
        + 'WHERE t.case_id = $1 AND p.is_hidden ORDER BY "threadId", "replyId" NULLS FIRST',
      [caseId]
    ),
    pool.query(
      'SELECT a.action, a.theory_id AS "threadId", a.reply_id AS "replyId", a.created_at AS "createdAt", '
        + 'r.display_name AS moderator FROM rj_moderation_actions a '
        + 'LEFT JOIN rj_readers r ON r.id = a.moderator_id WHERE a.case_id = $1 ORDER BY a.id DESC LIMIT 40',
      [caseId]
    )
  ]);
  return { reports: reports.rows, managed: managed.rows, actions: actions.rows };
}

export async function moderate(db, readerId, caseId, { threadId, replyId, reportId, command }) {
  let changed;
  if (command === 'resolve') {
    const report = await db.query(
      'SELECT resolved_at FROM rj_discussion_reports WHERE id = $1 AND theory_id = $2 AND reply_id IS NOT DISTINCT FROM $3',
      [reportId, threadId, replyId]
    );
    if (!report.rowCount) return { status: 404, error: 'Report not found.' };
    if (report.rows[0].resolved_at) return { status: 200, changed: false };
    changed = await db.query('UPDATE rj_discussion_reports SET resolved_at = now() WHERE id = $1', [reportId]);
  } else if (command === 'lock' || command === 'unlock') {
    changed = await db.query(
      'UPDATE rj_opening_theories SET is_locked = $2 WHERE id = $1 AND is_locked IS DISTINCT FROM $2',
      [threadId, command === 'lock']
    );
  } else {
    const table = replyId ? 'rj_theory_replies' : 'rj_opening_theories';
    changed = await db.query(
      'UPDATE ' + table + ' SET is_hidden = $2 WHERE id = $1 AND is_hidden IS DISTINCT FROM $2',
      [replyId ?? threadId, command === 'hide']
    );
  }

  if (changed.rowCount) {
    await db.query('INSERT INTO rj_moderation_actions (case_id, moderator_id, theory_id, reply_id, report_id, action) '
      + 'VALUES ($1, $2, $3, $4, $5, $6)', [caseId, readerId, threadId, replyId, reportId ?? null, command]);
  }
  return { status: 200, changed: Boolean(changed.rowCount) };
}
