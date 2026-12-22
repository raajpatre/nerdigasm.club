import { createHash } from 'node:crypto';
import examineCase from '../../../dist/api/_inquiry.js';
import caseFile from '../../../dist/api/_questions.js';
import { protectedJson } from '../../server/traffic.mjs';

export function validateRecord(record) {
  return examineCase(caseFile, record, text => createHash('sha256').update(text).digest('hex'));
}

export async function consultRegistry(request) {
  const respond = protectedJson;

  const type = request.headers.get('content-type')?.split(';')[0].trim().toLowerCase();
  if (type !== 'application/json') return respond({ error: 'Send a case record as JSON.' }, 415);

  let record;
  try {
    const body = await request.text();
    if (body.length > 64000) return respond({ error: 'This record is too long.' }, 413);
    record = JSON.parse(body);
  } catch {
    return respond({ error: 'Cannot read the record.' }, 400);
  }

  // Keep the legacy receipt format so an existing hosted report can reopen.
  const result = validateRecord(record);
  return respond(result, result.error ? 422 : 200);
}
