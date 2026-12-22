'use strict';

const share = document.querySelector('[data-share]');
if (share) {
  const link = share.querySelector('input');
  const copy = share.querySelector('[data-copy]');
  const nativeShare = share.querySelector('[data-native-share]');
  const status = share.querySelector('[role="status"]');

  copy.hidden = false;
  copy.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(link.value);
      status.textContent = 'Link copied.';
    } catch {
      link.focus();
      link.select();
      status.textContent = 'Copy the selected link.';
    }
  });

  nativeShare.hidden = typeof navigator.share !== 'function';
  nativeShare.addEventListener('click', async () => {
    try {
      await navigator.share({ title: document.title, url: link.value });
    } catch (error) {
      if (error.name !== 'AbortError') status.textContent = 'Use Copy link to share this case.';
    }
  });
}

const draftReady = openDraft();

async function openDraft() {
  const draft = document.querySelector('[data-draft]');
  if (!draft) return null;
  const store = await rjAccount.openCase(draft.dataset.draft);
  const fields = [...draft.querySelectorAll('[data-field]')];
  const status = draft.querySelector('[role="status"]');
  const key = field => 'rj-mysteries:' + draft.dataset.draft + ':theory-v1:' + field.dataset.field;

  function restore(field) {
    field.value = store.get('theory')?.[field.dataset.field] ?? '';
    if (field instanceof HTMLSelectElement && field.selectedIndex < 0) field.selectedIndex = 0;
  }
  fields.forEach(restore);

  draft.addEventListener('input', event => {
    const field = event.target;
    if (!fields.includes(field)) return;
    const latest = store.get('theory');
    const value = Object.fromEntries(fields.map(input => [
      input.dataset.field, input === field ? input.value : latest?.[input.dataset.field] ?? input.value
    ]));
    const saved = store.set('theory', value);
    status.textContent = saved
      ? store.account ? '' : 'Draft saved on this device.'
      : 'Could not save. Keep this page open to retain your draft.';
  });

  if (!store.account) {
    window.addEventListener('storage', event => {
      const field = fields.find(field => key(field) === event.key);
      if (field && document.activeElement !== field) restore(field);
    });
  }

  draft.hidden = false;
  return store;
}
