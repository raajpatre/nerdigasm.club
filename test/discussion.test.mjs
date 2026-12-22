import assert from 'node:assert/strict';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import test from 'node:test';
import { makeSite } from '../platform/site.mjs';
import { safeReturnPath } from '../platform/routes.mjs';

const database = process.env.RJ_TEST_DATABASE_URL;
const origin = 'http://127.0.0.1:4321';
const caseId = 'case-001';
const opening = {
  theory: 'The opening theory keeps this <exact text>.\nAnd this line break.',
  exhibit1: 'C01', exhibit2: 'T02',
  challenge: 'The witness account leaves a gap.'
};

test('the public discussion page uses the spoiler-free case metadata', () => {
  const { pages } = makeSite();
  const landing = pages.get('/cases/black-ledger');
  const discussion = pages.get('/cases/black-ledger/discussion');
  const preview = html => html.match(/<meta (?:property="og:|name="twitter:)[^>]+>/g);
  assert.deepEqual(preview(discussion), preview(landing));
  assert.match(discussion, /Spoilers ahead/);
  assert.doesNotMatch(discussion, /The opening theory keeps|witness account leaves/);
});

test('the sign-in destination keeps the intended thread and drops unrelated query data', () => {
  const thread = randomUUID();
  const path = '/cases/black-ledger/theory?thread=' + thread;
  assert.equal(safeReturnPath(path + '&draft=private', origin), path);
  assert.equal(safeReturnPath('/cases/black-ledger/discussion/' + thread, origin),
    '/cases/black-ledger/discussion/' + thread);
  assert.equal(safeReturnPath('//another.example/cases/black-ledger/theory?thread=' + thread, origin), '/');
});

