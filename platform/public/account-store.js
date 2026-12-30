'use strict';

const rjAccount = (() => {
  const caseId = 'case-001';
  const fields = ['theory', 'exhibit1', 'exhibit2', 'challenge'];
  function guestStore(id) {
    const draftPrefix = 'rj-mysteries:' + id + ':theory-v1:';
    const prefix = id === caseId ? 'black-ledger:' : 'rj-mysteries:' + id + ':';
    const storageKey = field => prefix + (field === 'report' ? 'report-v1' : field);
    return {
      get(field) {
        try {
          if (field === 'theory') return Object.fromEntries(fields.map(key => [key, localStorage.getItem(draftPrefix + key) ?? '']));
          return localStorage.getItem(storageKey(field));
        } catch {
          return null;
        }
      },
      set(field, value) {
        try {
          if (field === 'theory') {
            for (const key of fields) localStorage.setItem(draftPrefix + key, value[key]);
          } else {
            localStorage.setItem(storageKey(field), value);
          }
          return true;
        } catch {
          return false;
        }
      },
      flush: async () => true
    };
  }

  async function request(data, id = caseId, journal = false, profile = false) {
    const options = data ? {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data)
    } : {};
    const controller = new AbortController();
    const deadline = setTimeout(() => controller.abort(), data?.action === 'avatar' ? 15000 : 8000);
    try {
      const query = profile ? 'profile=full' : 'case=' + encodeURIComponent(id) + (journal ? '&journal=1' : '');
      const response = await fetch('/api/account?' + query, {
        ...options, cache: 'no-store', signal: controller.signal
      });
      return { status: response.status, body: await response.json() };
    } finally {
      clearTimeout(deadline);
    }
  }

  function attemptPrefix(id) {
    return 'rj-mysteries:' + id + ':attempt:';
  }

  async function recordAttempt(store, attempt, id = caseId, importing = false) {
    if (store.account) {
      const { status } = await request({
        action: 'record-attempt', accountId: store.account.id, caseId: id, report: attempt.report, notes: attempt.notes,
        filedAt: importing ? attempt.filedAt : undefined
      }, id);
      return status === 200;
    }
    const key = attemptPrefix(id) + attempt.id;
    if (localStorage.getItem(key) === null) localStorage.setItem(key, JSON.stringify(attempt));
    return true;
  }

  function readGuestJournal(id) {
    const store = guestStore(id);
    const attempts = [];
    try {
      const prefix = attemptPrefix(id);
      for (const key of Object.keys(localStorage)) {
        if (!key.startsWith(prefix)) continue;
        try {
          const attempt = JSON.parse(localStorage.getItem(key));
          if (attempt?.id && Number.isFinite(attempt.score?.total)) attempts.push(attempt);
        } catch {
          // Keep reading the remaining attempts if one stored entry is damaged.
        }
      }
    } catch {
      // Other guest saves are still available if attempt history cannot be read.
    }
    return { report: store.get('report'), notes: store.get('notes'), attempts };
  }

  async function readJournal(id) {
    try {
      const { status, body } = await request(undefined, id, true);
      if (status === 200) {
        if (!body.account) return readGuestJournal(id);
        return { report: body.saves.report?.value, notes: body.saves.notes?.value, attempts: body.attempts ?? [] };
      }
    } catch {
      // Guest records remain readable when the account service is unavailable.
    }
    return { ...readGuestJournal(id), accountUnavailable: true };
  }

  function guestSaves() {
    const guest = guestStore(caseId);
    const saves = {};
    const report = guest.get('report');
    if (report) {
      try {
        const state = JSON.parse(report);
        if (state.entries?.length || Object.values(state.draft ?? {}).some(value => value?.length)) saves.report = report;
      } catch {
        // A damaged legacy report stays in this browser for the reader to recover.
      }
    }
    const notes = guest.get('notes');
    const theory = guest.get('theory');
    const scale = guest.get('scale');
    if (notes) saves.notes = notes;
    if (theory && Object.values(theory).some(Boolean)) saves.theory = theory;
    if (scale) saves.scale = scale;
    return saves;
  }

  function accountHref(next) {
    return '/account?next=' + encodeURIComponent(next);
  }

  function syncStore(id, account, saves) {
    const values = Object.fromEntries(Object.entries(saves).map(([field, saved]) => [field, saved.value]));
    const revs = Object.fromEntries(Object.entries(saves).map(([field, saved]) => [field, saved.revision]));
    const pending = new Map();
    const panel = document.querySelector('[data-sync]');
    const status = panel.querySelector('[data-sync-status]');
    const retry = panel.querySelector('[data-sync-retry]');
    const useAccount = panel.querySelector('[data-sync-reload]');
    panel.hidden = false;
    status.textContent = 'Account sync is on.';
    let timer;
    let working;
    let conflict;

    async function drain() {
      while (pending.size) {
        const [field, value] = pending.entries().next().value;
        try {
          const { status: code, body } = await request({
            action: 'save', accountId: account.id, caseId: id, field, value, revision: revs[field] ?? 0
          });
          if (code === 409) {
            conflict = { field, revision: body.revision };
            status.textContent = 'Another device saved different changes. Choose which version to keep.';
            retry.textContent = 'Keep this device’s version';
            retry.hidden = useAccount.hidden = false;
            return false;
          }
          if (code !== 200) {
            status.textContent = body.error || 'Sync failed. Your changes are still in this tab.';
            retry.textContent = 'Retry sync';
            retry.hidden = false;
            return false;
          }
          revs[field] = body.revision;
          if (pending.get(field) === value) pending.delete(field);
        } catch {
          status.textContent = 'Could not reach your account. Your changes are still in this tab.';
          retry.textContent = 'Retry sync';
          retry.hidden = false;
          return false;
        }
      }
      status.textContent = 'Saved to your account.';
      return true;
    }

    function flush() {
      clearTimeout(timer);
      if (conflict) return Promise.resolve(false);
      if (!working) {
        retry.hidden = useAccount.hidden = true;
        working = drain().finally(() => { working = null; });
      }
      return working;
    }

    retry.addEventListener('click', () => {
      if (conflict) {
        revs[conflict.field] = conflict.revision;
        conflict = null;
      }
      flush();
    });
    useAccount.addEventListener('click', async () => {
      if (!conflict) return;
      pending.delete(conflict.field);
      conflict = null;
      if (await flush()) location.reload();
    });
    window.addEventListener('beforeunload', event => {
      if (pending.size) {
        event.preventDefault();
        event.returnValue = '';
      }
    });
    window.addEventListener('pageshow', event => {
      if (event.persisted) location.reload();
    });
    window.addEventListener('pagehide', event => {
      if (event.persisted) document.body.hidden = true;
    });

    return {
      account, flush,
      get: field => values[field] ?? null,
      set(field, value) {
        if (values[field] === value) return true;
        values[field] = value;
        pending.set(field, value);
        if (!conflict) {
          status.textContent = 'Saving to your account…';
          clearTimeout(timer);
          timer = setTimeout(flush, 350);
        }
        return true;
      }
    };
  }

  async function openCase(id = caseId) {
    const guest = guestStore(id);
    const link = document.querySelector('[data-account-link]');
    const accountPage = () => accountHref(link?.dataset.accountReturn ?? (location.pathname + location.search + location.hash));
    if (link) {
      const updateLink = () => { link.href = accountPage(); };
      updateLink();
      window.addEventListener('hashchange', updateLink);
    }
    let result;
    try {
      result = await request(undefined, id);
    } catch {
      // The guest reader continues to work during an account service outage.
    }
    if (!result || result.status !== 200) {
      const panel = document.querySelector('[data-sync]');
      panel.hidden = false;
      panel.querySelector('[data-sync-status]').textContent = 'Account sync is unavailable. This page is using guest saves.';
      return guest;
    }
    if (!result.body.account) return guest;
    const store = syncStore(id, result.body.account, result.body.saves);
    if (link) {
      link.textContent = 'Account';
      link.addEventListener('click', async event => {
        if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        if (await store.flush()) location.href = accountPage();
      });
    }
    return store;
  }

  return {
    caseId, accountHref, guestSaves, openCase, readGuestJournal, readJournal,
    recordAttempt, request, requestProfile: () => request(undefined, undefined, false, true),
    isSolved: score => score > 95
  };
})();
