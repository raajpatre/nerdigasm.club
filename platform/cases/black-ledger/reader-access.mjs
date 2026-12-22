import { activeCase } from '../../catalogue.mjs';
import { readerPass } from '../../server/reader-pass.mjs';
import { protectedJson, rateLimit, rejectDeclaredBot, requestNetwork } from '../../server/traffic.mjs';

export const caseId = 'case-001';

export function readerUnavailable(error) {
  console.error('Black Ledger reader request failed', error.code ?? error.name);
  return protectedJson({ error: 'The case service is temporarily unavailable.' }, 503);
}

export function readerGuard(request) {
  if (!activeCase(caseId)) return protectedJson({ error: 'Case not found.' }, 404);
  return rejectDeclaredBot(request);
}

export function sameReaderOrigin(request) {
  return request.headers.get('origin') === new URL(request.url).origin;
}

export async function requireReaderPass(request, bucket) {
  const blocked = readerGuard(request) ?? await rateLimit(bucket + '-network', requestNetwork(request));
  if (blocked) return blocked;
  const pass = await readerPass(request, caseId);
  if (!pass) return protectedJson({ error: 'Open the casebook to start or renew your reader session.' }, 401);
  return rateLimit(bucket + '-pass', pass.key);
}
