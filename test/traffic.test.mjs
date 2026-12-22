import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';

const database = process.env.RJ_TEST_DATABASE_URL;
if (database) process.env.DATABASE_URL = database;

test('parallel evidence and discussion requests share an atomic per-identity quota', async t => {
  const { rateLimit } = await import('../platform/server/traffic.mjs');
  const { pool } = await import('../platform/server/db.mjs');
  const actors = [randomUUID(), randomUUID()];
  if (pool) t.after(async () => {
    await pool.query('DELETE FROM rj_request_windows WHERE actor = ANY($1)', [actors]);
    await pool.end();
  });
  let now = (Math.floor(Date.now() / 60000) + 1) * 60000 + 1000;
  t.mock.method(Date, 'now', () => now);

  for (const [bucket, capacity] of [['evidence-pass', 36], ['discussion-write-account', 30]]) {
    const results = await Promise.all(Array.from({ length: capacity + 4 }, () => rateLimit(bucket, actors[0])));
    assert.equal(results.filter(result => result === null).length, capacity);
    assert.ok(results.filter(Boolean).every(result => result.status === 429 &&
      Number(result.headers.get('Retry-After')) > 0 && /private, no-store/.test(result.headers.get('Cache-Control'))));
    assert.equal(await rateLimit(bucket, actors[1]), null);
  }

  now += 60000;
  assert.equal(await rateLimit('evidence-pass', actors[0]), null);
  assert.equal(await rateLimit('discussion-write-account', actors[0]), null);
});
