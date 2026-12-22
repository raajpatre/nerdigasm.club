import { safeReturnPath } from './routes.js';

async function showAccount() {
  const screen = document.querySelector('[data-account-screen]');
  if (!screen) return;
  const el = name => screen.querySelector('[data-' + name + ']');
  const status = el('account-status');
  const params = new URLSearchParams(location.search);
  const destination = safeReturnPath(params.get('next'), location.origin);
  el('return').href = destination;
  const transfer = el('transfer');
  const transferText = el('transfer-text');
  const browserLink = el('browser-link');
  browserLink.value = new URL(rjAccount.accountHref(destination), location.origin).href;
  transfer.hidden = false;
  transfer.open = /FBAN|FBAV|Instagram|TikTok|ByteDance|LinkedInApp|Snapchat|MicroMessenger|; wv\)/i.test(navigator.userAgent);

  async function copy(field, label) {
    try {
      await navigator.clipboard.writeText(field.value);
      status.textContent = label + ' copied.';
    } catch {
      field.focus();
      field.select();
      status.textContent = 'Copy the selected text.';
    }
  }

  el('copy-browser').addEventListener('click', () => copy(browserLink, 'Account link'));
  el('copy-guest').addEventListener('click', () => {
    const saves = rjAccount.guestSaves();
    if (!Object.keys(saves).length) {
      status.textContent = 'There are no guest saves in this browser.';
      return;
    }
    transferText.value = JSON.stringify({ caseId: rjAccount.caseId, saves });
    copy(transferText, 'Private guest saves');
  });

  async function perform(actionButton, data, success) {
    actionButton.disabled = true;
    try {
      const { status: code, body } = await rjAccount.request(data);
      if (code !== 200) status.textContent = body.error || 'That request could not be completed.';
      else success(body);
    } catch {
      status.textContent = 'Could not reach your account. Try again.';
    } finally {
      actionButton.disabled = false;
    }
  }

  let account;
  try {
    const result = await rjAccount.request();
    if (result.status !== 200) throw new Error('Account lookup failed');
    if (!result.body.enabled) {
      status.textContent = 'Google sign-in is unavailable here. Guest saves still work in this browser.';
      return;
    }
    account = result.body.account;
  } catch {
    status.textContent = 'Could not reach the account service. Your guest saves are still in this browser.';
    return;
  }

  if (!account) {
    const signIn = el('sign-in');
    signIn.hidden = false;
    if (params.has('error')) {
      status.textContent = 'Google sign-in did not finish. Try again or open this page in your browser.';
      transfer.open = true;
    }
    signIn.addEventListener('click', () => {
      perform(signIn, { action: 'sign-in', next: destination }, body => location.assign(body.url));
    });
    return;
  }

  status.textContent = 'Signed in as ' + account.name + '.';
  el('resume').hidden = false;
  const signOut = el('sign-out');
  signOut.hidden = false;
  signOut.addEventListener('click', () => {
    perform(signOut, { action: 'sign-out', accountId: account.id }, () => location.reload());
  });

  function importSaves(button, saves, pasted = false) {
    perform(button, { action: 'import', accountId: account.id, caseId: rjAccount.caseId, saves }, body => {
      const labels = { report: 'detective’s report', notes: 'notes', theory: 'theory draft', scale: 'text size' };
      const imported = body.imported.map(field => labels[field]).join(', ');
      const skipped = Object.keys(saves).length - body.imported.length;
      status.textContent = (imported ? 'Imported ' + imported + '. ' : '') +
        (skipped ? 'Existing account saves were kept. Your guest copy is still available.' : '');
      if (!pasted) el('import-panel').hidden = true;
      if (pasted && !skipped) transferText.value = '';
    });
  }

  const saves = rjAccount.guestSaves();
  el('import-panel').hidden = !Object.keys(saves).length;
  el('import-guest').addEventListener('click', event => importSaves(event.currentTarget, saves));
  const importTransfer = el('import-transfer');
  importTransfer.hidden = false;
  importTransfer.addEventListener('click', () => {
    try {
      const bundle = JSON.parse(transferText.value);
      if (bundle?.caseId !== rjAccount.caseId || !bundle.saves || !Object.keys(bundle.saves).length) {
        throw new Error('Missing guest saves');
      }
      importSaves(importTransfer, bundle.saves, true);
    } catch {
      status.textContent = 'Paste the Black Ledger guest save text from your other browser.';
    }
  });
}

showAccount();
