import blackLedger from './cases/black-ledger/case.mjs';

const cases = [blackLedger];

export function publishedCases(date = new Date()) {
  const today = date.toISOString().slice(0, 10);
  return cases.filter(entry => entry.publishedOn <= today)
    .sort((a, b) => b.publishedOn.localeCompare(a.publishedOn) || b.issue - a.issue);
}

export function activeCase(id) {
  return publishedCases().find(entry => entry.id === id);
}

export function casePath(entry) {
  return '/cases/' + entry.slug;
}

export function issueNumber(entry) {
  return String(entry.issue).padStart(3, '0');
}

export function coverPath(entry, share = false) {
  return '/media/' + entry.slug + (share ? '/share.jpg' : '/cover.webp');
}
