import { deskAccountPath, safeReturnPath } from './routes.js';

async function preparePhoto(file) {
  if (!file || !['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 12000000) {
    throw new Error('Choose a JPEG, PNG, or WebP image up to 12 MB.');
  }
  const picture = await createImageBitmap(file);
  try {
    const canvas = document.createElement('canvas');
    const size = Math.min(picture.width, picture.height);
    canvas.width = canvas.height = Math.min(size, 512);
    const context = canvas.getContext('2d', { alpha: false });
    context.fillStyle = '#ead9b8';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(picture, (picture.width - size) / 2, (picture.height - size) / 2, size, size,
      0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', .85);
  } finally {
    picture.close();
  }
}

export async function showAccount(screen, { lookup, onProfile } = {}) {
  if (!screen) return;
  const el = name => screen.querySelector('[data-' + name + ']');
  const status = el('account-status');
  const params = new URLSearchParams(location.search);
  const onDesk = screen.hasAttribute('data-desk-account');
  const destination = onDesk ? deskAccountPath : safeReturnPath(params.get('next'), location.origin);
  if (!onDesk) el('return').href = destination;
  const transfer = el('transfer');
  const transferText = el('transfer-text');
  const browserLink = el('browser-link');
  browserLink.value = new URL(onDesk ? deskAccountPath : rjAccount.accountHref(destination), location.origin).href;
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
    const { attempts } = rjAccount.readGuestJournal(rjAccount.caseId);
    if (!Object.keys(saves).length && !attempts.length) {
      status.textContent = 'There are no guest saves in this browser.';
      return;
    }
    transferText.value = JSON.stringify({ caseId: rjAccount.caseId, saves, attempts });
    copy(transferText, 'Private guest saves');
  });

  async function perform(actionButton, data, success, feedback = status) {
    actionButton.disabled = true;
    try {
      const { status: code, body } = await rjAccount.request(data);
      if (code !== 200) feedback.textContent = body.error || 'That request could not be completed.';
      else await success(body);
    } catch {
      feedback.textContent = 'Could not reach your account. Try again.';
    } finally {
      actionButton.disabled = false;
    }
  }

  let account;
  let profile;
  try {
    const result = await (lookup ?? rjAccount.requestProfile());
    if (result.status !== 200) throw new Error('Account lookup failed');
    if (!result.body.enabled) {
      const signIn = el('sign-in');
      signIn.hidden = false;
      signIn.disabled = true;
      status.textContent = 'Google sign-in is unavailable here. Guest saves still work in this browser.';
      return;
    }
    account = result.body.account;
    profile = result.body.profile;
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

  const profileForm = el('profile-form');
  const avatarForm = el('avatar-form');
  const profileStatus = el('profile-status');
  const birthDate = profileForm.elements.birthDate;
  birthDate.max = new Date().toISOString().slice(0, 10);

  function paintProfile(update) {
    profile = { ...profile, ...update };
    status.textContent = 'Signed in as ' + profile.name + '.';
    el('profile-name').textContent = profile.name;
    el('profile-email').textContent = profile.email ?? 'Unavailable from Google';
    el('profile-cases').textContent = profile.solved + ' / ' + profile.total;
    const photo = el('profile-photo');
    if (profile.photoUrl && photo.src !== profile.photoUrl) photo.src = profile.photoUrl;
    photo.hidden = !profile.photoUrl;
    avatarForm.hidden = !profile.avatarEnabled;
    el('avatar-unavailable').hidden = profile.avatarEnabled;
    onProfile?.(profile);
  }

  paintProfile(profile);
  birthDate.value = profile.birthDate ?? '';
  profileForm.elements.bio.value = profile.bio;
  el('profile').hidden = false;
  profileForm.addEventListener('submit', event => {
    event.preventDefault();
    const bio = profileForm.elements.bio;
    const draft = { birthDate: birthDate.value, bio: bio.value };
    perform(event.submitter, { action: 'profile', accountId: account.id, ...draft }, body => {
      paintProfile({ birthDate: body.profile.birthDate, bio: body.profile.bio });
      if (bio.value === draft.bio) bio.value = profile.bio;
      profileStatus.textContent = 'Profile saved.';
    }, profileStatus);
  });
  avatarForm.addEventListener('submit', async event => {
    event.preventDefault();
    const button = event.submitter;
    button.disabled = true;
    let image;
    try {
      image = await preparePhoto(avatarForm.elements.picture.files[0]);
    } catch (error) {
      profileStatus.textContent = error instanceof DOMException ? 'That image could not be opened.' : error.message;
      button.disabled = false;
      return;
    }
    profileStatus.textContent = 'Uploading profile photo…';
    await perform(button, { action: 'avatar', accountId: account.id, image }, body => {
      paintProfile({ photoUrl: body.profile.photoUrl });
      avatarForm.reset();
      profileStatus.textContent = 'Profile photo updated.';
    }, profileStatus);
  });
  el('resume').hidden = false;
  const signOut = el('sign-out');
  signOut.hidden = false;
  signOut.addEventListener('click', () => {
    perform(signOut, { action: 'sign-out', accountId: account.id }, () => location.reload());
  });

  function importSaves(button, saves, attempts, pasted = false) {
    perform(button, { action: 'import', accountId: account.id, caseId: rjAccount.caseId, saves }, async body => {
      let recorded = 0;
      for (const attempt of attempts) {
        if (await rjAccount.recordAttempt({ account }, attempt, rjAccount.caseId, true).catch(() => false)) recorded++;
      }
      const labels = { report: 'detective’s report', notes: 'notes', theory: 'theory draft', scale: 'text size' };
      const imported = body.imported.map(field => labels[field]).join(', ');
      const skipped = Object.keys(saves).length - body.imported.length;
      const pending = attempts.length - recorded;
      status.textContent = [
        imported && 'Imported ' + imported + '.',
        recorded && (recorded === 1 ? 'One journal attempt saved.' : recorded + ' journal attempts saved.'),
        skipped && 'Existing account saves were kept. Your guest copy is still available.',
        pending && 'Some journal attempts could not be saved. Try importing again.'
      ].filter(Boolean).join(' ');
      if (!pasted && !pending) el('import-panel').hidden = true;
      if (pasted && !skipped && !pending) transferText.value = '';
      const updated = await rjAccount.requestProfile().catch(() => null);
      if (updated?.body.profile) el('profile-cases').textContent = updated.body.profile.solved + ' / ' + updated.body.profile.total;
    });
  }

  const saves = rjAccount.guestSaves();
  const { attempts } = rjAccount.readGuestJournal(rjAccount.caseId);
  el('import-panel').hidden = !Object.keys(saves).length && !attempts.length;
  el('import-guest').addEventListener('click', event => importSaves(event.currentTarget, saves, attempts));
  const importTransfer = el('import-transfer');
  importTransfer.hidden = false;
  importTransfer.addEventListener('click', () => {
    try {
      const bundle = JSON.parse(transferText.value);
      const attempts = bundle?.attempts ?? [];
      if (bundle?.caseId !== rjAccount.caseId || !bundle.saves || !Array.isArray(attempts)
          || (!Object.keys(bundle.saves).length && !attempts.length)) {
        throw new Error('Missing guest saves');
      }
      importSaves(importTransfer, bundle.saves, attempts, true);
    } catch {
      status.textContent = 'Paste the Black Ledger guest save text from your other browser.';
    }
  });
}

showAccount(document.querySelector('[data-account-screen]:not([data-desk-account])'));
