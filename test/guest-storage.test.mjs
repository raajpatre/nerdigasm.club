import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { runInNewContext } from 'node:vm';

test('guest storage reads legacy drafts, notes, and attempts and writes to the new namespace', async () => {
  const saved = {
    'black-ledger:notes': 'Black Ledger notebook',
    'rj-mysteries:case-001:theory-v1:theory': 'Existing theory',
    'rj-mysteries:case-001:theory-v1:challenge': 'Existing challenge',
    'rj-mysteries:case-002:notes': 'Second case notebook',
    'rj-mysteries:case-002:report-v1': 'Second case report',
    'rj-mysteries:case-001:attempt:first': JSON.stringify({ id: 'first', score: { total: 85 } }),
    'rj-mysteries:case-001:attempt:duplicate': JSON.stringify({ id: 'duplicate', score: { total: 75 } }),
    'nerdigasm.club:case-001:attempt:duplicate': JSON.stringify({ id: 'duplicate', score: { total: 90 } }),
    'nerdigasm.club:case-001:attempt:damaged': '{',
    'nerdigasm.club:case-002:attempt:unrelated': JSON.stringify({ id: 'unrelated', score: { total: 100 } })
  };
  const source = await readFile(new URL('../platform/public/account-store.js', import.meta.url), 'utf8');
  const account = runInNewContext(source + '\nrjAccount;', {
    localStorage: Object.assign(saved, {
      getItem: key => saved[key] ?? null,
      setItem: (key, value) => { saved[key] = String(value); }
    }),
    document: { querySelector: () => null },
    fetch: async () => Response.json({ account: null }),
    AbortController, setTimeout, clearTimeout
  });

  const firstCase = await account.openCase();
  const draft = firstCase.get('theory');
  assert.equal(draft.theory, 'Existing theory');
  assert.equal(draft.challenge, 'Existing challenge');
  assert.equal(account.guestSaves().theory.theory, 'Existing theory');
  assert.equal(firstCase.get('notes'), 'Black Ledger notebook');
  assert.equal(firstCase.set('theory', { ...draft, theory: '' }), true);
  assert.equal(saved['nerdigasm.club:case-001:theory-v1:theory'], '');
  assert.equal(firstCase.get('theory').theory, '');

  const secondCase = await account.openCase('case-002');
  assert.equal(secondCase.get('notes'), 'Second case notebook');
  assert.equal(secondCase.get('report'), 'Second case report');
  assert.equal(secondCase.set('notes', 'Updated notes'), true);
  assert.equal(saved['nerdigasm.club:case-002:notes'], 'Updated notes');

  await account.recordAttempt(firstCase, { id: 'first', score: { total: 10 } });
  assert.equal(saved['nerdigasm.club:case-001:attempt:first'], undefined);
  await account.recordAttempt(firstCase, { id: 'new', score: { total: 95 } });
  assert.ok(saved['nerdigasm.club:case-001:attempt:new']);
  const journal = account.readGuestJournal('case-001');
  assert.deepEqual(Object.fromEntries(journal.attempts.map(attempt => [attempt.id, attempt.score.total])), {
    first: 85, duplicate: 90, new: 95
  });
});
