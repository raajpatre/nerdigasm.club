'use strict';

// Direct file previews and the single-file edition share the same rules.
// A hosted reader never falls back to downloading the question bank.
async function consultRegistry(record) {
  if (typeof offlineRegistry === 'function') return offlineRegistry(record);
  if (location.protocol === 'file:') {
    if (typeof caseFile === 'undefined' || typeof examineCase === 'undefined') {
      await Promise.all(['api/_questions.js', 'api/_inquiry.js'].map(src =>
        new Promise((resolve, reject) => {
          const script = document.createElement('script');
          Object.assign(script, { src, onload: resolve, onerror: reject });
          document.head.append(script);
        })
      ));
    }
    return examineCase(caseFile, record);
  }
  const response = await fetch('/api/investigation', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(record), signal: AbortSignal.timeout(15000)
  });
  if (!response.ok && response.status !== 422) throw new Error('Registry unavailable');
  return response.json();
}

function renderAssessment({ page, question, archive }) {
  const text = (tag, value) => Object.assign(document.createElement(tag), { textContent: value });
  if (!page.score) {
    question.append(text('p', 'All five statements are on the record. Scoring is available only in the online edition.'));
    return;
  }
  const total = document.createElement('p');
  total.className = 'assessment';
  total.setAttribute('role', 'status');
  total.append(text('span', 'Inspector’s assessment'), text('strong', String(page.score.total)),
    text('span', ' out of 100'));
  question.append(total, text('p', 'Each question carries 16 marks for deductions and 4 for supporting exhibits.'),
    text('p', 'This automatic estimate may miss unusual phrasing. Reopen a statement below to review your reasoning.'));
  archive.querySelectorAll('summary').forEach((summary, index) => {
    summary.append(text('span', page.score.questions[index] + ' / 20'));
  });
}

// Keep normal scrolling, link activation and keyboard navigation available.
for (const action of ['contextmenu', 'selectstart', 'dragstart', 'copy', 'cut']) {
  document.addEventListener(action, event => event.preventDefault(), true);
}
document.addEventListener('keydown', event => {
  if (!event.ctrlKey && !event.metaKey) return;
  const key = event.key.toLowerCase();
  if (key === 'a' || key === 'p' || event.code === 'KeyP') {
    event.preventDefault();
  }
}, true);
document.addEventListener('selectionchange', () => {
  const selection = document.getSelection();
  if (selection && !selection.isCollapsed) selection.removeAllRanges();
});

// Device identity is independent of viewport width and orientation. iPadOS
// can present a Mac user agent even when an external keyboard is attached.
function isHandheld() {
  const { userAgent, userAgentData, platform, maxTouchPoints } = navigator;
  if (userAgentData?.mobile || /Android|iPhone|iPad|iPod|Mobile|Tablet|Silk\/|Kindle|PlayBook|Windows Phone|webOS|BlackBerry|IEMobile|Opera Mini/i.test(userAgent)) {
    return true;
  }
  if (maxTouchPoints > 1 && (platform === 'MacIntel' || /Macintosh/.test(userAgent))) {
    return true;
  }
  // Catch touch-only tablets requesting a desktop site. A laptop with a
  // touchscreen and a trackpad still has a fine pointer.
  return Boolean(maxTouchPoints && window.matchMedia?.('(pointer: coarse) and (hover: none)').matches
    && !window.matchMedia('(any-pointer: fine)').matches);
}

function blockedBrowser() {
  const { userAgent, userAgentData } = navigator;
  const brands = userAgentData?.brands ?? [];
  if (brands.some(({ brand }) => /^Microsoft Edge\b/i.test(brand)) ||
      /\b(?:Edg|Edge|EdgiOS|EdgA)\//i.test(userAgent)) {
    return 'Microsoft Edge';
  }
  if (brands.some(({ brand }) => /^Opera\b/i.test(brand)) ||
      /\b(?:OPR|OPiOS|OPT|OPX|Opera(?: Mini| Mobi| GX)?)\//i.test(userAgent)) {
    return 'Opera';
  }
  // Chromium browsers also include Safari/ in their user agents.
  if (/\bVersion\/[\d.]+.*\bSafari\//i.test(userAgent) &&
      !/\b(?:Chrome|Chromium|CriOS|FxiOS|DuckDuckGo)\//i.test(userAgent)) {
    return 'Safari';
  }
  return null;
}

const deviceNotice = document.getElementById('device-notice');
const handheld = isHandheld();
const browser = blockedBrowser();
// Vercel denies these requests before serving HTML. This fallback only
// controls rendering for offline copies and other static hosts.
if (/ChatGPT|GPTBot|OAI-SearchBot|OpenAI|Claude|Anthropic/i.test(navigator.userAgent)) {
  document.getElementById('notice-title').textContent = 'Case closed.';
  deviceNotice.querySelector('.notice-reason').textContent =
    'The author asks detectives to solve Black Ledger without AI assistance.';
  deviceNotice.querySelector('.notice-request').textContent =
    'Please open the case yourself on a laptop or desktop computer.';
  deviceNotice.hidden = false;
} else if (handheld || browser) {
  if (browser) {
    if (!handheld) document.getElementById('notice-title').textContent = 'Case closed.';
    deviceNotice.querySelector('.notice-reason').textContent =
      'The author of Black Ledger has blocked ' + browser + '. His reason? He just doesn’t like it.';
    deviceNotice.querySelector('.notice-request').textContent = handheld
      ? 'Please open the case in Chrome or Firefox on a laptop or desktop computer.'
      : 'Please open the case in Chrome or Firefox.';
  }
  deviceNotice.hidden = false;
} else if (typeof loadOfflineCasebook === 'function') {
  loadOfflineCasebook();
} else {
  const script = document.createElement('script');
  script.src = 'casebook.js';
  script.addEventListener('error', () => {
    deviceNotice.className = 'reader-error';
    deviceNotice.textContent = 'The case could not be loaded. Please reload the page.';
    deviceNotice.removeAttribute('aria-labelledby');
    deviceNotice.hidden = false;
  });
  document.head.append(script);
}

