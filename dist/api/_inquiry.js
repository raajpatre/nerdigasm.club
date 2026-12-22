'use strict';

// Each draw belongs to one numbered question and one of the two cited exhibits.
// These prompts ask about inferences, never about a presumed official solution.
const examination = [
  [
    'Set this exhibit aside. Which part of your reconstruction is now hardest to defend?',
    'What does this exhibit establish about the sequence of events, and what are you assuming?',
    'Could this exhibit fit a different account of the scene? Explain which detail would distinguish the two.',
    'Where does this exhibit fit into your timeline, and which event gives it a place there?'
  ], [
    'What must be true about the route for this exhibit to bear on the alibi?',
    'How could a truthful witness account for this exhibit and still be mistaken?',
    'What would you ask the witness about this exhibit to test the alibi?',
    'Suppose this exhibit proved unreliable. Which other observation would you use to test the route?'
  ], [
    'Offer a second reading of the fragment. How does this exhibit help you choose between them?',
    'What can you infer from this exhibit without supplying the missing words?',
    'Which part of your reading of the ninth name depends most on this exhibit?',
    'What would you look for on the missing half of the page to test your reading of this exhibit?'
  ], [
    'How does this exhibit distinguish an apparent motive from a genuine risk to the suspect?',
    'Who else might have feared the midnight announcement, given this exhibit?',
    'What would you need to learn about this exhibit before treating it as proof of motive?',
    'How would you explain this exhibit if the apparent motive were genuine?'
  ], [
    'Act for the defence. What innocent explanation could account for this exhibit?',
    'Which part of your accusation would change if this exhibit had been planted?',
    'How does this exhibit help distinguish the person who acted from someone who merely benefited?',
    'Which other entry in the record most strongly challenges your interpretation of this exhibit?'
  ]
];

function examineCase(file, record, fingerprint) {
  const { number, entries } = record || {};
  const invalid = { error: 'This record is incomplete. Reopen the case file.', field: 'record' };
  if (!/^[0-9A-F]{10}$/.test(typeof number === 'string' ? number : '') ||
      !Array.isArray(entries) || entries.length > file.prompts.length) return invalid;

  let previous = number;
  const used = new Set();
  function check(value, min, max, name) {
    if (typeof value !== 'string' || value.length > max) return 'Check the length of your ' + name + '.';
    const words = value.normalize('NFKC').toLowerCase().match(/[\p{L}\p{N}]+/gu) || [];
    if (words.length < min || new Set(words).size < 4 || !/\p{L}/u.test(value)) {
      return 'Write your ' + name + ' in at least ' + min + ' words of your own.';
    }
    const line = words.join(' ');
    if (used.has(line)) return 'You’ve already used that passage. Give a fresh ' + name + '.';
    used.add(line);
  }

  // Derive the next page from the entire record, never from a supplied stage,
  // unlock flag or question number. A pending examination must be the last entry.
  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i];
    if (!entry || typeof entry !== 'object') return invalid;
    const { answer, cites, reason, reply } = entry;
    const answerError = check(answer, 6, 2400, 'finding');
    if (answerError) return { error: answerError, field: 'answer', index: i };
    if (!Array.isArray(cites) || cites.length !== 2 || cites[0] === cites[1] ||
        !cites.every(code => file.exhibits.includes(code))) {
      return { error: 'Attach two different exhibits from the register.', field: 'choose', index: i };
    }
    const reasonError = check(reason, 8, 1600, 'explanation');
    if (reasonError) return { error: reasonError, field: 'reason', index: i };

    // The random case number keeps the draw stable on a refresh. The hosted
    // edition also binds a follow-up to the statement and the previous replies.
    const ordered = cites.slice().sort();
    const receipt = fingerprint?.(JSON.stringify([previous, i, answer, ordered, reason]));
    const draw = parseInt(receipt ? receipt.slice(0, 2) : number.slice(i * 2, i * 2 + 2), 16);
    const exhibit = ordered[draw % 2];
    const prompt = examination[i][(draw >> 1) % examination[i].length];
    if (entry.challenge !== undefined || reply !== undefined) {
      if (entry.challenge?.exhibit !== exhibit || entry.challenge?.prompt !== prompt ||
          entry.challenge?.receipt !== receipt) return invalid;
    }
    if (reply === undefined) {
      if (i !== entries.length - 1) return invalid;
      return { index: i, question: file.prompts[i], challenge: { exhibit, prompt, receipt } };
    }
    const replyError = check(reply, 6, 1600, 'reply');
    if (replyError) return { error: replyError, field: 'reply', index: i };
    previous = [receipt, reply];
  }
  return { index: entries.length, question: file.prompts[entries.length] ?? null };
}

if (typeof module !== 'undefined') module.exports = examineCase;
