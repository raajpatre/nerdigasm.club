import { createHash, randomBytes, randomUUID } from 'node:crypto';
import * as oidc from 'openid-client';
import { deskAccountPath, safeReturnPath } from '../routes.mjs';
import { pool } from './db.mjs';

const googleIssuer = new URL('https://accounts.google.com');
const { GOOGLE_CLIENT_ID: clientId, GOOGLE_CLIENT_SECRET: clientSecret, AUTH_ORIGIN, SITE_ORIGIN } = process.env;
const base = AUTH_ORIGIN || SITE_ORIGIN;
const origin = base ? URL.parse(base) : null;
const secure = origin?.protocol === 'https:';
const loopback = origin?.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(origin.hostname);
export const authEnabled = Boolean(pool && clientId && clientSecret && (secure || loopback)
  && !origin.username && !origin.password);

const cookies = {
  session: (secure ? '__Host-' : '') + 'rj_session',
  signIn: (secure ? '__Host-' : '') + 'rj_google'
};
const signInAge = 10 * 60;
const sessionAge = 30 * 86400;
const token = () => randomBytes(32).toString('base64url');
const key = value => createHash('sha256').update(value).digest('hex');

let discovery;
function provider() {
  discovery ??= oidc.discovery(googleIssuer, clientId, clientSecret).then(config => {
    oidc.enableNonRepudiationChecks(config);
    return config;
  }).catch(error => {
    discovery = null;
    throw error;
  });
  return discovery;
}

function cookie(name, value, age) {
  return name + '=' + value + '; Path=/; HttpOnly; SameSite=Lax; Max-Age=' + age + (secure ? '; Secure' : '');
}

function readCookie(request, name) {
  const parts = request.headers.get('Cookie')?.split(';') ?? [];
  const value = parts.map(part => part.trim()).find(part => part.startsWith(name + '='))?.slice(name.length + 1);
  return /^[A-Za-z0-9_-]{43}$/.test(value ?? '') ? value : null;
}

export function json(body, status = 200, headers = {}) {
  return Response.json(body, { status, headers: {
    'Cache-Control': 'private, no-store', 'Vary': 'Cookie', ...headers
  } });
}

export function sameOrigin(request) {
  return request.headers.get('Origin') === origin?.origin;
}

function callbackUrl() {
  return new URL('/api/auth/callback/google', origin);
}

export async function beginSignIn(next) {
  const config = await provider();
  const browser = token();
  const state = oidc.randomState();
  const nonce = oidc.randomNonce();
  const verifier = oidc.randomPKCECodeVerifier();
  const challenge = await oidc.calculatePKCECodeChallenge(verifier);
  const url = oidc.buildAuthorizationUrl(config, {
    response_type: 'code', scope: 'openid profile email', redirect_uri: callbackUrl().href,
    state, nonce, code_challenge: challenge, code_challenge_method: 'S256'
  });
  await pool.query('DELETE FROM rj_sign_ins WHERE expires_at <= now()');
  await pool.query(
    'INSERT INTO rj_sign_ins VALUES ($1, $2, $3, $4, $5, now() + make_interval(secs => $6))',
    [key(browser), state, nonce, verifier, safeReturnPath(next, origin.origin), signInAge]
  );
  return json({ url: url.href }, 200, { 'Set-Cookie': cookie(cookies.signIn, browser, signInAge) });
}

export async function currentReader(request) {
  const session = readCookie(request, cookies.session);
  if (!session) return null;
  const result = await pool.query(
    'SELECT r.id, r.display_name AS name FROM rj_sessions s JOIN rj_readers r ON r.id = s.reader_id '
      + 'WHERE s.token_key = $1 AND s.expires_at > now()',
    [key(session)]
  );
  return result.rows[0] ?? null;
}

export async function signOut(request) {
  const session = readCookie(request, cookies.session);
  if (session) await pool.query('DELETE FROM rj_sessions WHERE token_key = $1', [key(session)]);
  return json({}, 200, { 'Set-Cookie': cookie(cookies.session, '', 0) });
}

export async function finishSignIn(request) {
  if (!authEnabled) return json({ error: 'Google sign-in is unavailable.' }, 503);

  let back = new URL('/account', origin);
  const headers = new Headers({
    'Cache-Control': 'private, no-store', 'Referrer-Policy': 'no-referrer'
  });
  headers.append('Set-Cookie', cookie(cookies.signIn, '', 0));
  const browser = readCookie(request, cookies.signIn);
  const url = callbackUrl();
  url.search = new URL(request.url).search;
  const state = url.searchParams.get('state');

  try {
    if (!browser || !state) throw new Error('Missing sign-in state');
    const { rows: [flow] } = await pool.query(
      'DELETE FROM rj_sign_ins WHERE browser_key = $1 AND state = $2 AND expires_at > now() RETURNING *',
      [key(browser), state]
    );
    if (!flow) throw new Error('Sign-in expired');
    if (flow.destination === deskAccountPath) back = new URL(deskAccountPath, origin);
    else back.searchParams.set('next', flow.destination);
    const config = await provider();
    const verified = await oidc.authorizationCodeGrant(config, url, {
      expectedState: flow.state, expectedNonce: flow.nonce, pkceCodeVerifier: flow.verifier
    });
    const claims = verified.claims();
    const subject = claims?.sub;
    if (typeof subject !== 'string' || !subject) throw new Error('Missing Google identity');
    const name = typeof claims.name === 'string' ? claims.name.trim().slice(0, 120) || null : null;
    const email = claims.email_verified === true && typeof claims.email === 'string' ? claims.email : null;
    const id = randomUUID();
    const { rows: [reader] } = await pool.query(
      'INSERT INTO rj_readers (id, google_subject, display_name, google_name, email) VALUES ($1, $2, $3, $4, $5) '
        + 'ON CONFLICT (google_subject) DO UPDATE SET '
        + 'google_name = COALESCE(EXCLUDED.google_name, rj_readers.google_name), email = EXCLUDED.email RETURNING id',
      [id, subject, 'Detective ' + id.slice(0, 8), name, email]
    );
    const session = token();
    await pool.query('DELETE FROM rj_sessions WHERE expires_at <= now()');
    const previousSession = readCookie(request, cookies.session);
    await pool.query(
      'WITH revoked AS (DELETE FROM rj_sessions WHERE token_key = $4) '
        + 'INSERT INTO rj_sessions VALUES ($1, $2, now() + make_interval(secs => $3))',
      [key(session), reader.id, sessionAge, previousSession ? key(previousSession) : null]
    );
    headers.append('Set-Cookie', cookie(cookies.session, session, sessionAge));
  } catch {
    back.searchParams.set('error', 'sign-in');
  }
  headers.set('Location', back.href);
  return new Response(null, { status: 303, headers });
}