// Only the local build supplies this markup. A template keeps the reader
// and its interactive controls out of the page until access is granted.
function openCasebook(markup) {
  if (!deviceNotice.isConnected || !deviceNotice.hidden) return;
  const template = document.createElement('template');
  template.innerHTML = markup;
  for (const exhibit of template.content.querySelectorAll('main [data-exhibit]')) {
    exhibit.id = 'exhibit-' + exhibit.dataset.exhibit;
  }
  deviceNotice.replaceWith(template.content);
  startReader();
  // The fragment may have been resolved before the separate case script loaded.
  if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView?.();
}

function startReader() {
  const byId = id => document.getElementById(id);
  const nav = byId('chapters');
  const menu = byId('menu');
  const typeButton = document.querySelector('.type-button');
  const settings = byId('settings');
  const notebook = byId('notebook');
  const notes = notebook.querySelector('textarea');
  const storageKey = 'black-ledger:';

  function load(key) {
    try {
      return localStorage.getItem(storageKey + key);
    } catch {
      return null;
    }
  }

  function save(key, value) {
    try {
      localStorage.setItem(storageKey + key, value);
      return true;
    } catch {
      return false;
    }
  }

  function showPanel(panel) {
    menu.setAttribute('aria-expanded', String(panel === nav));
    nav.classList.toggle('open', panel === nav);
    typeButton.setAttribute('aria-expanded', String(panel === settings));
    settings.hidden = panel !== settings;
  }

  menu.addEventListener('click', () => {
    showPanel(nav.classList.contains('open') ? null : nav);
    if (nav.classList.contains('open')) nav.querySelector('a').focus();
  });
  typeButton.addEventListener('click', () => showPanel(settings.hidden ? settings : null));
  document.addEventListener('click', event => {
    if (!menu.contains(event.target) && !settings.contains(event.target) &&
        !typeButton.contains(event.target)) showPanel(null);
  });
  document.addEventListener('focusin', event => {
    if (!event.target.closest('.masthead')) showPanel(null);
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape') {
      if (!settings.hidden) typeButton.focus();
      if (nav.classList.contains('open')) menu.focus();
      showPanel(null);
    }
  });
  window.matchMedia?.('(max-width: 64rem)').addEventListener?.('change', () => showPanel(null));

  const scales = [90, 100, 110, 120, 130, 140];
  let index = scales.indexOf(Number(load('scale')));
  if (index < 0) index = 1;
  function applyTextSize() {
    document.documentElement.style.setProperty('--size', scales[index] / 100);
    byId('scale').value = scales[index] + '%';
    byId('smaller').disabled = index === 0;
    byId('larger').disabled = index === scales.length - 1;
  }
  applyTextSize();
  for (const [id, direction] of [['smaller', -1], ['larger', 1]]) {
    byId(id).addEventListener('click', () => {
      index += direction;
      applyTextSize();
      save('scale', scales[index]);
    });
  }

  byId('open-notes').addEventListener('click', () => {
    showPanel(null);
    notebook.showModal();
  });
  byId('close-notes').addEventListener('click', () => notebook.close());
  notebook.addEventListener('click', event => {
    if (event.target !== notebook) return;
    const rect = notebook.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right ||
        event.clientY < rect.top || event.clientY > rect.bottom) notebook.close();
  });
  // Text controls have their own selection, separate from document.getSelection().
  // Leave the caret and input-method composition alone while writing notes.
  let composing = false;
  function collapseNoteSelection() {
    if (composing || notes.selectionStart === notes.selectionEnd) return;
    const caret = notes.selectionDirection === 'backward' ? notes.selectionStart : notes.selectionEnd;
    notes.setSelectionRange(caret, caret);
  }
  notes.addEventListener('compositionstart', () => { composing = true; });
  notes.addEventListener('compositionend', () => {
    composing = false;
    collapseNoteSelection();
  });
  notes.addEventListener('select', collapseNoteSelection);
  notes.addEventListener('selectionchange', collapseNoteSelection);
  notes.value = load('notes') || '';
  notes.addEventListener('input', () => {
    byId('note-status').textContent = save('notes', notes.value)
      ? 'Saved in this browser.' : 'Storage unavailable. Notes will be lost on reload.';
  });

  byId('registry-note').hidden = location.protocol === 'file:' || typeof offlineRegistry === 'function';
  startInvestigation(load, save, { consultRegistry, complete: renderAssessment });

  const chapters = [...document.querySelectorAll('[data-chapter]')];
  const links = [...nav.querySelectorAll('a')];
  const header = document.querySelector('header');
  function highlight() {
    const cutoff = header.offsetHeight + window.innerHeight * .22;
    const active = chapters.findLast(section => section.getBoundingClientRect().top <= cutoff) || chapters[0];
    for (const link of links) {
      if (link.hash === '#' + active.id) link.setAttribute('aria-current', 'location');
      else link.removeAttribute('aria-current');
    }
  }
  window.addEventListener('scroll', highlight, {passive: true});
  window.addEventListener('resize', highlight);
  window.addEventListener('load', highlight);
  highlight();
}
