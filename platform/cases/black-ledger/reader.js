'use strict';

const byId = id => document.getElementById(id);
async function openReader(readerNumber) {
  const store = await rjAccount.openCase();
  const field = key => key === 'report-v1' ? 'report' : key;
  const load = key => store.get(field(key));
  const save = (key, value) => store.set(field(key), String(value));

  const menu = byId('menu');
  const chapters = byId('chapters');
  const typeButton = document.querySelector('.type-button');
  const settings = byId('settings');
  const notebook = byId('notebook');
  const notes = notebook.querySelector('textarea');

  function showPanel(panel) {
    chapters.classList.toggle('open', panel === chapters);
    menu.setAttribute('aria-expanded', String(panel === chapters));
    settings.hidden = panel !== settings;
    typeButton.setAttribute('aria-expanded', String(panel === settings));
  }

  menu.addEventListener('click', () => {
    showPanel(chapters.classList.contains('open') ? null : chapters);
    if (chapters.classList.contains('open')) chapters.querySelector('a').focus();
  });
  typeButton.addEventListener('click', () => showPanel(settings.hidden ? settings : null));
  document.addEventListener('click', event => {
    if (!event.target.closest('#menu, .type-button, #settings')) showPanel(null);
  });
  document.addEventListener('focusin', event => {
    if (!event.target.closest('.masthead')) showPanel(null);
  });
  document.addEventListener('keydown', event => {
    if (event.key !== 'Escape') return;
    if (!settings.hidden) typeButton.focus();
    if (chapters.classList.contains('open')) menu.focus();
    showPanel(null);
  });
  const narrow = window.matchMedia('(max-width: 64rem)');
  narrow.addEventListener('change', () => showPanel(null));

  const scales = [90, 100, 110, 120, 130, 140];
  let scaleIndex = scales.indexOf(Number(load('scale')));
  if (scaleIndex < 0) scaleIndex = 1;
  function applyScale() {
    const value = scales[scaleIndex];
    document.documentElement.style.setProperty('--size', value / 100);
    byId('scale').value = value + '%';
    byId('smaller').disabled = scaleIndex === 0;
    byId('larger').disabled = scaleIndex === scales.length - 1;
  }
  applyScale();
  for (const [id, step] of [['smaller', -1], ['larger', 1]]) {
    byId(id).addEventListener('click', () => {
      scaleIndex += step;
      applyScale();
      save('scale', scales[scaleIndex]);
    });
  }

  notes.value = load('notes') ?? '';
  if (store.account) byId('note-status').textContent = 'Private notes sync to your account.';
  byId('open-notes').addEventListener('click', () => {
    showPanel(null);
    notebook.showModal();
  });
  byId('close-notes').addEventListener('click', () => notebook.close());
  notes.addEventListener('input', () => {
    byId('note-status').textContent = save('notes', notes.value)
      ? store.account ? 'Notes will sync when connected.' : 'Saved in this browser.'
      : 'Storage unavailable. Keep this page open to retain your notes.';
  });
  window.addEventListener('storage', event => {
    if (!store.account && event.key === 'black-ledger:notes' && !notebook.open) notes.value = event.newValue ?? '';
  });

  const sections = [...document.querySelectorAll('[data-chapter]')];
  const navLinks = [...chapters.querySelectorAll('a[href^="#"]')];
  function highlightChapter() {
    const cutoff = document.querySelector('.masthead').offsetHeight + window.innerHeight * .22;
    const active = sections.findLast(section => section.getBoundingClientRect().top <= cutoff) || sections[0];
    for (const link of navLinks) {
      if (link.hash === '#' + active.id) link.setAttribute('aria-current', 'location');
      else link.removeAttribute('aria-current');
    }
  }
  window.addEventListener('scroll', highlightChapter, { passive: true });
  window.addEventListener('resize', highlightChapter);
  highlightChapter();

  async function consultRegistry(record) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);
    try {
      const response = await fetch('/api/black-ledger/investigation', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(record), signal: controller.signal
      });
      if (response.status === 429 || response.status === 401) {
        const body = await response.json().catch(() => ({}));
        const error = new Error('Registry request paused');
        error.readerMessage = body.error;
        throw error;
      }
      if (!response.ok && response.status !== 422) throw new Error('Registry unavailable');
      return await response.json();
    } finally {
      clearTimeout(timeout);
    }
  }

  function completeReport({ page, question, archive, record }) {
    const score = document.createElement('p');
    score.className = 'journal-result';
    score.textContent = page.score.total + '% match with the author’s solution';
    archive.querySelectorAll('details > summary').forEach((summary, index) => {
      const marks = document.createElement('span');
      marks.textContent = page.score.questions[index] + ' / 20';
      summary.append(marks);
    });
    const status = document.createElement('p');
    status.setAttribute('role', 'status');
    let journalSave;
    const actions = document.createElement('div');
    actions.className = 'journal-result-actions';
    for (const [href, label] of [['/#journal', 'My Journal'], ['/cases/black-ledger/theory', 'Open theory draft']]) {
      const link = document.createElement('a');
      link.className = 'open-theory';
      link.href = href;
      link.textContent = label;
      if (store.account) link.addEventListener('click', async event => {
        if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        await journalSave;
        if (await store.flush()) location.assign(link.href);
      });
      actions.append(link);
    }

    const retryJournal = document.createElement('button');
    retryJournal.type = 'button';
    retryJournal.className = 'ink-link';
    retryJournal.textContent = 'Retry journal save';
    const replay = document.createElement('button');
    replay.type = 'button';
    replay.className = 'ink-link';
    replay.textContent = 'Start another attempt';
    replay.disabled = true;
    const completedReport = load('report-v1');
    const attempt = { id: page.attemptId, score: page.score, report: record, notes: notes.value, filedAt: new Date().toISOString() };

    async function saveAttempt() {
      retryJournal.hidden = true;
      status.textContent = 'Adding this attempt to My Journal…';
      const recorded = await rjAccount.recordAttempt(store, attempt).catch(() => false);
      status.textContent = recorded ? 'Attempt saved in My Journal.' : 'Could not save this attempt to My Journal.';
      retryJournal.hidden = recorded;
      replay.disabled = !recorded;
    }

    retryJournal.addEventListener('click', () => { journalSave = saveAttempt(); });
    replay.addEventListener('click', async () => {
      if (load('report-v1') !== completedReport && load('report-v1') !== '') {
        status.textContent = 'This report changed. Reload to open the latest copy.';
        return;
      }
      if (!confirm('Start another attempt? Your completed report and notes will stay in My Journal.')) return;
      replay.disabled = true;
      if (save('report-v1', '') && await store.flush()) {
        history.replaceState(history.state, '', '#questions');
        location.reload();
      } else {
        status.textContent = 'Could not start another attempt. Try again after checking your saves.';
        replay.disabled = false;
      }
    });
    actions.append(replay, retryJournal);
    question.append(score, status, actions);
    journalSave = saveAttempt();
  }

  startInvestigation(load, save, {
    consultRegistry,
    complete: completeReport,
    readerNumber,
    newReportNumber: null,
    savedMessage: store.account ? 'This report is private to your account.' : undefined,
    finalAction: 'Seal report and see score'
  });
}

