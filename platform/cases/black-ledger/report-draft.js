'use strict';

async function offerReportFindings() {
  const panel = document.querySelector('[data-report-import]');
  if (!panel) return;

  let entries;
  try {
    const store = await draftReady;
    entries = JSON.parse(store?.get('report'))?.entries;
  } catch {
    return;
  }
  if (!Array.isArray(entries) || entries.length !== 5 || !entries.every(entry =>
    typeof entry?.answer === 'string' && entry.answer.trim() &&
    typeof entry.reply === 'string' && entry.reply.trim() && Array.isArray(entry.cites))) return;

  const theory = document.getElementById('theory');
  const citations = [...document.querySelectorAll('.draft__citations select')];
  const validCites = new Set([...citations[0].options].map(option => option.value).filter(Boolean));
  const status = panel.querySelector('[role="status"]');
  const changed = field => field.dispatchEvent(new Event('input', { bubbles: true }));

  function action(label, handler) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'text-button';
    button.textContent = label;
    button.addEventListener('click', handler);
    return button;
  }

  function addFinding(finding) {
    const draft = theory.value.trimEnd();
    if (draft.includes(finding)) {
      status.textContent = 'This finding is already in your draft.';
      return;
    }
    const merged = [draft, finding].filter(Boolean).join('\n\n');
    if (merged.length > theory.maxLength) {
      status.textContent = 'Your draft is too long to add this finding. Shorten the draft first.';
      return;
    }
    theory.value = merged;
    changed(theory);
    status.textContent = 'Finding added to your draft.';
  }

  function addCitation(id) {
    if (citations.some(field => field.value === id)) {
      status.textContent = 'Exhibit ' + id + ' is already in your draft.';
      return;
    }
    const slot = citations.find(field => !field.value);
    if (!slot) {
      status.textContent = 'Both exhibit slots are filled. Change a selection in your draft first.';
      return;
    }
    slot.value = id;
    changed(slot);
    status.textContent = 'Exhibit ' + id + ' added to your draft.';
  }

  const findings = panel.querySelector('[data-findings]');
  for (const entry of entries) {
    const item = document.createElement('li');
    const text = document.createElement('p');
    text.textContent = entry.answer;
    const actions = document.createElement('div');
    actions.append(action('Add finding', () => addFinding(entry.answer)));
    for (const id of new Set(entry.cites)) {
      if (validCites.has(id)) actions.append(action('Cite ' + id, () => addCitation(id)));
    }
    item.append(text, actions);
    findings.append(item);
  }
  panel.hidden = false;
}

offerReportFindings();
