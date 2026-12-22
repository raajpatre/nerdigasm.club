import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { grade } from '../dist/api/_grading.mjs';
import { POST } from '../dist/api/investigation.mjs';

// Private, synthetic calibration examples. Keep these out of the reader and exports.
const examples = [
  ['Sen died in the Orchid House by strangulation with piano wire. His throat was cut after death. The clock at 10:17 was staged.',
    'The damaged pendulum and the orchid leaf contradict the apparent scene.', ['M05', 'M09']],
  ['Harish Dutta’s alibi collapses. He claimed to be copying letters in the library.',
    'His paperwork places him near the service passage and dumbwaiter.', ['P03', 'H03']],
  ['Ananya Sen was the ninth name. The missing word is “inherits”.',
    'Her inheritance was bait to force her cooperation with Sen.', ['P02', 'M11']],
  ['The inheritance motive was false. Dutta diverted money from the relief accounts.',
    'The Black Ledger contained evidence of the fraud that Sen could expose.', ['C01', 'T03']],
  ['Harish Dutta was the murderer and Ananya Sen was the intended scapegoat.',
    'Sen entrusted a second copy of the ledger to three legal couriers. The original was bait.', ['P03', 'M07']]
];
const reports = examples.map(([answer, reason, cites]) => ({ answer, reason, cites }));
const mark = (i, answer, reason = '', cites = reports[i].cites) =>
  grade(reports.with(i, { answer, reason, cites })).questions[i];

test('complete, supported deductions earn all 100 marks', () => {
  assert.deepEqual(grade(reports), { total: 100, questions: [20, 20, 20, 20, 20] });
});

test('the final reconstruction accepts prose and numbered answers without an accomplice', () => {
  const reason = 'The couriers carried copies of the ledger so the evidence survived.';
  assert.equal(mark(4, 'Dutta killed Sen. Ananya was meant to take the blame.', reason), 20);
  assert.equal(mark(4, '1. Harish Dutta\n2. Ananya Sen\n3. They took copies of the accounts. The evidence survived.'), 20);
  assert.equal(mark(4, '1) The secretary. 2) His niece. 3) They carried a duplicate. The original was a decoy.'), 20);
  assert.equal(mark(4, '1. Ananya Sen\n2. Harish Dutta\n3. The couriers carried unimportant papers.'), 0);
  assert.equal(mark(4, 'Ananya killed Sen. Dutta was meant to take the blame.', reason), 9);
  assert.equal(mark(4, 'Dutta killed Sen. Ananya was not meant to take the blame.'), 10);
  assert.equal(mark(4, 'Before his death, Sen entrusted papers to three couriers. Yet the Black Ledger was still in the house.'), 0);
});

test('common paraphrases, role descriptions, punctuation and alternate time formats', () => {
  assert.equal(mark(0, 'He was strangled with wire in the greenhouse. The slashed throat came later. The rigged clock read 10.17.'), 20);
  assert.equal(mark(1, 'The secretary lied about leaving at 10:07. His route ran through the service lift.'), 20);
  assert.equal(mark(2, 'The 9th entry is his niece, the heir. Her inheritance gave him leverage.'), 20);
  assert.equal(mark(3, 'The will was a red herring. His secretary was siphoning off funds. The ledger proved the theft.'), 20);
  assert.equal(mark(4, 'The culprit was the secretary. He tried to frame the niece. A duplicate had already been sent to lawyers.'), 20);
  for (const doctor of ['Dr. Mukherjee', 'Dr. Mukhopadhyay']) {
    assert.equal(mark(4, 'Dutta murdered Sen and framed Ananya. There was a backup. ' + doctor + ' was a secondary suspect.'), 20);
  }
});