const opening = document.querySelector('[data-reader-loading]');
const tryAgain = opening.querySelector('button');
const openingStatus = opening.querySelector('[role="status"]');

async function loadCasebook() {
  tryAgain.hidden = true;
  openingStatus.textContent = 'Opening the casebook…';
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);
  try {
    const response = await fetch('/api/black-ledger/casebook', {
      method: 'POST', cache: 'no-store', signal: controller.signal
    });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) {
      openingStatus.textContent = body.error || 'The casebook could not be opened. Please try again.';
      tryAgain.hidden = response.status === 403;
      return;
    }
    if (typeof body.markup !== 'string' || !/^[A-F0-9]{10}$/.test(body.caseNumber)) {
      throw new Error('Invalid casebook response');
    }
    const template = document.createElement('template');
    template.innerHTML = body.markup;
    opening.replaceWith(template.content);
    const target = byId(location.hash.slice(1));
    if (target) {
      target.tabIndex = -1;
      target.focus({ preventScroll: true });
      target.scrollIntoView({ behavior: 'instant', block: 'start' });
    }
    await openReader(body.caseNumber);
  } catch {
    openingStatus.textContent = 'The casebook could not be opened. Please try again.';
    tryAgain.hidden = false;
  } finally {
    clearTimeout(timeout);
  }
}

tryAgain.addEventListener('click', loadCasebook);
loadCasebook();
