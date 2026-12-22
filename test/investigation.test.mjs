import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { POST } from '../dist/api/investigation.mjs';
import file from '../dist/api/_questions.js';
import examineCase from '../dist/api/_inquiry.js';

const number = 'E3AB9F11CC';
function statement(i = 1) {
  return {
    answer: 'The sequence needs to be checked against testimony ' + i,
    reason: 'Both observations belong to the same part of the interval ' + i,
    cites: ['M09', 'T06']
  };
}

async function consult(entries, overrides = {}) {
  const result = await POST(new Request('https://example.org/api/investigation', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ number, entries, ...overrides })
  }));
  assert.match(result.headers.get('Cache-Control'), /no-store/);
  const page = await result.json();
  assert.equal(result.status, page.error ? 422 : 200);
  return page;
}

test('public pages contain the exhibits but no future question or follow-up bank', async () => {
  const publicText = ['index.html', 'casebook.js', 'investigation.js', 'reader.js']
    .map(name => readFileSync(new URL('../dist/' + name, import.meta.url), 'utf8')).join('');
  for (const prompt of file.prompts) {
    const opening = prompt.match(/<p>(.*?)<\/p>/)[1].replace(/<[^>]+>/g, '');
    assert.ok(opening && !publicText.includes(opening));
  }
  assert.equal(file.exhibits.length, 38);
  assert.equal(new Set(file.exhibits).size, 38);
  assert.equal(publicText.match(/data-exhibit=/g).length, file.exhibits.length);
  const page = await consult([], { index: 4, done: true });
  assert.equal(page.index, 0);
  assert.equal(page.question, file.prompts[0]);
  assert.ok(!page.challenge);
  assert.ok(!publicText.includes((await consult([statement()])).challenge.prompt));
});

test('the last clue and three questions appear only after four sealed statements', async () => {
  const entries = [];
  for (let i = 0; i < 4; i++) {
    entries.push(statement(i));
    const pending = await consult(entries);
    assert.doesNotMatch(pending.question, /couriers|take the blame/i);
    entries[i].challenge = pending.challenge;
    entries[i].reply = 'I would check this conclusion against an independent account ' + i;
  }
  const page = await consult(entries);
  assert.equal(page.index, 4);
  assert.equal(page.score, undefined);
  assert.equal(page.question.match(/<li>/g).length, 3);
  assert.match(page.question, /Who killed Sen\?/);
  assert.match(page.question, /take the blame/);
  assert.match(page.question, /What did the couriers carry/);
  assert.doesNotMatch(page.question, /accomplice|manipulator|duplicate|copies|scapegoat|Dutta|Ananya/i);
});

test('every statement needs unique, real evidence and an explanation', async () => {
  for (const cites of [[], ['H01'], ['P01','P01'], ['X01','P01'], ['P01','H01','M01'], null]) {
    assert.equal((await consult([{ ...statement(), cites }])).field, 'choose');
  }
  for (const answer of ['', '   ', 'x '.repeat(10), '123 456 789 123 123 456', 'x'.repeat(2500)]) {
    assert.equal((await consult([{ ...statement(), answer }])).field, 'answer');
  }
  for (const reason of ['too short', statement().answer.toUpperCase() + '!']) {
    assert.equal((await consult([{ ...statement(), reason }])).field, 'reason');
  }
});

test('the draw depends on the copy and cannot be rerolled by refreshing', async () => {
  const examples = new Set();
  for (let n = 0; n < 48; n++) {
    const settings = { number: n.toString(16).toUpperCase().padStart(10, '0') };
    const { challenge } = await consult([statement()], settings);
    assert.ok(statement().cites.includes(challenge.exhibit));
    assert.deepEqual((await consult([statement()], settings)).challenge, challenge);
    examples.add(challenge.prompt);
  }
  assert.equal(examples.size, 4);
});

test('missing replies, edited records and skipped examinations cannot advance', async () => {
  const entry = statement();
  const { challenge } = await consult([entry]);
  const reply = 'An independent observation could establish the correct order.';
  for (const entries of [
    [entry, statement(2)], [{ ...entry, reply }],
    [{ ...entry, challenge: { ...challenge, prompt: 'other' }, reply }],
    [{ ...entry, answer: entry.answer + ' edited', challenge, reply }],
    [{ ...entry, challenge, reply }, statement()],
    [{ ...entry, challenge, reply: 'maybe' }], [null], Array(6).fill(entry)
  ]) {
    const page = await consult(entries);
    assert.ok(page.error);
    assert.equal(page.question, undefined);
  }
});

for (const mode of ['hosted', 'offline']) {
  test(mode + ' releases all five in order and ends in a reviewable report', async () => {
    const entries = [];
    const page = () => mode === 'hosted' ? consult(entries) : examineCase(file, {number, entries});
    for (let i = 0; i < 5; i++) {
      const open = await page();
      assert.equal(open.score, undefined);
      assert.equal(open.index, i);
      assert.equal(open.question, file.prompts[i]);
      entries.push(statement(i));
      const cross = await page();
      assert.equal(cross.score, undefined);
      assert.equal(cross.index, i);
      assert.equal(cross.question, open.question);
      assert.ok(cross.challenge.prompt);
      entries[i].challenge = cross.challenge;
      assert.deepEqual(await page(), cross);
      entries[i].reply = 'Another source would help decide this disputed point ' + i;
    }
    const final = { index: 5, question: null };
    if (mode === 'hosted') final.score = { total: 0, questions: [0, 0, 0, 0, 0] };
    assert.deepEqual(await page(), final);
    if (mode === 'hosted') {
      assert.deepEqual(await consult(entries, { score: { total: 100 } }), final);
      entries[4].reply = '';
      const invalid = await page();
      assert.equal(invalid.field, 'reply');
      assert.equal(invalid.score, undefined);
    }
  });
}

test('rejects invalid transport data', async () => {
  for (const [type, body, status] of [['text/plain', '{}', 415], ['application/json', '{', 400],
      ['application/json', ' '.repeat(64001), 413]]) {
    const response = await POST(new Request('https://example.org', {
      headers: {'content-type': type}, method: 'POST', body
    }));
    assert.equal(response.status, status);
  }
});
