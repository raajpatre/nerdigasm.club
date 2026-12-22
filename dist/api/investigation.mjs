import { createHash } from 'node:crypto';
import { grade } from './_grading.mjs';
import caseFile from './_questions.js';
import examineCase from './_inquiry.js';

export async function POST(request) {
  const respond = (payload, status = 200) => Response.json(payload, {
    status, headers: { 'Cache-Control': 'private, no-store' }
  });
  if (request.headers.get('content-type')?.split(';')[0] !== 'application/json') {
    return respond({ error: 'Send a case record as JSON.' }, 415);
  }
  let record;
  try {
    const body = await request.text();
    if (body.length > 64000) return respond({ error: 'This record is too long.' }, 413);
    record = JSON.parse(body);
  } catch {
    return respond({ error: 'Cannot read the record.' }, 400);
  }
  // A checksum catches changed submissions. Progress still depends on checking
  // every field on every request, not on trusting a receipt as authentication.
  const result = examineCase(caseFile, record, text => createHash('sha256').update(text).digest('hex'));
  // Only a complete, validated record can be scored. Never accept scores,
  // question text or completion flags from the player.
  if (!result.error && result.index === caseFile.prompts.length && result.question === null) {
    result.score = grade(record.entries);
  }
  return respond(result, result.error ? 422 : 200);
}
