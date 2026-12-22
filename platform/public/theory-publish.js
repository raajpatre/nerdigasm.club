import { isThreadId } from './routes.js';
import { discussionRequest, postContent } from './theories.js';

async function setupPublishing() {
  const store = await draftReady;
  if (!store) return;

  const form = document.querySelector('[data-theory-form]');
  const preview = document.querySelector('[data-theory-preview]');
  const review = form.querySelector('[data-review]');
  const open = form.querySelector('[data-open-discussion]');
  const status = form.querySelector('[data-publish-status]');
  const confirm = preview.querySelector('[data-confirm]');
  const edit = preview.querySelector('[data-edit-theory]');
  const signIn = preview.querySelector('[data-publish-sign-in]');
  const confirmStatus = preview.querySelector('[data-confirm-status]');
  const caseId = form.querySelector('[data-draft]').dataset.draft;
  const path = form.dataset.casePath + '/discussion/';
  const thread = new URLSearchParams(location.search).get('thread');
  const intended = isThreadId(thread) ? thread : null;
  let snapshot;

  function published(id) {
    status.textContent = 'Your opening theory is published.';
    open.href = intended || id ? path + (intended ?? id) : path.slice(0, -1);
    open.hidden = false;
    review.hidden = true;
    if (preview.open) preview.close();
  }

  review.hidden = false;
  confirm.hidden = !store.account;
  signIn.hidden = Boolean(store.account);
  signIn.href = rjAccount.accountHref(location.pathname + (intended ? '?thread=' + intended : ''));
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

setupPublishing();
