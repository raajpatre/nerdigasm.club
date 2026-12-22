import { randomBytes } from 'node:crypto';
import { pool } from './db.mjs';
import { hosted, readerPasses, requestDigest } from './traffic.mjs';

const age = 7 * 86400;

function cookieName(request, caseId) {
  const secure = hosted || new URL(request.url).protocol === 'https:';
  return { secure, name: (secure ? '__Host-' : '') + 'rj_reader_' + caseId };
}

export async function readerPass(request, caseId) {
  const { name } = cookieName(request, caseId);
  const cookie = request.headers.get('cookie')?.split(';').map(part => part.trim())
    .find(part => part.startsWith(name + '='))?.slice(name.length + 1);
  if (!/^[A-Za-z0-9_-]{43}$/.test(cookie ?? '')) return null;
  const key = requestDigest(cookie);
  if (pool) {
    const { rows: [row] } = await pool.query(
      'SELECT case_number AS number FROM rj_reader_passes WHERE token_key = $1 AND case_id = $2 AND expires_at > now()',
      [key, caseId]
    );
    return row ? { key, number: row.number } : null;
  }
  const pass = readerPasses.get(key);
  return pass?.caseId === caseId && pass.expiresAt > Date.now() ? { key, number: pass.number } : null;
}

export async function issueReaderPass(request, caseId) {
  const token = randomBytes(32).toString('base64url');
  const key = requestDigest(token);
  const number = randomBytes(5).toString('hex').toUpperCase();
  const expiresAt = Date.now() + age * 1000;
  if (pool) {
    await pool.query('INSERT INTO rj_reader_passes VALUES ($1, $2, $3, $4)', [key, caseId, number, new Date(expiresAt)]);
  } else readerPasses.set(key, { caseId, number, expiresAt });

  const { secure, name } = cookieName(request, caseId);
  const cookie = name + '=' + token + '; Path=/; HttpOnly; SameSite=Lax; Max-Age=' + age + (secure ? '; Secure' : '');
  return { key, number, cookie };
}
