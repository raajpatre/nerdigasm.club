'use strict';

function startInvestigation(load, save, {
  consultRegistry, complete, readerNumber, newReportNumber = readerNumber,
  finalAction = 'Seal final report', savedMessage = 'Your report is saved in this browser.'
}) {
  const byId = id => document.getElementById(id);
  const create = (tag, text) => {
    const element = document.createElement(tag);
    if (text !== undefined) element.textContent = text;
    return element;
  };
  const key = 'report-v1';
  const names = ['One', 'Two', 'Three', 'Four', 'Five'];
  const register = byId('register');
  const form = byId('statement');
  const question = byId('question');
  const report = byId('report');
  const status = byId('dispatch');
  const retry = byId('retry');
  const error = byId('report-error');
  const submit = byId('submit-report');
  const exhibits = new Map([...document.querySelectorAll('main [data-exhibit]')]
    .map(node => [node.dataset.exhibit, node.textContent.replace(/\s+/g, ' ').trim()]));

  let stored = load(key);
  let state;
  try { state = JSON.parse(stored); } catch {}
  if (!state || !/^[A-F0-9]{10}$/.test(state.number) || !Array.isArray(state.entries)) {
    const bytes = crypto.getRandomValues(new Uint8Array(5));
    const number = newReportNumber ?? Array.from(bytes, n => n.toString(16).padStart(2, '0')).join('').toUpperCase();
    state = { number, entries: [], draft: {} };
  }
  const { number, entries } = state;
  if (!state.draft || typeof state.draft !== 'object') state.draft = {};
  const attached = state.draft.cites;
  if (!Array.isArray(attached) || attached.length !== 2 ||
      attached[0] === attached[1] || !attached.every(id => exhibits.has(id))) {
    state.draft.cites = [];
  }
  const mark = readerNumber ?? number;
  const serial = 'Case № ' + mark.slice(0, 5) + ' · ' + mark.slice(5);
  document.querySelectorAll('.case-number').forEach(node => { node.textContent = serial; });
  const paper = document.querySelector('.watermark');
  for (let i = 0; i < 24; i++) paper.append(create('span', 'Black Ledger   ·   ' + serial));

  // Never let an older tab overwrite a statement filed in another tab.
  function currentCopy() {
    if (stored === load(key)) return true;
    form.inert = true;
    status.textContent = 'This report changed in another tab. Reload to open the latest copy.';
    retry.hidden = false;
    retry.textContent = 'Reload report';
    retry.onclick = () => location.reload();
    return false;
  }
  function persist() {
    if (!currentCopy()) return false;
    const serialized = JSON.stringify(state);
    if (save(key, serialized)) {
      stored = serialized;
      byId('save-status').textContent = savedMessage;
      return true;
    }
    byId('save-status').textContent = 'Browser storage is unavailable. Keep this page open to retain your report.';
    return false;
  }
  persist();

  // Keep the selection provisional until the detective attaches both exhibits.
  const groups = { C: 'The case', P: 'People at the scene', H: 'The mansion', T: 'The timeline', M: 'The Map Room' };
  const boxes = [];
  for (const [prefix, title] of Object.entries(groups)) {
    const group = create('details');
    group.append(create('summary', title));
    for (const [id, text] of exhibits) {
      if (id[0] !== prefix) continue;
      const label = create('label');
      const box = create('input');
      box.type = 'checkbox';
      box.value = id;
      boxes.push(box);
      label.append(box, create('strong', id), create('span', text));
      group.append(label);
    }
    byId('exhibit-list').append(group);
  }
  const selected = () => boxes.filter(box => box.checked).map(box => box.value);
  function updateSelection() {
    const count = selected().length;
    byId('selection-count').textContent = count + ' of 2 selected';
    byId('attach').disabled = count !== 2;
    for (const box of boxes) box.disabled = count >= 2 && !box.checked;
  }
  function citation(id) {
    const line = create('p');
    line.append(create('strong', id), document.createTextNode('  ' + exhibits.get(id)));
    return line;
  }
  function showCitations() {
    const ids = state.draft.cites || [];
    byId('citations').replaceChildren(...ids.map(citation));
    byId('choose').textContent = ids.length ? 'Change exhibits' : 'Choose two exhibits';
  }
  function clearError() {
    form.querySelector('[aria-invalid]')?.removeAttribute('aria-invalid');
    error.textContent = '';
  }
  byId('choose').onclick = () => {
    const ids = state.draft.cites || [];
    for (const box of boxes) box.checked = ids.includes(box.value);
    for (const group of byId('exhibit-list').children) {
      group.open = !!group.querySelector('input:checked');
    }
    updateSelection();
    register.showModal();
    byId('exhibit-list').scrollTop = 0;
  };
  byId('exhibit-list').onchange = updateSelection;
  byId('close-register').onclick = () => register.close();
  byId('attach').onclick = () => {
    state.draft.cites = selected();
    showCitations();
    register.close();
    clearError();
    persist();
    byId('reason').focus();
  };
  form.oninput = event => {
    state.draft[event.target.id] = event.target.value;
    clearError();
    persist();
  };

  function archiveEntry(entry, index) {
    const sheet = create('details');
    const summary = create('summary', 'Question ' + names[index] + (entry.reply ? ' · Sealed' : ' · Your statement'));
    sheet.append(summary);
    sheet.append(create('p', entry.title), create('h4', 'Finding'), create('p', entry.answer),
      create('h4', 'Exhibits'), ...entry.cites.map(citation), create('p', entry.reason));
    if (entry.reply) sheet.append(create('h4', 'Cross-examination · ' + entry.challenge.exhibit),
      create('p', entry.challenge.prompt), create('p', entry.reply));
    return sheet;
  }

  function render(page, moveFocus, saved) {
    const cross = page.challenge;
    const done = page.index === names.length;
    report.hidden = false;
    status.textContent = '';
    retry.hidden = true;
    error.textContent = '';
    byId('folios').replaceChildren(...names.map((word, i) => {
      const item = create('li');
      const label = i < page.index ? 'Sealed' : i > page.index ? 'Locked' : cross ? 'Review' : 'Open';
      item.append(create('b', ['I','II','III','IV','V'][i]), create('span', label));
      item.setAttribute('aria-label', 'Question ' + word + ', ' + label);
      if (i < page.index) item.className = 'sealed';
      if (i === page.index) item.setAttribute('aria-current', 'step');
      return item;
    }));
    const archive = byId('archive');
    archive.replaceChildren(...entries.map(archiveEntry));
    form.hidden = done;
    if (done) {
      const seal = create('img');
      seal.src = document.querySelector('.wax').src;
      seal.alt = '';
      question.replaceChildren(seal, create('h2', 'Report sealed'));
      if (complete({ page, question, archive, justSealed: moveFocus, saved, record: { number, entries } })) return;
    } else {
      // Only the typeset prompt comes from the registry. All detective-supplied
      // material, including restored reports, is rendered as text.
      question.innerHTML = page.question;
      form.querySelector('.finding').hidden = !!cross;
      form.querySelector('.exhibits').hidden = !!cross;
      form.querySelector('.examination').hidden = !cross;
      if (cross) {
        byId('challenge-clue').replaceChildren(citation(cross.exhibit));
        byId('challenge-text').textContent = cross.prompt;
      }
      for (const name of ['answer', 'reason', 'reply']) {
        byId(name).value = state.draft[name] || '';
        byId(name).disabled = (name === 'reply') !== !!cross;
      }
      showCitations();
      byId('instruction').textContent = cross
        ? 'Your reply seals this statement for review.'
        : 'Once filed, your statement is fixed. Answer one follow-up to seal it.';
      submit.querySelector('span').textContent = !cross ? 'File statement'
        : page.index === 4 ? finalAction : 'Open Question ' + names[page.index + 1];
    }
    if (moveFocus) {
      const target = cross ? byId('reply') : question;
      target.focus({ preventScroll: true });
      target.scrollIntoView({ block: 'center' });
    }
  }

  let pending = false;
  async function consult(next, initial) {
    if (pending || !currentCopy()) return;
    pending = true;
    submit.disabled = true;
    retry.hidden = true;
    clearError();
    form.append(error);
    form.inert = true;
    form.setAttribute('aria-busy', 'true');
    let page;
    try {
      page = await consultRegistry({ number, entries: next });
    } catch (failure) {
      if (initial) {
        status.textContent = failure.readerMessage || 'The registry could not be reached. Your case file is still here.';
        retry.hidden = false;
      } else error.textContent = failure.readerMessage || 'The registry could not be reached. Your draft is intact. Please try again.';
      return;
    } finally {
      pending = false;
      form.inert = false;
      form.removeAttribute('aria-busy');
      submit.disabled = false;
    }
    if (!currentCopy()) return;
    if (page.error) {
      if (initial || page.field === 'record') {
        status.textContent = 'The saved report could not be verified.';
        retry.textContent = 'Start a new report';
        retry.hidden = false;
        retry.onclick = () => {
          if (confirm('Clear your saved report and drafts? Your notes will remain.')) {
            save(key, '');
            location.reload();
          }
        };
      } else {
        const field = byId(page.field);
        field.after(error);
        error.textContent = page.error;
        field.setAttribute('aria-invalid', 'true');
        field.focus({ preventScroll: true });
        field.scrollIntoView({ block: 'center' });
      }
      return;
    }
    let saved = false;
    if (!initial) {
      if (page.challenge) next.at(-1).challenge = page.challenge;
      entries.splice(0, entries.length, ...next);
      state.draft = {};
      saved = persist();
    }
    render(page, !initial, saved);
    if (initial && location.hash === '#questions') {
      byId('questions').scrollIntoView({ behavior: 'instant' });
    }
  }

  form.onsubmit = event => {
    event.preventDefault();
    const prior = entries.at(-1);
    const draft = state.draft;
    const next = prior && !prior.reply
      ? [...entries.slice(0, -1), { ...prior, reply: byId('reply').value.trim() }]
      : [...entries, { title: question.innerText, answer: byId('answer').value.trim(),
          reason: byId('reason').value.trim(), cites: draft.cites || [] }];
    consult(next, false);
  };
  retry.onclick = () => consult(entries, true);
  consult(entries, true);
}
