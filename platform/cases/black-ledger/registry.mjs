import { createHash } from 'node:crypto';
import examineCase from '../../../dist/api/_inquiry.js';
import caseFile from '../../../dist/api/_questions.js';
import { grade } from '../../../dist/api/_grading.mjs';
import { protectedJson } from '../../server/traffic.mjs';

function fingerprint(text) {
  return createHash('sha256').update(text).digest('hex');
}

export function validateRecord(record) {
  return examineCase(caseFile, record, fingerprint);
}

export function gradeAttempt(record, result = validateRecord(record)) {
  if (result.error || result.index !== caseFile.prompts.length || result.question !== null) return null;
  const entries = record.entries.map(({ answer, cites, reason, challenge, reply }) => ({
    answer, cites, reason, reply,
    challenge: { exhibit: challenge.exhibit, prompt: challenge.prompt, receipt: challenge.receipt }
  }));
  return {
    id: fingerprint(JSON.stringify([record.number, entries.map(entry => [entry.challenge.receipt, entry.reply])])),
    score: grade(entries),
    report: { number: record.number, entries }
  };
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
  const attempt = gradeAttempt(record, result);
  if (attempt) Object.assign(result, { attemptId: attempt.id, score: attempt.score });
  return respond(result, result.error ? 422 : 200);
}
