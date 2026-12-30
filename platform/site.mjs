import { publishedCases, casePath, coverPath } from './catalogue.mjs';
import { accountPage, archive, caseLanding, discussion, home, moderationPage, notFound, theory } from './pages.mjs';

export function makeSite() {
  const entries = publishedCases();
  const port = Number(process.env.PORT || 4321);
  const configuredOrigin = process.env.SITE_ORIGIN;
  const vercelOrigin = process.env.VERCEL_URL && 'https://' + process.env.VERCEL_URL;
  const origin = new URL(configuredOrigin || vercelOrigin || 'http://127.0.0.1:' + port);
  const production = process.env.VERCEL_ENV === 'production';
  const config = { origin, noindex: !production };

  if (production && (!configuredOrigin || origin.protocol !== 'https:')) {
    throw new Error('Set SITE_ORIGIN to the public HTTPS origin before building production.');
  }

  const pages = new Map([
    ['/', home(entries, config)],
    ['/archive', archive(entries.slice(1), config)],
    ['/account', accountPage(config)],
    ['/404', notFound(config)]
  ]);
  const assets = new Map([
    ['/robots.txt', new URL('./public/robots.txt', import.meta.url)],
    ['/favicon.png', new URL('./public/favicon.png', import.meta.url)],
    ['/static/site.css', new URL('./public/site.css', import.meta.url)],
    ['/static/site.js', new URL('./public/site.js', import.meta.url)],
    ['/static/desk.css', new URL('./public/desk.css', import.meta.url)],
    ['/static/desk.js', new URL('./public/desk.js', import.meta.url)],
    ['/static/desk-scene.js', new URL('./public/desk-scene.js', import.meta.url)],
    ['/static/journal.js', new URL('./public/journal.js', import.meta.url)],
    ['/static/my-journal.webp', new URL('./public/my-journal.webp', import.meta.url)],
    ['/static/desk.webp', new URL('./public/desk-journal-corner.webp', import.meta.url)],
    ['/static/desk-journal-corner.webp', new URL('./public/desk-journal-corner.webp', import.meta.url)],
    ['/static/archive-ledger.webp', new URL('./public/archive-ledger-low-label.webp', import.meta.url)],
    ['/static/archive-spread.webp', new URL('./public/archive-spread.webp', import.meta.url)],
    ['/static/black-ledger-folder.webp', new URL('./public/black-ledger-folder-rectangular.webp', import.meta.url)],
    ['/static/black-ledger-liner.webp', new URL('./public/black-ledger-liner-rectangular.webp', import.meta.url)],
    ['/static/black-ledger-dossier.webp', new URL('./public/black-ledger-dossier-paper.webp', import.meta.url)],
    ['/static/mystery-figure.webp', new URL('./public/mystery-figure.webp', import.meta.url)],
    ['/static/account-store.js', new URL('./public/account-store.js', import.meta.url)],
    ['/static/account-screen.js', new URL('./public/account-screen.js', import.meta.url)],
    ['/static/routes.js', new URL('./routes.mjs', import.meta.url)],
    ['/static/theories.js', new URL('./public/theories.js', import.meta.url)],
    ['/static/theory-publish.js', new URL('./public/theory-publish.js', import.meta.url)],
    ['/static/discussion-screen.js', new URL('./public/discussion-screen.js', import.meta.url)],
    ['/static/moderation-screen.js', new URL('./public/moderation-screen.js', import.meta.url)],
    ['/static/Garamond-Regular.woff', new URL('../dist/assets/Garamond-Regular.woff', import.meta.url)],
    ['/static/Garamond-Italic.woff', new URL('../dist/assets/Garamond-Italic.woff', import.meta.url)],
    ['/static/garamond-OFL.txt', new URL('../dist/assets/garamond-OFL.txt', import.meta.url)]
  ]);

  for (const entry of entries) {
    const path = casePath(entry);
    pages.set(path, caseLanding(entry, config));
    pages.set(path + '/theory', theory(entry, config));
    pages.set(path + '/discussion', discussion(entry, config));
    pages.set(path + '/moderation', moderationPage(entry, config));
    if (entry.reader.render) {
      pages.set(entry.reader.url, entry.reader.render(config));
      for (const [url, source] of entry.reader.assets) assets.set(url, source);
    }
    assets.set(coverPath(entry), entry.cover.file);
    assets.set(coverPath(entry, true), entry.cover.shareFile);
  }

  return { pages, assets, port };
}
