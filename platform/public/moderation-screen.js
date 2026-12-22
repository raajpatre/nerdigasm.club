import { actionButton, discussionRequest, element } from './theories.js';

const queue = document.querySelector('[data-moderation]');
if (queue) {
  const find = name => queue.querySelector('[data-' + name + ']');
  const caseId = queue.dataset.moderation;
  const path = queue.dataset.casePath + '/discussion/';
  const content = find('moderation-content');
  const status = find('moderation-status');
  const reports = find('reports');
  const managed = find('managed');
  const actions = find('actions');
  const date = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });
  const actionNames = {
    hide: 'Hid', restore: 'Restored', lock: 'Locked', unlock: 'Unlocked', resolve: 'Resolved'
  };
  let accountId;
  let busy = false;

  async function apply(item, command, control) {
    if (busy || !accountId) return;
    busy = control.disabled = true;
    try {
      const result = await discussionRequest({}, {
        action: 'moderate', caseId, accountId, threadId: item.threadId, replyId: item.replyId,
        command, ...(command === 'resolve' && { reportId: item.reportId })
      });
      if (result.status !== 200) {
        status.textContent = result.body.error ?? 'The moderation action could not be completed.';
        if (result.status === 401 || result.status === 403) clear();
        return;
      }
      await load(result.body.changed ? 'Moderation action recorded.' : 'This item is already up to date.');
    } catch {
      status.textContent = 'Could not confirm the moderation action. Try again.';
    } finally {
      busy = control.disabled = false;
    }
  }

  function card(item) {
    const article = document.createElement('article');
    article.className = 'theory-post moderation-card';
    const kind = item.replyId ? 'reply' : 'theory';
    const heading = element('h3', item.reportId ? 'Reported ' + kind : kind === 'theory' ? 'Opening theory' : 'Reply');
    const text = element('p', item.body);
    text.className = 'reply-body';
    article.append(heading, text);
    if (item.reportId) {
      const report = element('p', item.reason);
      report.className = 'reply-body';
      article.append(element('h4', 'Report reason'), report,
        element('p', item.reporter + ' · ' + date.format(new Date(item.createdAt))));
    }

    const controls = document.createElement('div');
    controls.className = 'post-actions';
    const visibility = item.hidden ? 'restore' : 'hide';
    controls.append(actionButton((item.hidden ? 'Restore ' : 'Hide ') + kind,
      event => apply(item, visibility, event.currentTarget)));
    if (!item.replyId || item.reportId) {
      controls.append(actionButton(item.locked ? 'Unlock thread' : 'Lock thread',
        event => apply({ ...item, replyId: null }, item.locked ? 'unlock' : 'lock', event.currentTarget)));
    }
    if (item.reportId) {
      controls.append(actionButton('Resolve report', event => apply(item, 'resolve', event.currentTarget)));
    }
    if (!item.hidden) {
      const link = element('a', 'Open thread');
      link.href = path + item.threadId;
      controls.append(link);
    }
    article.append(controls);
    return article;
  }

  function clear() {
    accountId = null;
    content.hidden = true;
    reports.replaceChildren();
    managed.replaceChildren();
    actions.replaceChildren();
  }

  async function load(message = '') {
    try {
      const result = await discussionRequest({ case: caseId, mode: 'moderation' });
      if (result.status !== 200) {
        clear();
        status.textContent = result.status === 401 || result.status === 403
          ? 'Moderator access required.' : 'The moderation queue is unavailable.';
        return;
      }
      accountId = result.body.accountId;
      const items = result.body;
      reports.replaceChildren(...(items.reports.length ? items.reports.map(card) : [element('p', 'No open reports.')]));
      managed.replaceChildren(...(items.managed.length
        ? items.managed.map(card) : [element('p', 'No hidden posts or locked threads.')]));
      actions.replaceChildren(...(items.actions.length ? items.actions.map(log => {
        const target = log.action === 'resolve' ? 'a report' :
          log.action === 'lock' || log.action === 'unlock' ? 'a thread' : log.replyId ? 'a reply' : 'a theory';
        return element('li', actionNames[log.action] + ' ' + target + ' · '
          + (log.moderator ?? 'Previous moderator') + ' · ' + date.format(new Date(log.createdAt)));
      }) : [element('li', 'No recorded actions yet.')]));
      content.hidden = false;
      status.textContent = message;
    } catch {
      status.textContent = 'Could not load the moderation queue. Refresh to try again.';
    }
  }

  window.addEventListener('pagehide', event => { if (event.persisted) clear(); });
  window.addEventListener('pageshow', event => { if (event.persisted) load(); });
  load();
}
