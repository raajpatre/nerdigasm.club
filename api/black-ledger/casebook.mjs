import { readFile } from 'node:fs/promises';
import { casebookMarkup } from '../../platform/cases/black-ledger/reader.mjs';
import { caseId, readerGuard, readerUnavailable, requireReaderPass, sameReaderOrigin } from '../../platform/cases/black-ledger/reader-access.mjs';
import { issueReaderPass, readerPass } from '../../platform/server/reader-pass.mjs';
import { privateHeaders, protectedJson, rateLimit, requestNetwork } from '../../platform/server/traffic.mjs';

const artwork = new Map([
  ['portraits', new URL('../../dist/assets/portraits.webp', import.meta.url)],
  ['plates', new URL('../../dist/assets/plates.webp', import.meta.url)]
]);

export async function POST(request) {
  const blocked = readerGuard(request);
  if (blocked) return blocked;
  if (!sameReaderOrigin(request)) return protectedJson({ error: 'Open the reader from the case page.' }, 403);

  try {
    const network = requestNetwork(request);
    const limit = await rateLimit('evidence-network', network);
    if (limit) return limit;

    let pass = await readerPass(request, caseId);
    if (!pass) {
      const startLimit = await rateLimit('reader-start-network', network);
      if (startLimit) return startLimit;
      pass = await issueReaderPass(request, caseId);
    }
    const passLimit = await rateLimit('evidence-pass', pass.key);
    if (passLimit) return passLimit;

    return protectedJson({ markup: casebookMarkup(), caseNumber: pass.number }, 200,
      pass.cookie ? { 'Set-Cookie': pass.cookie } : {});
  } catch (error) {
    return readerUnavailable(error);
  }
}

export async function GET(request) {
  const art = artwork.get(new URL(request.url).searchParams.get('art'));
  if (!art) return protectedJson({ error: 'Evidence asset not found.' }, 404);
  try {
    const denied = await requireReaderPass(request, 'evidence');
    if (denied) return denied;
    return new Response(await readFile(art), { headers: { ...privateHeaders, 'Content-Type': 'image/webp' } });
  } catch (error) {
    return readerUnavailable(error);
  }
}
