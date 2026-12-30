import { gradeAttempt, validateRecord } from '../cases/black-ledger/registry.mjs';
import { pool } from './db.mjs';

function text(value, max) {
  return typeof value === 'string' && value.length <= max;
}

export function validSave(entry, field, value) {
  if (field === 'notes') return text(value, 250000);
  if (field === 'scale') return ['90', '100', '110', '120', '130', '140'].includes(value);
  if (field === 'report') {
    if (entry.id !== 'case-001') return false;
    if (value === '') return true;
    if (!text(value, 64000)) return false;
    try {
      return !validateRecord(JSON.parse(value)).error;
    } catch {
      return false;
    }
  }
  if (field !== 'theory' || !value || Object.getPrototypeOf(value) !== Object.prototype) return false;
  const exhibits = entry.reader.exhibits.flatMap(group => group.ids);
  const isCite = id => id === '' || exhibits.includes(id);
  return Object.keys(value).length === 4 && text(value.theory, 6000) && text(value.challenge, 2400)
    && isCite(value.exhibit1) && isCite(value.exhibit2);
}

export async function readSaves(owner, caseId) {
  const { rows } = await pool.query(
    'SELECT field, value, revision FROM rj_case_saves WHERE reader_id = $1 AND case_id = $2',
    [owner, caseId]
  );
  return Object.fromEntries(rows.map(({ field, value, revision }) => [field, { value, revision }]));
}

export async function readAttempts(owner, caseId, saves) {
  const { rows } = await pool.query(
    'SELECT id, score, report, notes, filed_at AS "filedAt" FROM rj_case_attempts WHERE reader_id = $1 AND case_id = $2',
    [owner, caseId]
  );
  const savedReport = saves.report?.value;
  if (caseId === 'case-001' && savedReport) {
    const previous = gradeAttempt(JSON.parse(savedReport));
    if (previous && !rows.some(attempt => attempt.id === previous.id)) {
      rows.push({ ...previous, notes: saves.notes?.value ?? '', filedAt: null });
    }
  }
  return rows;
}

export async function recordAttempt(owner, caseId, { id, score, report }, notes, filedAt) {
  await pool.query(
    'INSERT INTO rj_case_attempts (reader_id, case_id, id, score, report, notes, filed_at) '
      + 'VALUES ($1, $2, $3, $4, $5, $6, COALESCE($7::timestamptz, now())) ON CONFLICT DO NOTHING',
    [owner, caseId, id, JSON.stringify(score), JSON.stringify(report), notes, filedAt]
  );
}

export async function writeSave(owner, caseId, field, value, revision) {
  const values = [owner, caseId, field, JSON.stringify(value)];
  const result = revision === 0
    ? await pool.query(
      'INSERT INTO rj_case_saves (reader_id, case_id, field, value) VALUES ($1, $2, $3, $4) '
        + 'ON CONFLICT DO NOTHING RETURNING revision', values
    )
    : await pool.query(
      'UPDATE rj_case_saves SET value = $4, revision = revision + 1 '
        + 'WHERE reader_id = $1 AND case_id = $2 AND field = $3 AND revision = $5 RETURNING revision',
      [...values, revision]
    );
  if (result.rowCount) return { saved: true, revision: result.rows[0].revision };
  const { rows } = await pool.query(
    'SELECT revision, value = $4::jsonb AS same FROM rj_case_saves WHERE reader_id = $1 AND case_id = $2 AND field = $3',
    values
  );
  return { saved: rows[0]?.same ?? false, revision: rows[0]?.revision ?? 0 };
}

export async function importSaves(owner, caseId, saves) {
  const { rows } = await pool.query(
    'INSERT INTO rj_case_saves (reader_id, case_id, field, value) '
      + 'SELECT $1, $2, key, value FROM jsonb_each($3) ON CONFLICT DO NOTHING RETURNING field',
    [owner, caseId, JSON.stringify(saves)]
  );
  return rows.map(row => row.field);
}
