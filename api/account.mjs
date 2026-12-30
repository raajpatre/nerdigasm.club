import { authEnabled, beginSignIn, currentReader, json, sameOrigin, signOut } from '../platform/server/auth.mjs';
import { activeCase } from '../platform/catalogue.mjs';
import { gradeAttempt } from '../platform/cases/black-ledger/registry.mjs';
import { importSaves, readAttempts, readSaves, recordAttempt, validSave, writeSave } from '../platform/server/case-saves.mjs';
import { avatarEnabled, readProfile, saveAvatar, saveProfile, validAvatar, validProfile } from '../platform/server/profile.mjs';

function unavailable(error) {
  console.error('Account request failed', error?.code ?? error?.name);
  return json({ error: 'Account service unavailable. Try again.' }, 503);
}

export async function GET(request) {
  if (!authEnabled) return json({ enabled: false, account: null, saves: {} });
  try {
    const account = await currentReader(request);
    const params = new URL(request.url).searchParams;
    if (params.has('profile')) {
      const profile = account ? await readProfile(account.id, params.get('profile') === 'full') : null;
      return json({ enabled: true, account, profile });
    }
    const entry = activeCase(params.get('case'));
    const saves = account && entry ? await readSaves(account.id, entry.id) : {};
    const attempts = account && entry && params.has('journal') ? await readAttempts(account.id, entry.id, saves) : undefined;
    return json({ enabled: true, account, saves, attempts });
  } catch (error) {
    return unavailable(error);
  }
}

export async function POST(request) {
  if (!authEnabled) return json({ error: 'Google sign-in is unavailable.' }, 503);
  if (!sameOrigin(request)) return json({ error: 'Use the Nerdigasm.club account page.' }, 403);
  if (request.headers.get('Content-Type')?.split(';')[0] !== 'application/json') {
    return json({ error: 'Send your request as JSON.' }, 415);
  }
  let data;
  try {
    const body = await request.text();
    if (body.length > 1500000) return json({ error: 'This save is too large.' }, 413);
    data = JSON.parse(body);
    if (!data || Array.isArray(data) || typeof data !== 'object') throw new Error('Invalid request');
  } catch {
    return json({ error: 'The request could not be read.' }, 400);
  }

  try {
    if (data.action === 'sign-in') return await beginSignIn(data.next);
    const account = await currentReader(request);
    if (!account) return json({ error: 'Sign in to access account saves.' }, 401);
    if (data.accountId !== account.id) return json({ error: 'The signed-in account changed.' }, 403);
    if (data.action === 'sign-out') return await signOut(request);
    if (data.action === 'profile') {
      if (!validProfile(data.birthDate, data.bio)) return json({ error: 'Enter a valid date of birth and a bio of up to 280 characters.' }, 422);
      return json({ profile: await saveProfile(account.id, data.birthDate, data.bio) });
    }
    if (data.action === 'avatar') {
      if (!avatarEnabled) return json({ error: 'Profile photo uploads are unavailable.' }, 503);
      if (!validAvatar(data.image)) return json({ error: 'Choose a valid profile image.' }, 422);
      return json({ profile: await saveAvatar(account.id, data.image) });
    }
    const entry = activeCase(data.caseId);
    if (!entry) return json({ error: 'This case is unavailable.' }, 404);

    if (data.action === 'record-attempt') {
      const { report, notes, filedAt } = data;
      const attempt = entry.id === 'case-001' && JSON.stringify(report ?? null).length <= 64000 && gradeAttempt(report);
      if (!attempt || !validSave(entry, 'notes', notes)) {
        return json({ error: 'Only a sealed Black Ledger report can be added to the journal.' }, 422);
      }
      const date = typeof filedAt === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(filedAt) ? Date.parse(filedAt) : NaN;
      const originalDate = Number.isFinite(date) && date <= Date.now() ? new Date(date) : null;
      await recordAttempt(account.id, entry.id, attempt, notes, originalDate);
      return json({ saved: true });
    }

    if (data.action === 'save') {
      const { field, value, revision } = data;
      if (!validSave(entry, field, value) || !Number.isSafeInteger(revision) || revision < 0 || revision > 2147483646) {
        return json({ error: 'This save is invalid or exceeds the size limit.' }, 422);
      }
      const result = await writeSave(account.id, entry.id, field, value, revision);
      return json(result, result.saved ? 200 : 409);
    }

    if (data.action === 'import') {
      const { saves } = data;
      if (!saves || Object.getPrototypeOf(saves) !== Object.prototype) {
        return json({ error: 'Choose a valid Black Ledger save.' }, 422);
      }
      for (const [field, value] of Object.entries(saves)) {
        if (!validSave(entry, field, value)) return json({ error: 'A guest save is invalid or exceeds the size limit.' }, 422);
      }
      return json({ imported: await importSaves(account.id, entry.id, saves) });
    }
    return json({ error: 'Unknown account action.' }, 400);
  } catch (error) {
    return unavailable(error);
  }
}
