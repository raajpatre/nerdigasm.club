import { createHash } from 'node:crypto';
import { isIP } from 'node:net';
import { pool } from './db.mjs';

export const hosted = process.env.VERCEL === '1';
const local = !hosted && process.env.NODE_ENV !== 'production';
export const trafficReady = Boolean(pool || local);
export const privateHeaders = {
  'Cache-Control': 'private, no-store', 'Vary': 'Cookie', 'X-Robots-Tag': 'noindex, nosnippet'
};

const aiClients = /(?:^|[^a-z0-9_-])(?:ChatGPT(?:-User|-Agent)?|GPTBot|OAI-SearchBot|Claude(?:Bot|-User|-Agent|-SearchBot|-Web)?|anthropic-ai|Perplexity(?:Bot|-User)|CCBot|Bytespider|Meta-ExternalAgent|Meta-ExternalFetcher|GoogleOther)(?=$|[^a-z0-9_-])/i;
const assistantSignature = /^"?https:\/\/chatgpt\.com\/?"?$/i;
const quotas = {
  'reader-start-network': 30,
  'evidence-network': 180,
  'evidence-pass': 36,
  'registry-network': 180,
  'registry-pass': 24,
  'discussion-read-network': 240,
  'discussion-read-account': 90,
  'discussion-write-network': 120,
  'discussion-write-account': 30
};

export const readerPasses = new Map();
const localWindows = new Map();
const minute = 60000;
let sweepAfter = 0;

export function requestDigest(value) {
  return createHash('sha256').update(value).digest('hex');
}

export function protectedJson(body, status = 200, headers = {}) {
  return Response.json(body, { status, headers: { ...privateHeaders, ...headers } });
}

export function rejectDeclaredBot(request) {
  if (aiClients.test(request.headers.get('user-agent') ?? '') ||
      assistantSignature.test(request.headers.get('signature-agent')?.trim() ?? '')) {
    return protectedJson({ error: 'This part of the case is reserved for readers.' }, 403);
  }
  return null;
}

export function requestNetwork(request) {
  // Vercel sets x-vercel-forwarded-for. The loopback adapter sets its own
  // header from the socket and replaces anything sent by the browser.
  const address = (hosted ? request.headers.get('x-vercel-forwarded-for')
    : local ? request.headers.get('x-rj-client-ip') : null)
    ?.split(',')[0].trim();
  return isIP(address ?? '') ? requestDigest('network:' + address) : 'unknown-network';
}

async function sweep(now) {
  if (now < sweepAfter) return;
  sweepAfter = now + 10 * minute;
  if (pool) {
    await pool.query('DELETE FROM rj_request_windows WHERE expires_at <= now()');
    await pool.query('DELETE FROM rj_reader_passes WHERE expires_at <= now()');
    return;
  }
  for (const map of [localWindows, readerPasses]) {
    for (const [key, item] of map) if (item.expiresAt <= now) map.delete(key);
  }
}

export async function rateLimit(bucket, actor) {
  if (!trafficReady) return protectedJson({ error: 'The case service is temporarily unavailable.' }, 503);
  const now = Date.now();
  const expiresAt = (Math.floor(now / minute) + 1) * minute;
  const max = quotas[bucket];
  await sweep(now);

  if (pool) {
    const result = await pool.query(
      'INSERT INTO rj_request_windows (bucket, actor, expires_at, used) VALUES ($1, $2, $3, 1) '
        + 'ON CONFLICT (bucket, actor) DO UPDATE SET '
        + 'used = CASE WHEN rj_request_windows.expires_at < EXCLUDED.expires_at THEN 1 ELSE rj_request_windows.used + 1 END, '
        + 'expires_at = greatest(rj_request_windows.expires_at, EXCLUDED.expires_at) '
        + 'WHERE rj_request_windows.expires_at < EXCLUDED.expires_at OR rj_request_windows.used < $4 RETURNING used',
      [bucket, actor, new Date(expiresAt), max]
    );
    if (result.rowCount) return null;
  } else {
    const key = bucket + ':' + actor;
    const prior = localWindows.get(key);
    const used = prior?.expiresAt > now ? prior.used : 0;
    if (used < max) {
      localWindows.set(key, { used: used + 1, expiresAt });
      return null;
    }
  }

  return protectedJson({ error: 'Too many requests. Pause briefly and try again.' }, 429, {
    'Retry-After': String(Math.max(1, Math.ceil((expiresAt - now) / 1000)))
  });
}
