import { casePath, coverPath, issueNumber } from './catalogue.mjs';
import { deskTheoryPath } from './routes.mjs';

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

function frame(body, { config, path, section, title, entry, unlisted = false, desk = false }) {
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
  <meta name="theme-color" content="${desk ? '#24170e' : '#f5efe3'}">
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
${desk ? '  <link rel="preload" href="/static/desk.webp" as="image" type="image/webp" fetchpriority="high">\n' : ''}  <link rel="preload" href="/static/Garamond-Regular.woff" as="font" type="font/woff" crossorigin>
  <link rel="stylesheet" href="/static/site.css">
${desk ? '  <link rel="stylesheet" href="/static/desk.css">\n' : ''}</head>
<body${desk ? ' class="desk-page"' : ''}>
${desk ? `  <main id="main">${body}</main>` : `  <a class="skip-link" href="#main">Skip to content</a>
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
  </footer>`}
</body>
</html>
`;
}

export function home(entries, config) {
  const [latest, ...pastCases] = entries;
  const masthead = 'The Ballygunge Gazette';
  const headline = 'New Detective in town';
  const photographed = latest?.slug === 'black-ledger';
  const journalCases = entries.map(entry => ({
    id: entry.id, title: entry.title, issue: issueNumber(entry), reader: entry.reader.url, path: casePath(entry)
  }));
  return frame(`
    <section class="desk" data-desk aria-labelledby="desk-title">
      <h1 class="visually-hidden" id="desk-title">RJ Mysteries · The detective’s desk</h1>
      <span class="desk__wordmark" aria-hidden="true">RJ Mysteries</span>
      ${latest ? `<canvas class="desk__canvas" aria-hidden="true" data-cover="${coverPath(latest)}" data-title="${escape(latest.title)}" data-issue="${issue(latest)}" data-setting="${escape(latest.setting)}"${photographed ? ' data-liner="/static/black-ledger-liner.webp" data-dossier="/static/black-ledger-dossier.webp"' : ''}></canvas>
      <a class="desk__object desk__object--case${photographed ? ' desk__object--photo' : ''}" href="${casePath(latest)}" data-prop="case">
        ${photographed ? '<img src="/static/black-ledger-folder.webp" alt="" width="675" height="900">' : ''}
        <span><small>Latest case · ${issue(latest)}</small>${escape(latest.title)}</span>
      </a>` : '<p class="desk__slip">The first case is coming soon.</p>'}
      <a class="desk__object desk__object--archive" href="/archive" data-prop="archive">
        <img src="/static/archive-ledger.webp" alt="" width="675" height="900">
        <span>Case archive</span>
      </a>
      <a class="desk__object desk__object--newspaper" href="/account" data-prop="newspaper" aria-label="Account. ${headline}">
        <span class="desk__gazette" aria-hidden="true">
          <span class="desk__gazette-masthead">${masthead}</span>
          <span class="desk__gazette-leaf">
            <span class="desk__gazette-headline">${headline}</span>
            <img src="/static/mystery-figure.webp" alt="" width="384" height="256">
          </span>
        </span>
        <span class="desk__account-label" aria-hidden="true">Account</span>
      </a>
      <button class="desk__journal-cover" type="button" data-journal-open aria-haspopup="dialog" aria-controls="desk-journal">
        <span>My Journal</span>
      </button>
      <dialog class="desk__journal" id="desk-journal" aria-labelledby="desk-journal-title" data-cases="${escape(JSON.stringify(journalCases))}">
        <div class="journal-spread" data-journal-spread>
          <section class="journal-index" aria-label="Case list">
            <h2 id="desk-journal-title">My Journal</h2>
            <p data-journal-status role="status"></p>
            <ol class="journal-cases" data-journal-cases></ol>
          </section>
          <section class="journal-page" aria-label="Case entry">
            <button class="desk__return journal-back" type="button" data-journal-back>Back to cases</button>
            <div data-journal-page></div>
          </section>
          <form method="dialog" class="journal-close">
            <button class="desk__return" type="submit">Close journal</button>
          </form>
        </div>
      </dialog>
      ${latest ? `<section class="desk__book desk__case-file${photographed ? ' desk__case-file--photo' : ''}" id="desk-case" data-desk-panel="case" aria-labelledby="desk-case-title" hidden>
        <div class="desk__book-cover" aria-hidden="true">
          <div class="desk__book-front"><span>${escape(latest.title)}</span></div>
          <div class="desk__book-liner"></div>
        </div>
        <div class="desk__case-note">
          <div class="desk__case-briefing" data-case-briefing>
            ${photographed ? `<figure class="desk__case-art">
              <img class="desk__case-engraving" src="${coverPath(latest)}" alt="${escape(latest.cover.alt)}" width="${latest.cover.width}" height="${latest.cover.height}" loading="lazy" decoding="async">
              <figcaption>${escape(latest.cover.caption)}</figcaption>
              <img class="desk__case-seal" src="/media/black-ledger/reader/assets/seal.webp" alt="" width="320" height="320" loading="lazy" decoding="async">
            </figure>` : ''}
            <div class="desk__case-content">
              <p class="desk__case-issue">${issue(latest)} · ${escape(latest.setting)}</p>
              <h2 id="desk-case-title" tabindex="-1">${escape(latest.title)}</h2>
              <p class="desk__case-genre">${escape(latest.genre)}</p>
              <p>${escape(latest.teaser)}</p>
              ${latest.reader.url ? `<div class="desk__start">${button('Start case', exhibitLink(latest.reader, latest.reader.start))}</div>` : ''}
              ${caseTools(latest, { includeEvidence: false })}
            </div>
            <div class="desk__actions">
              <button class="desk__return" type="button" data-close-desk>Back to desk</button>
              ${button('Investigate', casePath(latest))}
            </div>
          </div>
          ${dossierPage('theory', 'Draft a theory', `
            <div data-theory-editor data-desk-theory-editor>
              ${theoryEditor(latest, deskTheoryPath)}
            </div>`)}
          ${dossierPage('discussion', 'Case discussion', `
            <div class="discussion" ${discussionAttributes(latest)} data-desk-discussion>
              ${discussionContent(latest, { desk: true })}
            </div>`)}
        </div>
        <div class="desk__case-turn" data-case-turn aria-hidden="true" hidden></div>
      </section>` : ''}
      <section class="desk__book desk__archive-book" id="desk-archive" data-desk-panel="archive" aria-labelledby="desk-archive-title" hidden>
        <div class="desk__book-cover">
          <div class="desk__book-front" aria-hidden="true"></div>
          <header class="desk__book-liner desk__archive-heading">
            <h2 id="desk-archive-title" tabindex="-1">Case archive</h2>
          </header>
        </div>
        <div class="desk__archive-entries">
          ${pastCases.length ? `<ol class="desk__index">${pastCases.map(entry => `<li><a href="${casePath(entry)}"><small>${issueNumber(entry)}</small>${escape(entry.title)} <span aria-hidden="true">↗</span></a></li>`).join('')}</ol>` : '<p>Past cases will appear here when a new case is published.</p>'}
          <button class="desk__return" type="button" data-close-desk>Back to desk</button>
        </div>
      </section>
      <section class="desk__newspaper" id="desk-account" data-desk-panel="newspaper" aria-labelledby="desk-account-title" hidden>
        <div class="desk__news-front">
          <p class="desk__news-masthead">${masthead}</p>
          <p class="desk__news-headline" data-gazette-headline>${headline}</p>
          <img src="/static/mystery-figure.webp" alt="A silhouetted figure in a hat and overcoat" width="384" height="256">
        </div>
        <div class="desk__news-leaf">
          <div class="desk__news-account account-screen" data-account-screen data-desk-account>
            <header class="desk__news-header">
              <h2 id="desk-account-title" tabindex="-1">Your account</h2>
              <button class="desk__return" type="button" data-close-desk>Fold newspaper</button>
            </header>
            ${accountControls({ desk: true })}
          </div>
        </div>
      </section>
    </section>
    <script src="/static/account-store.js" defer></script>
    <script type="module" src="/static/desk.js"></script>`, { config, path: '/', section: 'home', entry: latest, desk: true });
}

export function archive(entries, config) {
  return frame(`
    <header class="introduction introduction--left">
      <p class="kicker">RJ Mysteries</p>
      <h1>Case archive</h1>
      <p class="lede">Past cases, newest first.</p>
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
      </li>`).join('')}</ol>` : '<p class="empty">Past cases will appear here when a new case is published.</p>'}`,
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

function dossierPage(page, title, content) {
  return `<section class="desk__dossier-page" data-case-page="${page}" aria-labelledby="desk-${page}-title" hidden>
    <header class="desk__dossier-header">
      <button class="desk__return" type="button" data-return-to-briefing>← Case briefing</button>
      <h2 id="desk-${page}-title" tabindex="-1">${title}</h2>
    </header>
    <div class="desk__dossier-content">${content}</div>
  </section>`;
}

function caseTools(entry, { includeEvidence = true } = {}) {
  const path = casePath(entry);
  const { reader } = entry;
  const count = reader.exhibits.reduce((total, group) => total + group.ids.length, 0);
  return `<section class="case-tools" aria-label="Investigation tools">
      ${includeEvidence && reader.url ? `<details class="exhibits">
        <summary><span>Evidence index</span><span class="kicker">${count} exhibits</span></summary>
        <div class="exhibits__groups">${reader.exhibits.map(group => `<div>
          <h2>${escape(group.label)}</h2>
          <ul>${group.ids.map(id => `<li><a href="${escape(exhibitLink(reader, 'exhibit-' + id))}" aria-label="Exhibit ${escape(id)}">${escape(id)}</a></li>`).join('')}</ul>
        </div>`).join('')}</div>
      </details>` : ''}
      <a class="case-tools__link" href="${path}/theory"${includeEvidence ? '' : ' data-turn-to="theory"'}>Draft a theory <span aria-hidden="true">→</span></a>
      <a class="case-tools__link" href="${path}/discussion"${includeEvidence ? '' : ' data-turn-to="discussion"'}>Case discussion <span aria-hidden="true">→</span></a>
    </section>`;
}

export function caseLanding(entry, config) {
  const path = casePath(entry);
  const { reader } = entry;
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
    ${caseTools(entry)}
    <script src="/static/site.js" defer></script>`, { config, path, title: entry.title, entry });
}

