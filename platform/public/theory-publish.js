import { deskDiscussionUrl, isThreadId } from './routes.js';
import { discussionRequest, postContent } from './theories.js';

const handoffKeys = caseId => rjAccount.storageKeys(caseId, 'theory-sign-in');

async function openDraft(editor) {
  const draft = editor.querySelector('[data-draft]');
  const store = await rjAccount.openCase(draft.dataset.draft);
  const fields = [...draft.querySelectorAll('[data-field]')];
  const status = draft.querySelector('[role="status"]');
  const keys = field => rjAccount.storageKeys(draft.dataset.draft, 'theory-v1:' + field.dataset.field);

  function restore(field) {
    field.value = store.get('theory')?.[field.dataset.field] ?? '';
    if (field instanceof HTMLSelectElement && field.selectedIndex < 0) field.selectedIndex = 0;
  }
  fields.forEach(restore);
  const restoreButton = editor.querySelector('[data-restore-theory]');
  if (store.account && restoreButton) {
    let previousDraft;
    try {
      const [key, legacyKey] = handoffKeys(draft.dataset.draft);
      previousDraft = JSON.parse(sessionStorage.getItem(key) ?? sessionStorage.getItem(legacyKey));
      sessionStorage.removeItem(key);
      sessionStorage.removeItem(legacyKey);
    } catch {
      // The guest copy is still available through the account's import controls.
    }
    if (previousDraft) {
      const restoreDraft = () => {
        store.set('theory', previousDraft);
        fields.forEach(restore);
        restoreButton.hidden = true;
        status.textContent = 'Draft restored. Review your theory when you’re ready to publish.';
      };
      if (Object.values(store.get('theory') ?? {}).some(Boolean)) {
        restoreButton.hidden = false;
        restoreButton.addEventListener('click', restoreDraft, { once: true });
      } else {
        restoreDraft();
      }
    }
  }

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
      const field = fields.find(field => keys(field).includes(event.key));
      if (field && document.activeElement !== field) restore(field);
    });
  }

  draft.hidden = false;
  return store;
}

export async function setupTheoryEditor(editor) {
  const loading = editor.querySelector('[data-theory-loading]');
  let store;
  try {
    store = await openDraft(editor);
  } catch {
    loading.textContent = 'Your draft could not be opened. Reload to try again.';
    return;
  }
  loading.hidden = true;

  const report = editor.querySelector('[data-report-import]');
  if (report) {
    import(report.dataset.reportImport)
      .then(({ offerReportFindings }) => offerReportFindings(editor, report, store))
      .catch(error => console.warn('Could not load sealed report findings.', error));
  }
  await setupPublishing(editor, store);
}

async function setupPublishing(editor, store) {
  const form = editor.querySelector('[data-theory-form]');
  const preview = editor.querySelector('[data-theory-preview]');
  const review = form.querySelector('[data-review]');
  const open = form.querySelector('[data-open-discussion]');
  const status = form.querySelector('[data-publish-status]');
  const confirm = preview.querySelector('[data-confirm]');
  const edit = preview.querySelector('[data-edit-theory]');
  const signIn = preview.querySelector('[data-publish-sign-in]');
  const confirmStatus = preview.querySelector('[data-confirm-status]');
  const caseId = form.querySelector('[data-draft]').dataset.draft;
  const path = form.dataset.casePath + '/discussion/';
  const returnPath = editor.querySelector('[data-account-link]').dataset.accountReturn;
  const thread = new URLSearchParams(location.search).get('thread');
  const intended = isThreadId(thread) ? thread : null;
  let snapshot;

  function published(id) {
    status.textContent = 'Your opening theory is published.';
    const publishedThread = intended ?? id;
    open.href = returnPath ? deskDiscussionUrl(publishedThread)
      : publishedThread ? path + publishedThread : path.slice(0, -1);
    open.hidden = false;
    review.hidden = true;
    if (preview.open) preview.close();
  }

  review.hidden = false;
  confirm.hidden = !store.account;
  signIn.hidden = Boolean(store.account);
  signIn.href = rjAccount.accountHref(returnPath ?? (location.pathname + (intended ? '?thread=' + intended : '')));
  signIn.addEventListener('click', () => {
    if (!returnPath || !snapshot) return;
    try {
      sessionStorage.setItem(handoffKeys(caseId)[0], JSON.stringify(snapshot));
    } catch {
      // Signing in still works when browser session storage is unavailable.
    }
  });
  edit.addEventListener('click', () => preview.close());
  preview.addEventListener('cancel', event => {
    if (confirm.disabled) event.preventDefault();
  });

  form.addEventListener('submit', event => {
    event.preventDefault();
    if (review.hidden || preview.open) return;
    const value = field => form.querySelector('[data-field="' + field + '"]').value;
    snapshot = {
      theory: value('theory'), exhibit1: value('exhibit1'),
      exhibit2: value('exhibit2'), challenge: value('challenge')
    };
    if (!snapshot.theory.trim() || !snapshot.challenge.trim() || snapshot.exhibit1 === snapshot.exhibit2) {
      status.textContent = 'Write a theory, choose two different exhibits, and explain which clue challenges your theory.';
      return;
    }
    status.textContent = '';
    confirmStatus.textContent = '';
    preview.querySelector('[data-preview-content]').replaceChildren(postContent(snapshot, ''));
    preview.showModal();
  });

  confirm.addEventListener('click', async () => {
    if (!snapshot || confirm.disabled) return;
    confirm.disabled = edit.disabled = true;
    confirmStatus.textContent = 'Publishing your opening theory…';
    try {
      if (!(await store.flush())) {
        status.textContent = 'Resolve the save on this page, then review your theory again.';
        preview.close();
        return;
      }
      const result = await discussionRequest({}, { ...snapshot, caseId, accountId: store.account.id });
      if ((result.status === 201 || result.status === 200) && isThreadId(result.body.thread)) {
        published(result.body.thread);
        location.assign(open.href);
        return;
      }
      confirmStatus.textContent = result.body.error || 'Your theory could not be published. Try again.';
      signIn.hidden = result.status !== 401;
    } catch {
      confirmStatus.textContent = 'Could not confirm publication. You can safely try again.';
    } finally {
      confirm.disabled = edit.disabled = false;
    }
  });

  if (!store.account) return;
  try {
    const result = await discussionRequest({ case: caseId, mode: 'access' });
    if (result.status === 200) published(result.body.ownThread);
  } catch {
    // The confirmation request independently checks session and publication status.
  }
}

const standaloneEditor = document.querySelector('[data-theory-editor]:not([data-desk-theory-editor])');
if (standaloneEditor) setupTheoryEditor(standaloneEditor);
