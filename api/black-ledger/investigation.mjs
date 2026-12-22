import { consultRegistry } from '../../platform/cases/black-ledger/registry.mjs';
import { readerUnavailable, requireReaderPass, sameReaderOrigin } from '../../platform/cases/black-ledger/reader-access.mjs';
import { protectedJson } from '../../platform/server/traffic.mjs';

export async function POST(request) {
  if (!sameReaderOrigin(request)) return protectedJson({ error: 'File the report from the casebook.' }, 403);
  try {
    const denied = await requireReaderPass(request, 'registry');
    return denied ?? await consultRegistry(request);
  } catch (error) {
    return readerUnavailable(error);
  }
}