test('negation, substituted roles and the fictional account do not get full credit', () => {
  assert.equal(mark(0, 'He was not killed in the Orchid House. He was never strangled with wire.'), 0);
  assert.equal(mark(1, 'Jamuna’s alibi was impossible. Dutta had a valid claim to be copying letters near the lift.'), 0);
  assert.equal(mark(2, 'The ninth name was not Ananya. The torn note concerned a tenant instead.'), 0);
  assert.equal(mark(3, 'The rent receipts were held by Rahman. Nobody stole any funds.'), 0);
  assert.equal(mark(4, 'Dutta was murdered by Jamuna. Ananya framed Dutta.'), 0);
  assert.equal(mark(4, 'Ananya murdered Sen and Dutta was framed for it.'), 0);
  assert.equal(mark(4, 'Dutta was not the murderer. Ananya was not framed. There was no copy.'), 0);
  assert.equal(mark(4, 'The housekeeper acted alone to conceal the missing rent receipts.'), 0);
});

test('generic observations do not establish a claim even with relevant exhibits', () => {
  assert.equal(grade(reports.map(entry => ({
    ...entry, answer: 'My test finding links the recorded observations.',
    reason: 'These two observations illustrate the sequence of recorded events.'
  }))).total, 0);
  assert.equal(mark(1, 'The secretary’s alibi was not impossible. He did copy letters.'), 0);
  assert.equal(mark(3, 'Jamuna stole money from the relief accounts. Dutta found the ledger.'), 0);
});

test('incidental names, future tense and ordinary correspondence earn no marks', () => {
  assert.equal(mark(1, 'The secretary’s alibi checks out. He was in the library.'), 0);
  assert.equal(mark(1, 'Somebody left a message on the desk for Dutta.'), 0);
  assert.equal(mark(2, 'I will look at the burnt sheet again.'), 0);
  assert.equal(mark(4, 'I will copy the letters after I review this.'), 0);
  assert.equal(mark(4, 'The doctor framed Dutta for this crime.'), 0);
  assert.equal(mark(3, 'Dutta diverted money from charitable accounts. Sen recorded the fraud in the ledger.',
    'The port, the smell of cloves, and the physician’s presence were misleading clues.'), 20);
});

test('partial credit stays bounded and is independent of name counts and title metadata', () => {
  const partial = mark(0, 'The true location was the Orchid House.');
  assert.ok(partial > 0 && partial < 20);
  assert.equal(mark(0, 'Orchid House. '.repeat(20)), partial);
  assert.equal(mark(0, examples[0][0], examples[0][1], ['P01','P04']), 16);
  assert.equal(mark(4, 'The killer was Dutta. Ananya was framed.'), 15);
  assert.equal(grade(reports.map(entry => ({ ...entry, title: entry.answer, answer:'Nothing here', reason:'Unknown' }))).total, 0);
});

test('the registry scores only the sealed record and returns no private material', async () => {
  const entries = [];
  async function query() {
    const response = await POST(new Request('https://example.org/api/investigation', {
      method: 'POST', headers: {'Content-Type':'application/json'},
      body: JSON.stringify({ number: '00FFEEDDCC', entries })
    }));
    assert.equal(response.status, 200);
    assert.match(response.headers.get('Cache-Control'), /no-store/);
    return response.json();
  }
  for (const [i, report] of reports.entries()) {
    const entry = { ...report };
    entries.push(entry);
    const page = await query();
    assert.equal(page.score, undefined);
    entry.challenge = page.challenge;
    entry.reply = 'I would need another reliable witness to verify testimony number ' + i;
  }
  const result = await query();
  assert.deepEqual(result, { index: 5, question: null, score: { total: 100, questions: [20,20,20,20,20] } });
  assert.deepEqual(await query(), result);
});

test('the grading rules never enter the public reader scripts', () => {
  for (const filename of ['index.html','casebook.js','investigation.js','reader.js','api/_inquiry.js','api/_questions.js']) {
    const data = readFileSync(new URL('../dist/' + filename, import.meta.url), 'utf8');
    assert.doesNotMatch(data, /_grading|function deductions|function grade\(|legal couriers|was the intended scapegoat/);
  }
});
