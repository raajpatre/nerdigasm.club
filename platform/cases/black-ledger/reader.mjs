import { readFileSync } from 'node:fs';

const legacy = new URL('../../../dist/', import.meta.url);
const media = '/media/black-ledger/reader/';

export const readerAssets = new Map([
  [media + 'paper.css', new URL('reader.css', legacy)],
  [media + 'reader.css', new URL('./reader.css', import.meta.url)],
  [media + 'investigation.js', new URL('investigation.js', legacy)],
  [media + 'reader.js', new URL('./reader.js', import.meta.url)],
  [media + 'report-draft.js', new URL('./report-draft.js', import.meta.url)]
]);

for (const file of [
  'Garamond-Regular.woff', 'Garamond-Medium.woff', 'Garamond-SemiBold.woff', 'Garamond-Italic.woff',
  'paper.png', 'seal.webp'
]) {
  readerAssets.set(media + 'assets/' + file, new URL('assets/' + file, legacy));
}

export function casebookMarkup() {
  // build.py generates this wrapper from the visible manuscript. The legacy
  // index and its device notice are outside this source.
  const source = readFileSync(new URL('casebook.js', legacy), 'utf8');
  const lines = source.match(/^openCasebook\((\[[\s\S]*\])\.join\("\\n"\)\);\s*$/);
  if (!lines) throw new Error('Rebuild the Black Ledger casebook from ledger.tex.');
  return JSON.parse(lines[1]).join('\n')
    .replace('<main>', '<main id="casebook" tabindex="-1">')
    .replace('<a href="#questions">Questions</a>', '<a href="#questions">Detective’s report</a>\n        <a href="/account" data-account-link>Account</a>')
    .replace('src="assets/house.webp"', 'src="/media/black-ledger/cover.webp"')
    .replaceAll('src="assets/', 'src="' + media + 'assets/')
    .replace('<p data-exhibit="C01">', '<p data-exhibit="C01"><span class="opening-exhibit-label">Exhibit C01</span>')
    .replace(/data-exhibit="([A-Z]\d{2})"/g, 'id="exhibit-$1" data-exhibit="$1"')
    .replace('The registry checks your filed responses each time you open this case. Your private notes stay on this device.',
      'The registry checks submitted statements. Your notes and unfiled responses are private.');
}

export function renderReaderShell(config) {
  const symbols = readFileSync(new URL('./assets/symbols.svg', import.meta.url), 'utf8');
  const canonical = new URL('/cases/black-ledger', config.origin);

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="theme-color" content="#fff8e9">
  <meta name="robots" content="noindex, nosnippet">
  <title>Black Ledger Casebook | Nerdigasm.club</title>
  <link rel="canonical" href="${canonical.href}">
  <link rel="icon" href="/favicon.png" type="image/png">
  <link rel="preload" as="font" type="font/woff" href="${media}assets/Garamond-Regular.woff" crossorigin>
  <link rel="stylesheet" href="${media}paper.css">
  <link rel="stylesheet" href="${media}reader.css">
  <script src="/static/account-store.js" defer></script>
  <script src="${media}investigation.js" defer></script>
  <script src="${media}reader.js" defer></script>
</head>
<body>
  <a class="skip-casebook" href="#casebook">Skip to casebook</a>
  ${symbols}
  <section class="reader-loading" data-reader-loading aria-labelledby="reader-title">
    <h1 id="reader-title">Black Ledger</h1>
    <p role="status">Opening the casebook…</p>
    <button type="button" class="ink-link" hidden>Try again</button>
    <a class="ink-link" href="/cases/black-ledger">Return to the case file</a>
  </section>
  <aside class="reader-sync" data-sync hidden>
    <p role="status" data-sync-status></p>
    <button type="button" class="ink-link" data-sync-retry hidden>Retry sync</button>
    <button type="button" class="ink-link" data-sync-reload hidden>Use account version</button>
  </aside>
  <noscript><p class="script-notice">Enable JavaScript to use the notebook and file your detective’s report.</p></noscript>
</body>
</html>
`;
}
