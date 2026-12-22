import assert from 'node:assert/strict';
import { generateKeyPairSync, randomUUID, sign } from 'node:crypto';
import test from 'node:test';
import { calculatePKCECodeChallenge } from 'openid-client';

const database = process.env.RJ_TEST_DATABASE_URL;

test('Google account handoff, second-device saves, and owner isolation', { skip: !database }, async t => {
  const origin = 'http://127.0.0.1:4321';
  const issuer = 'https://accounts.google.com';
  const clientId = 'rj-test-client';
  process.env.AUTH_ORIGIN = origin;
  process.env.DATABASE_URL = database;
  process.env.GOOGLE_CLIENT_ID = clientId;
  process.env.GOOGLE_CLIENT_SECRET = 'test-provider-only';
  const { GET, POST } = await import('../api/account.mjs');
  const callback = await import('../api/auth/callback/google.mjs');
  const { pool } = await import('../platform/server/db.mjs');
  const subjects = ['rj-fixture-' + randomUUID(), 'rj-fixture-' + randomUUID()];
  t.after(async () => {
    await pool.query('DELETE FROM rj_readers WHERE google_subject = ANY($1)', [subjects]);
    await pool.end();
  });

  const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const keys = [{ ...publicKey.export({ format: 'jwk' }), kid: 'test', alg: 'RS256', use: 'sig' }];
  const codes = new Map();
  t.mock.method(globalThis, 'fetch', async (input, options) => {
    if (String(input) === issuer + '/.well-known/openid-configuration') {
      return Response.json({
        issuer, authorization_endpoint: issuer + '/authorize', token_endpoint: issuer + '/token',
        jwks_uri: issuer + '/keys', id_token_signing_alg_values_supported: ['RS256'],
        response_types_supported: ['code'], code_challenge_methods_supported: ['S256']
      });
    }
    if (String(input) === issuer + '/keys') return Response.json({ keys });
    assert.equal(String(input), issuer + '/token');
    const body = new URLSearchParams(options.body);
    const flow = codes.get(body.get('code'));
    assert.ok(flow, 'authorization code belongs to the test provider');
    assert.equal(await calculatePKCECodeChallenge(body.get('code_verifier')), flow.challenge);
    assert.equal(body.get('redirect_uri'), origin + '/api/auth/callback/google');
    codes.delete(body.get('code'));
    const iat = Math.floor(Date.now() / 1000);
    const envelope = [ { alg: 'RS256', kid: 'test' }, {
      iss: issuer, aud: clientId, sub: flow.subject, iat, exp: iat + 300, nonce: flow.nonce
    } ].map(value => Buffer.from(JSON.stringify(value)).toString('base64url')).join('.');
    const signature = sign('RSA-SHA256', Buffer.from(envelope), privateKey).toString('base64url');
    return Response.json({ token_type: 'Bearer', access_token: 'test', id_token: envelope + '.' + signature });
  });

  const endpoint = origin + '/api/account?case=case-001';
  const query = cookie => GET(new Request(endpoint, { headers: { Cookie: cookie } }));
  const post = (body, cookie = '', requestOrigin = origin) => POST(new Request(endpoint, {
    method: 'POST', headers: { Origin: requestOrigin, Cookie: cookie, 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  }));
  const firstCookie = response => response.headers.getSetCookie().at(-1).split(';')[0];

  async function signIn(subject, next = '/cases/black-ledger/theory') {
    const start = await post({ action: 'sign-in', next });
    assert.equal(start.status, 200);
    const url = new URL((await start.json()).url);
    assert.equal(url.searchParams.get('scope'), 'openid');
    const code = randomUUID();
    codes.set(code, {
      subject, nonce: url.searchParams.get('nonce'), challenge: url.searchParams.get('code_challenge')
    });
    const redirect = new URL(url.searchParams.get('redirect_uri'));
    redirect.searchParams.set('code', code);
    redirect.searchParams.set('state', url.searchParams.get('state'));
    const request = () => new Request(redirect, { headers: { Cookie: firstCookie(start) } });
    const finish = await callback.GET(request());
    assert.equal(finish.status, 303);
    assert.equal(new URL(finish.headers.get('Location')).searchParams.get('next'), next);
    assert.match(firstCookie(finish), /^rj_session=/);
    assert.match(finish.headers.getSetCookie().at(-1), /HttpOnly; SameSite=Lax/);
    const replay = await callback.GET(request());
    assert.equal(new URL(replay.headers.get('Location')).searchParams.get('error'), 'sign-in');
    return firstCookie(finish);
  }

  const firstDevice = await signIn(subjects[0]);
  const response = await query(firstDevice);
  assert.match(response.headers.get('Cache-Control'), /private, no-store/);
  const { account, saves } = await response.json();
  assert.deepEqual(saves, {});
  assert.deepEqual(Object.keys(account).sort(), ['id', 'name']);
  assert.match(account.name, /^Detective /);

  const identity = { accountId: account.id, caseId: 'case-001' };
  const draft = { theory: 'A private draft.', exhibit1: 'C01', exhibit2: 'M02', challenge: 'A conflicting account.' };
  const report = JSON.stringify({ number: 'E3AB9F11CC', entries: [], draft: { answer: 'My unfiled finding.' } });
  const imported = await post({ action: 'import', ...identity, saves: { theory: draft, notes: 'Private notes.', report } }, firstDevice);
  assert.equal(imported.status, 200);
  assert.deepEqual((await imported.json()).imported.sort(), ['notes', 'report', 'theory']);
  assert.deepEqual((await (await post({
    action: 'import', ...identity, saves: { notes: 'Stale guest notes' }
  }, firstDevice)).json()).imported, []);

  const secondDevice = await signIn(subjects[0], '/cases/black-ledger/theory?thread=' + randomUUID());
  assert.notEqual(firstDevice, secondDevice);
  const restored = await (await query(secondDevice)).json();
  assert.equal(restored.account.id, account.id);
  assert.deepEqual(restored.saves.theory.value, draft);
  assert.equal(restored.saves.report.value, report);
  assert.equal(restored.saves.notes.value, 'Private notes.');
  const change = { action: 'save', ...identity, field: 'notes', value: 'Saved on device two', revision: 1 };
  assert.equal((await post(change, secondDevice)).status, 200);
  assert.equal((await post(change, secondDevice)).status, 200);
  assert.equal((await post({ ...change, value: 'Stale edit' }, firstDevice)).status, 409);
  assert.equal((await post({ ...change, revision: 2 }, firstDevice, 'https://another.example')).status, 403);

  const otherReader = await signIn(subjects[1]);
  const other = await (await query(otherReader)).json();
  assert.notEqual(other.account.id, account.id);
  assert.deepEqual(other.saves, {});
  assert.equal((await post({ ...change, revision: 2 }, otherReader)).status, 403);
  assert.deepEqual((await (await query('')).json()).saves, {});
  assert.equal((await post({ action: 'sign-out', accountId: account.id }, firstDevice)).status, 200);
  assert.equal((await (await query(firstDevice)).json()).account, null);
  assert.equal((await (await query(secondDevice)).json()).saves.notes.value, 'Saved on device two');
});
