import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { POST as startCasebook, GET as readArt } from '../api/black-ledger/casebook.mjs';
import { POST } from '../api/black-ledger/investigation.mjs';
import { POST as legacyRegistry } from '../dist/api/investigation.mjs';
import file from '../dist/api/_questions.js';
import blackLedger from '../platform/cases/black-ledger/case.mjs';
import { makeSite } from '../platform/site.mjs';

const origin = 'https://example.test';
const casebookUrl = origin + '/api/black-ledger/casebook';

function startRequest(headers = {}) {
  return new Request(casebookUrl, { method: 'POST', headers: { Origin: origin, ...headers } });
}

function sessionCookie(response) {
  assert.equal(response.status, 200);
  assert.match(response.headers.get('Set-Cookie'), /HttpOnly; SameSite=Lax; Max-Age=\d+; Secure/);
  return response.headers.getSetCookie()[0].split(';')[0];
}

test('the platform start link leads to 38 exhibits delivered after a reader session begins', async () => {
  const { pages } = makeSite();
  const landing = pages.get('/cases/black-ledger');
  assert.doesNotMatch(pages.get(blackLedger.reader.url), /data-exhibit=|Ballygunge \(Kolkata\)/);
  const response = await startCasebook(startRequest());
  const cookie = sessionCookie(response);
  const { markup, caseNumber } = await response.json();
  assert.match(response.headers.get('Cache-Control'), /private, no-store/);
  assert.match(caseNumber, /^[0-9A-F]{10}$/);
  const evidence = [...markup.matchAll(/id="exhibit-([A-Z]\d{2})" data-exhibit="\1"/g)].map(match => match[1]);
  assert.deepEqual(evidence, file.exhibits);
  for (const prompt of file.prompts) assert.ok(!markup.includes(prompt.match(/<p>.*?<\/p>/s)[0]));
  for (const id of evidence) assert.ok(landing.includes('/cases/black-ledger/read#exhibit-' + id));
  assert.match(landing, /href="\/cases\/black-ledger\/read#exhibit-C01">Start case/);
  const reopened = await startCasebook(startRequest({ Cookie: cookie }));
  assert.equal(reopened.headers.has('Set-Cookie'), false);
  assert.equal((await reopened.json()).caseNumber, caseNumber);
  assert.equal((await readArt(new Request(casebookUrl + '?art=portraits'))).status, 401);
  const art = await readArt(new Request(casebookUrl + '?art=portraits', { headers: { Cookie: cookie } }));
  assert.equal(art.headers.get('Content-Type'), 'image/webp');
  assert.match(art.headers.get('Cache-Control'), /private, no-store/);
  assert.ok((await art.arrayBuffer()).byteLength > 0);
});

test('the public platform keeps the staged prompts, legacy ending, and grading rules private', async () => {
  const { pages, assets } = makeSite();
  const textAssets = [...assets].filter(([name]) => /\.(js|css|html)$/.test(name));
  const publicText = [...pages.values(), ...await Promise.all(textAssets.map(([, url]) => readFile(url, 'utf8')))].join('\n');
  for (const prompt of file.prompts) {
    assert.ok(!publicText.includes(prompt.match(/<p>.*?<\/p>/s)[0]));
  }
  assert.doesNotMatch(publicText, /fair-play|notice-reason|device-notice|Inspector’s assessment|function deductions|function grade\(/);
  assert.ok(![...assets.keys()].some(name => /_questions|_inquiry|_grading|legacy\.css|offline|portraits\.webp|plates\.webp/i.test(name)));
  assert.match(await readFile(assets.get('/robots.txt'), 'utf8'), /User-agent: GPTBot/);
});

test('declared AI clients are denied at the evidence endpoint', async () => {
  for (const agent of ['GPTBot/1.2', 'Mozilla/5.0 (compatible; Claude-User/1.0)', 'Perplexity-User/1.0']) {
    const result = await startCasebook(startRequest({ 'User-Agent': agent }));
    assert.equal(result.status, 403);
    assert.equal(result.headers.has('Set-Cookie'), false);
  }
  assert.equal((await startCasebook(startRequest({ 'Signature-Agent': '"https://chatgpt.com"' }))).status, 403);
  assert.equal((await startCasebook(startRequest({ Origin: 'https://another.example' }))).status, 403);
});

test('the desk stylesheet uses the same background URL as running previews', async () => {
  const { assets } = makeSite();
  const css = await readFile(assets.get('/static/desk.css'), 'utf8');
  assert.match(css, /url\('\/static\/desk\.webp'\)/);
  const background = await readFile(assets.get('/static/desk.webp'));
  assert.deepEqual(background, await readFile(assets.get('/static/desk-journal-corner.webp')));
});

async function registry(entries, cookie, handler = POST, overrides = {}) {
  const response = await handler(new Request(origin + '/api/black-ledger/investigation', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: origin, Cookie: cookie },
    body: JSON.stringify({ number: 'E3AB9F11CC', entries, ...overrides })
  }));
  assert.match(response.headers.get('Cache-Control'), /private, no-store/);
  const page = await response.json();
  assert.equal(response.status, page.error ? 422 : 200);
  return page;
}

test('the platform registry resumes legacy reports and keeps the final clue behind four sealed statements', async () => {
  const absent = await POST(new Request(origin + '/api/black-ledger/investigation', {
    method: 'POST', headers: { 'Content-Type': 'application/json', Origin: origin },
    body: JSON.stringify({ number: 'E3AB9F11CC', entries: [] })
  }));
  assert.equal(absent.status, 401);
  const cookie = sessionCookie(await startCasebook(startRequest()));
  const entries = [];
  assert.deepEqual(await registry(entries, cookie, POST, { index: 4, done: true }), {
    index: 0, question: file.prompts[0]
  });
  for (let index = 0; index < file.prompts.length; index++) {
    const page = await registry(entries, cookie);
    assert.deepEqual(page, { index, question: file.prompts[index] });
    const entry = {
      answer: 'I would recheck this part of the witness account ' + index,
      reason: 'The two exhibits refer to the same part of the evening ' + index,
      cites: ['C01', 'T02']
    };
    const pending = await registry([...entries, entry], cookie, index === 0 ? legacyRegistry : POST);
    assert.equal(pending.index, index);
    assert.equal(pending.question, file.prompts[index]);
    assert.equal(pending.score, undefined);
    const reply = 'An independent witness might help me verify that reading ' + index;
    assert.equal((await registry([...entries, { ...entry, reply }], cookie)).field, 'record');
    entries.push({ ...entry, challenge: pending.challenge, reply });
  }
  const complete = await registry(entries, cookie);
  assert.deepEqual(complete, {
    index: 5, question: null, attemptId: complete.attemptId, score: { total: 0, questions: [0, 0, 0, 0, 0] }
  });
  assert.match(complete.attemptId, /^[a-f0-9]{64}$/);
  assert.deepEqual(await registry(entries, cookie, POST, { score: { total: 100 } }), complete);
  const replay = await registry(entries.with(4, {
    ...entries[4], reply: 'Another witness may independently establish the last recorded observation.'
  }), cookie);
  assert.notEqual(replay.attemptId, complete.attemptId);
});