test('publication is immutable and grants access only to the published case', { skip: !database }, async t => {
  process.env.AUTH_ORIGIN = origin;
  process.env.DATABASE_URL = database;
  process.env.GOOGLE_CLIENT_ID = 'fixture-client';
  process.env.GOOGLE_CLIENT_SECRET = 'fixture-provider-only';
  const { GET, POST } = await import('../api/discussion.mjs');
  const { publishOpening, readDiscussion } = await import('../platform/server/discussion.mjs');
  const { pool } = await import('../platform/server/db.mjs');
  const readers = [];
  t.after(async () => {
    await pool.query('DELETE FROM rj_moderation_actions WHERE moderator_id = ANY($1)', [readers]);
    await pool.query('DELETE FROM rj_readers WHERE id = ANY($1)', [readers]);
    await pool.end();
  });

  async function reader(name) {
    const id = randomUUID();
    await pool.query('INSERT INTO rj_readers VALUES ($1, $2, $3)', [id, 'discussion-test-' + id, name]);
    readers.push(id);
    return session(id);
  }

  async function session(id) {
    const token = randomBytes(32).toString('base64url');
    const key = createHash('sha256').update(token).digest('hex');
    await pool.query("INSERT INTO rj_sessions VALUES ($1, $2, now() + interval '5 minutes')", [key, id]);
    return { id, cookie: 'rj_session=' + token };
  }

  async function get(viewer, params = {}) {
    const url = origin + '/api/discussion?' + new URLSearchParams({ case: caseId, ...params });
    const response = await GET(new Request(url, { headers: { Cookie: viewer?.cookie ?? '' } }));
    assert.match(response.headers.get('Cache-Control'), /private, no-store/);
    assert.equal(response.headers.get('Vary'), 'Cookie');
    return { status: response.status, body: await response.json() };
  }

  async function post(viewer, body = {}, requestOrigin = origin) {
    const response = await POST(new Request(origin + '/api/discussion', {
      method: 'POST',
      headers: { Cookie: viewer?.cookie ?? '', Origin: requestOrigin, 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...opening, caseId, accountId: viewer?.id, ...body })
    }));
    assert.match(response.headers.get('Cache-Control'), /private, no-store/);
    return { status: response.status, body: await response.json() };
  }

  const author = await reader('Detective One');
  const visitor = await reader('Detective Two');
  assert.equal((await post(null)).status, 401);
  assert.equal((await get(author)).status, 403);
  assert.equal((await post(author, { exhibit2: 'C01' })).status, 422);
  assert.equal((await post(author, { exhibit2: 'X99' })).status, 422);
  assert.equal((await post(author, { challenge: '   ' })).status, 422);
  assert.equal((await post(author, { theory: '\0' })).status, 422);
  assert.equal((await post(author, {}, 'https://elsewhere.example')).status, 403);
  assert.equal((await post(author, { accountId: visitor.id })).status, 403);
  assert.equal((await get(author, { mode: 'access' })).status, 403);

  const submissions = await Promise.all([post(author, { notes: 'Private notebook text.' }), post(author)]);
  assert.deepEqual(submissions.map(result => result.status).sort(), [200, 201]);
  const thread = submissions[0].body.thread;
  assert.equal(submissions[1].body.thread, thread);
  const retry = await post(author, { theory: 'A replacement attempt.' });
  assert.deepEqual(retry.body, { thread, published: false });
  assert.deepEqual((await get(author, { mode: 'access' })).body, { ownThread: thread });

  const locked = await get(visitor, { thread });
  assert.equal(locked.status, 403);
  assert.deepEqual(locked, await get(visitor, { thread: randomUUID() }));
  assert.equal((await get(null, { thread })).status, 401);
  assert.doesNotMatch(JSON.stringify(locked.body), /Detective One|exact text/);

  const visitorTheory = await post(visitor, { theory: 'A second reading of the witnesses.' });
  assert.equal(visitorTheory.status, 201);
  const threadPage = await get(visitor, { thread });
  assert.deepEqual(threadPage.body.post, {
    ...opening, id: thread, author: 'Detective One', publishedAt: threadPage.body.post.publishedAt,
    locked: false, score: 0, vote: 0, canVote: true
  });
  assert.equal((await get(visitor, { thread: randomUUID() })).status, 404);
  const caseList = await get(visitor);
  assert.ok(caseList.body.posts.some(post => post.id === visitorTheory.body.thread));
  const secondCase = await publishOpening(visitor.id, 'case-002', opening);
  assert.equal(await readDiscussion(author.id, 'case-002', { thread: secondCase.thread }), null);
  assert.equal((await get(author, { thread: secondCase.thread })).status, 404);

  const unfiled = await reader('Detective Unfiled');
  const replyId = randomUUID();
  const reply = {
    action: 'reply', threadId: thread, requestId: replyId, body: 'I revised the order of my deductions.', exhibits: ['C01']
  };
  const vote = { action: 'vote', threadId: thread, value: 1 };
  assert.equal((await post(unfiled, reply)).status, 403);
  assert.equal((await post(unfiled, vote)).status, 403);
  assert.equal((await post(author, vote)).status, 403);
  assert.equal((await post(author, { ...reply, exhibits: ['X99'] })).status, 422);
  assert.equal((await post(author, { ...reply, threadId: secondCase.thread })).status, 404);

  const replies = await Promise.all([post(author, reply), post(author, reply)]);
  assert.deepEqual(replies.map(result => result.status).sort(), [200, 201]);
  assert.ok(replies.every(result => result.body.replyId === replyId));
  const replied = await get(visitor, { thread });
  assert.deepEqual(replied.body.replies.map(post => [post.id, post.body, post.exhibits]), [[replyId, reply.body, ['C01']]]);
  assert.equal(replied.body.post.theory, opening.theory);
  assert.equal((await post(author, { ...vote, replyId })).status, 403);

  const otherDevice = await session(visitor.id);
  const duplicate = await Promise.all([post(visitor, vote), post(otherDevice, vote)]);
  assert.ok(duplicate.every(result => result.status === 200 && result.body.score === 1));
  assert.equal((await get(visitor, { sort: 'top' })).body.posts[0].id, thread);
  assert.equal((await get(visitor, { sort: 'new' })).body.posts[0].id, visitorTheory.body.thread);
  assert.deepEqual((await post(otherDevice, { ...vote, value: -1 })).body, { score: -1, vote: -1 });
  assert.equal((await get(visitor, { thread })).body.post.vote, -1);
  assert.deepEqual((await post(visitor, { ...vote, value: 0 })).body, { score: 0, vote: 0 });
  assert.deepEqual((await post(visitor, { ...vote, replyId, value: -1 })).body, { score: -1, vote: -1 });
  assert.equal((await get(otherDevice, { thread })).body.replies[0].vote, -1);
  assert.equal((await get(author, { thread })).body.replies[0].vote, 0);
  const newerReply = randomUUID();
  await post(author, { ...reply, requestId: newerReply, body: 'A newer follow-up.' });
  await post(visitor, { ...vote, replyId });
  assert.equal((await get(visitor, { thread, sort: 'new' })).body.replies[0].id, newerReply);
  assert.equal((await get(visitor, { thread, sort: 'top' })).body.replies[0].id, replyId);
  await post(visitor, { ...vote, replyId, value: -1 });

  const report = { action: 'report', threadId: thread, replyId, reason: 'Please review this reply.' };
  const mod = { action: 'moderate', threadId: thread };
  assert.equal((await post(unfiled, report)).status, 403);
  assert.equal((await post(visitor, report)).status, 201);
  assert.equal((await post(otherDevice, report)).status, 200);
  assert.equal((await get(visitor, { mode: 'moderation' })).status, 403);
  assert.equal((await post(visitor, { ...mod, command: 'hide' })).status, 403);
  await pool.query('INSERT INTO rj_discussion_moderators VALUES ($1, $2), ($1, $3)', [caseId, visitor.id, unfiled.id]);
  assert.equal((await get(unfiled, { mode: 'moderation' })).status, 403);
  const queue = await get(otherDevice, { mode: 'moderation' });
  assert.equal(queue.body.reports.length, 1);
  const [reported] = queue.body.reports;
  assert.equal(reported.body, reply.body);
  assert.equal(reported.reason, report.reason);
  assert.equal((await post(visitor, { ...mod, replyId, command: 'hide' })).status, 200);
  assert.ok((await get(author, { thread })).body.replies.every(item => item.id !== replyId));
  assert.equal((await post(author, { ...vote, replyId })).status, 404);
  assert.ok((await get(visitor, { mode: 'moderation' })).body.managed.some(item => item.replyId === replyId));
  assert.equal((await post(visitor, { ...mod, replyId, command: 'resolve', reportId: reported.reportId })).status, 200);
  assert.equal((await post(otherDevice, { ...mod, replyId, command: 'resolve', reportId: reported.reportId })).body.changed, false);
  assert.deepEqual((await get(visitor, { mode: 'moderation' })).body.reports, []);
  assert.equal((await post(visitor, { ...mod, replyId, command: 'restore' })).status, 200);
  assert.equal((await get(author, { thread })).body.replies.find(item => item.id === replyId).score, -1);

  assert.equal((await post(visitor, { ...mod, command: 'lock' })).status, 200);
  assert.equal((await get(author, { thread })).body.post.locked, true);
  assert.equal((await post(author, { ...reply, requestId: randomUUID() })).status, 409);
  assert.equal((await post(visitor, vote)).status, 409);
  assert.equal((await post(visitor, { ...mod, command: 'unlock' })).status, 200);
  assert.equal((await post(visitor, { ...mod, command: 'hide' })).status, 200);
  assert.equal((await get(visitor, { thread })).status, 404);
  assert.equal((await get(author, { mode: 'access' })).body.published, true);
  assert.ok((await get(author)).body.posts.every(post => post.id !== thread));
  assert.equal((await post(author, { action: 'delete', threadId: thread })).status, 422);
  assert.equal((await post(visitor, { ...mod, command: 'restore' })).status, 200);
  assert.equal((await get(author, { thread })).body.post.theory, opening.theory);
  const audit = (await get(visitor, { mode: 'moderation' })).body.actions;
  const recorded = audit.filter(item => item.threadId === thread);
  assert.deepEqual(recorded.map(item => item.action), ['restore', 'hide', 'unlock', 'lock', 'restore', 'resolve', 'hide']);
  assert.ok(recorded.every(item => item.moderator === 'Detective Two'));

  const burstReader = await reader('Detective Burst Test');
  const windowStart = (Math.floor(Date.now() / 60000) + 1) * 60000 + 1000;
  t.mock.method(Date, 'now', () => windowStart);
  assert.equal((await post(burstReader)).status, 201);
  const attempts = await Promise.all(Array.from({ length: 32 }, () => post(burstReader, vote)));
  assert.equal(attempts.filter(result => result.status === 200).length, 29);
  assert.equal(attempts.filter(result => result.status === 429).length, 3);
});