function theoryEditor(entry, returnPath) {
  const path = casePath(entry);
  const options = entry.reader.exhibits.map(group => `<optgroup label="${escape(group.label)}">
    ${group.ids.map(id => `<option>${escape(id)}</option>`).join('')}
  </optgroup>`).join('');
  const accountPath = '/account?next=' + encodeURIComponent(returnPath ?? path + '/theory');
  return `<p class="draft-account"><a href="${accountPath}" data-account-link${returnPath ? ` data-account-return="${escape(returnPath)}"` : ''}>Save across devices</a></p>
      <p class="draft-account" role="status" data-theory-loading>Opening your draft…</p>
      ${returnPath ? '<button class="text-button draft-account" type="button" data-restore-theory hidden>Use the draft from before sign-in</button>' : ''}
      <div class="sync-notice" data-sync hidden>
        <p role="status" data-sync-status></p>
        <button class="text-button" type="button" data-sync-retry hidden>Retry sync</button>
        <button class="text-button" type="button" data-sync-reload hidden>Use account version</button>
      </div>
      <noscript><p>Enable JavaScript to save a draft in this browser.</p></noscript>
      ${entry.reader.draftImport ? `<details class="report-import" data-report-import="${escape(entry.reader.draftImport)}" hidden>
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
              <option value="">${returnPath ? 'Choose…' : 'Select an exhibit'}</option>${options}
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
      </dialog>`;
}

export function theory(entry, config) {
  const path = casePath(entry);
  return frame(`
    ${caseBack(path, escape(entry.title))}
    <section class="reading-column" data-theory-editor>
      <header class="introduction introduction--left">
        <p class="kicker">${issue(entry)} <span aria-hidden="true">/</span> ${escape(entry.title)}</p>
        <h1>Draft a theory</h1>
        <p class="lede">Develop your theory and keep it private while you work.</p>
      </header>
      ${theoryEditor(entry)}
    </section>
    <script src="/static/account-store.js" defer></script>
    <script type="module" src="/static/theory-publish.js"></script>`,
    { config, path: path + '/theory', title: 'Draft a theory', entry, unlisted: true });
}

function accountControls({ desk = false } = {}) {
  return `<div class="account-actions">
        <button type="button" class="button" data-sign-in hidden>Continue with Google <span aria-hidden="true">→</span></button>
        <button type="button" class="button button--outline" data-sign-out hidden>Sign out</button>
        ${desk ? '' : '<a href="/" class="button button--outline" data-return>Continue reading <span aria-hidden="true">→</span></a>'}
      </div>
      <p class="account-status" role="status" data-account-status></p>
      <div class="account-panel account-profile" data-profile hidden>
        <img class="account-profile__photo" data-profile-photo alt="Profile photo" width="80" height="80" hidden>
        <dl class="account-profile__details">
          <div><dt>Name</dt><dd data-profile-name></dd></div>
          <div><dt>Email</dt><dd data-profile-email></dd></div>
          <div><dt>Cases solved</dt><dd data-profile-cases></dd></div>
        </dl>
        <form data-profile-form>
          <label>Date of birth <input type="date" name="birthDate" autocomplete="bday"></label>
          <label>Short bio <textarea name="bio" rows="3" maxlength="280"></textarea></label>
          <button class="button button--outline" type="submit">Save profile</button>
        </form>
        <form data-avatar-form hidden>
          <label>Profile photo <input type="file" name="picture" accept="image/jpeg,image/png,image/webp" required></label>
          <button class="button button--outline" type="submit">Upload photo</button>
        </form>
        <p data-avatar-unavailable hidden>Profile photo uploads are unavailable here.</p>
        <p role="status" data-profile-status></p>
      </div>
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
      <noscript><p>Enable JavaScript to sign in. You can still open the casebook as a guest.</p></noscript>`;
}

export function accountPage(config) {
  return frame(`
    <section class="reading-column account-screen" data-account-screen>
      <header class="introduction introduction--left">
        <p class="kicker">RJ Mysteries</p>
        <h1>Your account</h1>
        <p class="lede">Resume your case, notes, and theory draft on another device.</p>
      </header>
      ${accountControls()}
    </section>
    <script src="/static/account-store.js" defer></script>
    <script type="module" src="/static/account-screen.js"></script>`,
  { config, path: '/account', section: 'account', title: 'Your account', unlisted: true });
}

function discussionAttributes(entry) {
  return `data-discussion="${escape(entry.id)}" data-case-path="${casePath(entry)}" data-reader="${escape(entry.reader.url || '')}"`;
}

function discussionContent(entry, { desk = false } = {}) {
  const path = casePath(entry);
  const caseExhibits = entry.reader.exhibits.flatMap(group => group.ids);
  const options = caseExhibits.map(id => `<option>${escape(id)}</option>`).join('');
  const gateHeading = desk ? 'h3' : 'h2';
  return `<div class="spoiler-gate" data-spoiler-gate>
        <${gateHeading}>Spoilers ahead</${gateHeading}>
        <p>Publish your opening theory to unlock discussion for this case.</p>
        <div class="actions">
          <a class="button" href="${path}/theory"${desk ? ' data-turn-to="theory"' : ''}>Draft a theory<span aria-hidden="true">→</span></a>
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
          <select id="reply-exhibit-${number}" data-reply-exhibit><option value="">${desk ? 'Choose…' : 'Select an exhibit'}</option>${options}</select>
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
      </dialog>`;
}

export function discussion(entry, config) {
  const path = casePath(entry);
  return frame(`
    ${caseBack(path, escape(entry.title))}
    <section class="reading-column discussion" ${discussionAttributes(entry)}>
      <header class="introduction introduction--left">
        <p class="kicker">${issue(entry)} <span aria-hidden="true">/</span> ${escape(entry.title)}</p>
        <h1>Case discussion</h1>
      </header>
      ${discussionContent(entry)}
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
