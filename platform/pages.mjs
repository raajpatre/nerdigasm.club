import { casePath, coverPath, issueNumber } from './catalogue.mjs';

const site = 'RJ Mysteries';
const description = 'A weekly publication of handcrafted murder mysteries. Read the evidence, follow your suspicions, and make your case.';
const dateFormat = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC'
});

function escape(value) {
  return String(value).replace(/[&<>"']/g, character =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]);
}

function button(label, href, secondary = false) {
  return `<a class="button${secondary ? ' button--outline' : ''}" href="${escape(href)}">${label}<span aria-hidden="true">→</span></a>`;
}

function issue(entry) {
  return 'Case ' + issueNumber(entry);
}

function credit(entry) {
  return `<span>By ${escape(entry.author)}</span><time datetime="${escape(entry.publishedOn)}">${dateFormat.format(new Date(entry.publishedOn))}</time>`;
}

function illustration(entry, eager = false) {
  return `<figure class="illustration">
    <img src="${coverPath(entry)}" alt="${escape(entry.cover.alt)}" width="${entry.cover.width}" height="${entry.cover.height}" ${eager ? 'fetchpriority="high"' : 'loading="lazy" decoding="async"'}>
    <figcaption>${escape(entry.cover.caption)}</figcaption>
  </figure>`;
}

function frame(body, { config, path, section, title, entry, unlisted = false }) {
  const pageTitle = title ? title + ' | ' + site : site + ' | Weekly Murder Mysteries';
  const shareTitle = entry ? issue(entry) + ' · ' + entry.title + ' | ' + site : pageTitle;
  const summary = entry?.teaser ?? description;
  const canonical = new URL(entry && unlisted ? casePath(entry) : path, config.origin).href;
  const image = entry && new URL(coverPath(entry, true), config.origin).href;
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="theme-color" content="#f5efe3">
  <title>${escape(pageTitle)}</title>
  <meta name="description" content="${escape(summary)}">
  <link rel="canonical" href="${escape(canonical)}">
  ${config.noindex || unlisted ? '<meta name="robots" content="noindex">' : ''}
  <meta property="og:type" content="website">
  <meta property="og:site_name" content="${site}">
  <meta property="og:title" content="${escape(shareTitle)}">
  <meta property="og:description" content="${escape(summary)}">
  <meta property="og:url" content="${escape(canonical)}">
  ${image ? `<meta property="og:image" content="${escape(image)}">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta property="og:image:alt" content="${escape(entry.cover.alt)}">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="${escape(shareTitle)}">
  <meta name="twitter:description" content="${escape(summary)}">
  <meta name="twitter:image" content="${escape(image)}">
  <meta name="twitter:image:alt" content="${escape(entry.cover.alt)}">` : ''}
  <link rel="icon" href="/favicon.png" type="image/png">
  <link rel="preload" href="/static/Garamond-Regular.woff" as="font" type="font/woff" crossorigin>
  <link rel="stylesheet" href="/static/site.css">
</head>
<body>
  <a class="skip-link" href="#main">Skip to content</a>
  <header class="masthead">
    <div class="wrap masthead__inner">
      <a class="wordmark" href="/"><span class="monogram" aria-hidden="true">RJ</span><span>RJ Mysteries</span></a>
      <nav aria-label="Main">
        <a href="/"${section === 'home' ? ' aria-current="page"' : ''}>Latest issue</a>
        <a href="/archive"${section === 'archive' ? ' aria-current="page"' : ''}>Archive</a>
        <a href="/account"${section === 'account' ? ' aria-current="page"' : ''}>Account</a>
      </nav>
    </div>
  </header>
  <main id="main" class="wrap">${body}</main>
  <footer class="footer">
    <div class="wrap footer__inner">
      <a href="/" class="footer__brand">RJ Mysteries</a>
      <a href="/archive">Case archive <span aria-hidden="true">↗</span></a>
    </div>
  </footer>
</body>
</html>
`;
}

export function home(entries, config) {
  const latest = entries[0];
  return frame(`
    <section class="introduction">
      <p class="kicker ruled">A weekly murder mystery</p>
      <h1>The case is <em>yours.</em></h1>
      <p class="lede">Read the evidence, follow your suspicions, and make your case.</p>
    </section>
    ${latest ? `<section class="feature" aria-labelledby="feature-title">
      <div class="feature__content">
        <p class="kicker feature__issue"><span class="issue-dot"></span> Latest issue <span aria-hidden="true">/</span> ${issue(latest)}</p>
        <h2 id="feature-title">${escape(latest.title)}</h2>
        <p class="kicker setting">${escape(latest.setting)} <span aria-hidden="true">·</span> ${escape(latest.genre)}</p>
        <p class="teaser">${escape(latest.teaser)}</p>
        ${button('Open case file', casePath(latest))}
        <p class="credit">${credit(latest)}</p>
      </div>
      <div class="feature__art">${illustration(latest, true)}</div>
    </section>` : '<p class="empty">The first case is coming soon.</p>'}
    <section class="archive-link" aria-labelledby="archive-title">
      <h2 id="archive-title">The case archive</h2>
      ${button('Browse all cases', '/archive', true)}
    </section>`, { config, path: '/', section: 'home', entry: latest });
}

export function archive(entries, config) {
  return frame(`
    <header class="introduction introduction--left">
      <p class="kicker">RJ Mysteries</p>
      <h1>Case archive</h1>
      <p class="lede">Every published mystery, newest first.</p>
    </header>
    ${entries.length ? `<ol class="archive-grid">${entries.map(entry => `
      <li>
        <article class="archive-card">
          <div class="archive-card__art">${illustration(entry)}</div>
          <div class="archive-card__content">
            <p class="kicker">${issue(entry)} <span aria-hidden="true">·</span> ${escape(entry.genre)}</p>
            <h2><a href="${casePath(entry)}">${escape(entry.title)}</a></h2>
            <p>${escape(entry.teaser)}</p>
            <p class="credit">${credit(entry)}</p>
          </div>
        </article>
      </li>`).join('')}</ol>` : '<p class="empty">The first case is coming soon.</p>'}`,
    { config, path: '/archive', section: 'archive', title: 'Case archive' });
}

function exhibitLink(reader, fragment) {
  return reader.url + '#' + fragment;
}

function shareLink(entry, config) {
  const url = new URL(casePath(entry), config.origin).href;
  return `<details class="share" data-share>
    <summary>Share case <span aria-hidden="true">↗</span></summary>
    <div class="share__panel">
      <label for="share-url">Spoiler-free case link</label>
      <input id="share-url" value="${escape(url)}" type="url" readonly>
      <div class="share__actions">
        <button class="text-button" type="button" data-copy hidden>Copy link</button>
        <button class="text-button" type="button" data-native-share hidden>Share…</button>
      </div>
      <div role="status"></div>
    </div>
  </details>`;
}

function caseBack(href = '/archive', label = 'Case archive') {
  return `<p class="back"><a href="${href}"><span aria-hidden="true">←</span> ${label}</a></p>`;
}

export function caseLanding(entry, config) {
  const path = casePath(entry);
  const { reader } = entry;
  const count = reader.exhibits.flatMap(group => group.ids).length;
  return frame(`
    ${caseBack()}
    <article class="case-file">
      <div class="case-file__content">
        <p class="kicker">${issue(entry)} <span aria-hidden="true">/</span> ${escape(entry.genre)}</p>
        <h1>${escape(entry.title)}</h1>
        <p class="kicker setting">${escape(entry.setting)}</p>
        <p class="teaser">${escape(entry.teaser)}</p>
        ${reader.url ? `<div class="actions">
          ${button('Start case', exhibitLink(reader, reader.start))}
          ${shareLink(entry, config)}
        </div>` : `
          <div class="actions"><p>The casebook link is unavailable.</p>${shareLink(entry, config)}</div>`}
        <p class="credit">${credit(entry)}</p>
      </div>
      <div class="case-file__art">${illustration(entry, true)}</div>
    </article>
    <section class="case-tools" aria-label="Investigation tools">
      ${reader.url ? `<details class="exhibits">
        <summary><span>Evidence index</span><span class="kicker">${count} exhibits</span></summary>
        <div class="exhibits__groups">${reader.exhibits.map(group => `<div>
          <h2>${escape(group.label)}</h2>
          <ul>${group.ids.map(id => `<li><a href="${escape(exhibitLink(reader, 'exhibit-' + id))}" aria-label="Exhibit ${escape(id)}">${escape(id)}</a></li>`).join('')}</ul>
        </div>`).join('')}</div>
      </details>` : ''}
      <a class="case-tools__link" href="${path}/theory">Draft a theory <span aria-hidden="true">→</span></a>
      <a class="case-tools__link" href="${path}/discussion">Case discussion <span aria-hidden="true">→</span></a>
    </section>
    <script src="/static/site.js" defer></script>`, { config, path, title: entry.title, entry });
}

export function theory(entry, config) {
  const path = casePath(entry);
  const options = entry.reader.exhibits.map(group => `<optgroup label="${escape(group.label)}">
    ${group.ids.map(id => `<option>${escape(id)}</option>`).join('')}
  </optgroup>`).join('');
  return frame(`
    ${caseBack(path, escape(entry.title))}
    <section class="reading-column">
      <header class="introduction introduction--left">
        <p class="kicker">${issue(entry)} <span aria-hidden="true">/</span> ${escape(entry.title)}</p>
        <h1>Draft a theory</h1>
        <p class="lede">Develop your theory and keep it private while you work.</p>
      </header>
      <p class="draft-account"><a href="/account?next=${path}/theory" data-account-link>Save across devices</a></p>
      <div class="sync-notice" data-sync hidden>
        <p role="status" data-sync-status></p>
        <button class="text-button" type="button" data-sync-retry hidden>Retry sync</button>
        <button class="text-button" type="button" data-sync-reload hidden>Use account version</button>
      </div>
      <noscript><p>Enable JavaScript to save a draft in this browser.</p></noscript>
      ${entry.reader.draftImport ? `<details class="report-import" data-report-import hidden>
        <summary>Bring in findings from your sealed report</summary>
        <a href="${escape(entry.reader.url)}#questions">Review sealed report</a>
        <ol data-findings></ol>
        <p role="status"></p>
      </details>` : ''}
      <form data-theory-form data-case-path="${path}">
        <fieldset class="draft" data-draft="${escape(entry.id)}" hidden>
          <legend class="visually-hidden">Private theory draft</legend>
          <label for="theory">What happened?</label>
          <textarea id="theory" rows="6" maxlength="6000" data-field="theory" required></textarea>
          <div class="draft__citations">${[1, 2].map(number => `<div>
            <label for="citation-${number}">Exhibit ${number}</label>
            <select id="citation-${number}" data-field="exhibit${number}" required>
              <option value="">Select an exhibit</option>${options}
            </select>
          </div>`).join('')}</div>
          <label for="challenge">Which clue challenges your theory?</label>
          <textarea id="challenge" rows="3" maxlength="2400" data-field="challenge" required></textarea>
          <p class="draft__status" role="status"></p>
          <button class="button" type="submit" data-review hidden>Review theory <span aria-hidden="true">→</span></button>
          <p class="publish-status" role="status" data-publish-status></p>
          <a class="button" href="${path}/discussion" data-open-discussion hidden>Open discussion <span aria-hidden="true">→</span></a>
        </fieldset>
      </form>
      <dialog class="theory-preview" data-theory-preview aria-labelledby="theory-preview-title">
        <h2 id="theory-preview-title">Review your opening theory</h2>
        <p class="preview-notice">Readers who unlock this case’s discussion will see this post. Once published, you can’t delete your opening theory.</p>
        <div data-preview-content></div>
        <p role="status" data-confirm-status></p>
        <div class="actions">
          <button class="button" type="button" data-confirm hidden>Publish theory and unlock discussion</button>
          <a class="button" href="/account" data-publish-sign-in hidden>Sign in to publish <span aria-hidden="true">→</span></a>
          <button class="button button--outline" type="button" data-edit-theory autofocus>Edit theory</button>
        </div>
      </dialog>
    </section>
    <script src="/static/account-store.js" defer></script>
    <script src="/static/site.js" defer></script>
    ${entry.reader.draftImport ? `<script src="${escape(entry.reader.draftImport)}" defer></script>` : ''}
    <script type="module" src="/static/theory-publish.js"></script>`,
    { config, path: path + '/theory', title: 'Draft a theory', entry, unlisted: true });
}

export function accountPage(config) {
  return frame(`
    <section class="reading-column account-screen" data-account-screen>
      <header class="introduction introduction--left">
        <p class="kicker">RJ Mysteries</p>
        <h1>Your account</h1>
        <p class="lede">Resume your case, notes, and theory draft on another device.</p>
      </header>
      <div class="account-actions">
        <button type="button" class="button" data-sign-in hidden>Continue with Google <span aria-hidden="true">→</span></button>
        <button type="button" class="button button--outline" data-sign-out hidden>Sign out</button>
        <a href="/" class="button button--outline" data-return>Continue reading <span aria-hidden="true">→</span></a>
      </div>
      <p class="account-status" role="status" data-account-status></p>
      <div class="account-actions" data-resume hidden>
        <a href="/cases/black-ledger/read#questions">Resume Black Ledger</a>
        <a href="/cases/black-ledger/theory">Open your theory draft</a>
      </div>
      <div class="account-panel" data-import-panel hidden>
        <h2>Bring your guest saves</h2>
        <p>Copy guest notes, progress, and drafts into this account. If an account save already exists, the guest copy stays on this device.</p>
        <button type="button" class="button" data-import-guest>Import guest saves</button>
      </div>
      <details class="account-panel" data-transfer hidden>
        <summary>Open in browser</summary>
        <p>In a social app, open this page in Safari or Chrome from the app’s menu. Copy your guest saves first if you started the case inside the app.</p>
        <label for="account-link">Account page link</label>
        <input type="url" id="account-link" data-browser-link readonly>
        <button type="button" class="text-button" data-copy-browser>Copy account link</button>
        <label for="guest-copy">Private guest save text</label>
        <textarea id="guest-copy" data-transfer-text rows="4" spellcheck="false" autocomplete="off"></textarea>
        <div class="account-actions">
          <button type="button" class="button button--outline" data-copy-guest>Copy guest saves</button>
          <button type="button" class="button button--outline" data-import-transfer hidden>Import pasted saves</button>
        </div>
        <p>In the system browser, sign in, reopen this panel, paste the save text, and choose <strong>Import pasted saves</strong>.</p>
      </details>
      <noscript><p>Enable JavaScript to sign in. You can still open the casebook as a guest.</p></noscript>
    </section>
    <script src="/static/account-store.js" defer></script>
    <script type="module" src="/static/account-screen.js"></script>`,
  { config, path: '/account', section: 'account', title: 'Your account', unlisted: true });
}

export function discussion(entry, config) {
  const path = casePath(entry);
  const caseExhibits = entry.reader.exhibits.flatMap(group => group.ids);
  const options = caseExhibits.map(id => `<option>${escape(id)}</option>`).join('');
  return frame(`
    ${caseBack(path, escape(entry.title))}
    <section class="reading-column discussion" data-discussion="${escape(entry.id)}" data-case-path="${path}" data-reader="${escape(entry.reader.url || '')}">
      <header class="introduction introduction--left">
        <p class="kicker">${issue(entry)} <span aria-hidden="true">/</span> ${escape(entry.title)}</p>
        <h1>Case discussion</h1>
      </header>
      <div class="spoiler-gate" data-spoiler-gate>
        <h2>Spoilers ahead</h2>
        <p>Publish your opening theory to unlock discussion for this case.</p>
        <div class="actions">
          ${button('Draft a theory', path + '/theory')}
          ${button('Investigate the case', path, true)}
        </div>
      </div>
      <p class="publication-status" role="status" data-discussion-status></p>
      <a class="discussion-back" href="${path}/discussion" data-all-theories hidden>← All theories</a>
      <div class="discussion-posts" data-thread-post></div>
      <p class="thread-notice" data-thread-locked hidden>This thread is locked.</p>
      <form class="reply-form" data-reply-form hidden>
        <label for="reply-body" data-reply-label>Reply to this theory</label>
        <textarea id="reply-body" rows="4" maxlength="4000" required></textarea>
        <div class="draft__citations">${[1, 2].map(number => `<div>
          <label for="reply-exhibit-${number}">Exhibit ${number} (optional)</label>
          <select id="reply-exhibit-${number}" data-reply-exhibit><option value="">Select an exhibit</option>${options}</select>
        </div>`).join('')}</div>
        <button class="button" type="submit">Post reply</button>
        <p role="status" data-reply-status></p>
      </form>
      <div class="discussion-toolbar" data-discussion-toolbar hidden>
        <div class="discussion-sort" role="group" aria-label="Sort theories">
          <button class="text-button" type="button" data-sort="top" aria-pressed="false">Top</button>
          <button class="text-button" type="button" data-sort="new" aria-pressed="false">New</button>
        </div>
        <a href="${path}/moderation" data-moderation-link hidden>Moderation queue</a>
      </div>
      <div class="discussion-posts" data-theories></div>
      <button class="button button--outline" type="button" data-more-theories hidden>Load more theories</button>
      <dialog class="theory-preview" data-report-dialog aria-labelledby="report-dialog-title">
        <form>
          <h2 id="report-dialog-title">Report this post</h2>
          <p class="preview-notice">Your report goes to this case’s moderators.</p>
          <label for="report-reason">Reason for reporting</label>
          <textarea id="report-reason" rows="4" maxlength="1200" required autofocus></textarea>
          <p role="status" data-report-status></p>
          <div class="actions">
            <button class="button" type="submit">Send report</button>
            <button class="button button--outline" type="button" data-cancel-report>Cancel</button>
          </div>
        </form>
      </dialog>
    </section>
    <script type="module" src="/static/discussion-screen.js"></script>`,
  { config, path: path + '/discussion', title: 'Case discussion', entry, unlisted: true });
}

export function moderationPage(entry, config) {
  const path = casePath(entry);
  return frame(`
    ${caseBack(path + '/discussion', 'Case discussion')}
    <section class="reading-column discussion" data-moderation="${escape(entry.id)}" data-case-path="${path}">
      <header class="introduction introduction--left">
        <p class="kicker">${issue(entry)} <span aria-hidden="true">/</span> ${escape(entry.title)}</p>
        <h1>Moderation queue</h1>
      </header>
      <p class="publication-status" role="status" data-moderation-status>Moderator access required.</p>
      <div data-moderation-content hidden>
        <section class="moderation-section">
          <h2>Open reports</h2>
          <div class="discussion-posts" data-reports></div>
        </section>
        <section class="moderation-section">
          <h2>Hidden posts and locked threads</h2>
          <div class="discussion-posts" data-managed></div>
        </section>
        <section class="moderation-section">
          <h2>Recent actions</h2>
          <ul class="moderation-log" data-actions></ul>
        </section>
      </div>
    </section>
    <script type="module" src="/static/moderation-screen.js"></script>`,
  { config, path: path + '/moderation', title: 'Moderation queue', entry, unlisted: true });
}

export function notFound(config) {
  return frame(`
    <section class="introduction introduction--left">
      <h1>Case file missing</h1>
      <p class="lede">This page could not be found.</p>
      ${button('Browse the archive', '/archive')}
    </section>`, { config, path: '/404', title: 'Page not found', unlisted: true });
}
