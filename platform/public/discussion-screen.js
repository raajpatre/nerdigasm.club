import { isThreadId } from './routes.js';
import { actionButton, citationLinks, discussionRequest, element, postContent } from './theories.js';

export function setupDiscussion(discussion, { onThreadChange } = {}) {
  const find = name => discussion.querySelector('[data-' + name + ']');
  const path = discussion.dataset.casePath;
  const base = path + '/discussion';
  const gate = find('spoiler-gate');
  const draftLink = gate.querySelector('a');
  const status = find('discussion-status');
  const all = find('all-theories');
  const posts = find('theories');
  const root = find('thread-post');
  const toolbar = find('discussion-toolbar');
  const more = find('more-theories');
  const replyForm = find('reply-form');
  const replyStatus = find('reply-status');
  const replyButton = replyForm.querySelector('button');
  const reportDialog = find('report-dialog');
  const reportForm = reportDialog.querySelector('form');
  const reportStatus = find('report-status');
  const sendReport = reportForm.querySelector('[type="submit"]');
  const cancelReport = find('cancel-report');
  const sortButtons = [...toolbar.querySelectorAll('[data-sort]')];
  const date = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });
  const caseId = discussion.dataset.discussion;
  let after;
  let thread;
  let sort;
  let viewer;
  let ownThread;
  let reportTarget;
  let requestId;
  let loading = false;
  let writing = false;
  let view = 0;

  async function change(control, feedback, data) {
    if (writing) {
      feedback.textContent = 'Wait for the current action to finish.';
      return null;
    }
    if (!viewer) return null;
    writing = control.disabled = true;
    feedback.textContent = '';
    const currentView = view;
    try {
      const result = await discussionRequest({}, { ...data, caseId, accountId: viewer.accountId });
      if (view !== currentView) return null;
      if (result.status !== 200 && result.status !== 201) {
        feedback.textContent = result.body.error ?? 'That action could not be completed.';
        return null;
      }
      return result.body;
    } catch {
      if (view === currentView) feedback.textContent = 'Could not confirm the action. Try again.';
      return null;
    } finally {
      writing = control.disabled = false;
    }
  }

  function openReport(target) {
    reportTarget = target;
    reportForm.reset();
    reportStatus.textContent = '';
    reportDialog.showModal();
  }

  function controls(post, item, locked) {
    const area = document.createElement('div');
    area.className = 'post-actions';
    const score = element('output', String(post.score));
    score.setAttribute('aria-label', 'Net votes');
    const buttons = new Map();
    function showVote() {
      score.value = String(post.score);
      for (const [value, button] of buttons) button.setAttribute('aria-pressed', String(post.vote === value));
    }
    for (const [value, label, symbol] of [[1, 'Upvote', '↑'], [-1, 'Downvote', '↓']]) {
      const button = actionButton(symbol, async event => {
        const control = event.currentTarget;
        const result = await change(control, status, {
          action: 'vote', ...item, value: post.vote === value ? 0 : value
        });
        if (!result) return;
        Object.assign(post, result);
        showVote();
        if ((!thread || item.replyId) && sort === 'top') {
          const focused = document.activeElement === control;
          await load();
          if (focused) posts.querySelector('[data-item-id="' + post.id + '"] button[aria-label="' + label + '"]')?.focus();
        }
      }, 'vote-button');
      button.setAttribute('aria-label', label);
      button.disabled = locked || !post.canVote;
      buttons.set(value, button);
    }
    showVote();
    area.append(buttons.get(1), score, buttons.get(-1), actionButton('Report', () => openReport(item)));
    if (viewer.moderator) {
      const moderation = actionButton('Hide', async event => {
        if (await change(event.currentTarget, status, { action: 'moderate', ...item, command: 'hide' })) await load();
      });
      area.append(moderation);
      if (thread && !item.replyId) {
        area.append(actionButton(locked ? 'Unlock thread' : 'Lock thread', async event => {
          if (await change(event.currentTarget, status, {
            action: 'moderate', ...item, command: locked ? 'unlock' : 'lock'
          })) await load();
        }));
      }
    }
    return area;
  }

  function card(post, locked, isReply = false) {
    const article = document.createElement('article');
    article.className = 'theory-post';
    article.dataset.itemId = post.id;
    const byline = document.createElement('header');
    const heading = element(isReply ? 'h3' : 'h2', post.author);
    if (!isReply && !thread) {
      const link = element('a', post.author);
      link.href = base + '/' + post.id;
      link.dataset.threadLink = post.id;
      heading.replaceChildren(link);
    }
    const time = element('time', date.format(new Date(post.publishedAt)));
    time.dateTime = post.publishedAt;
    byline.append(heading, time);
    if (post.id === ownThread) byline.append(element('p', 'Your opening theory'));
    if (isReply && !post.canVote) byline.append(element('p', 'Your reply'));

    const item = { threadId: isReply ? thread : post.id, ...(isReply && { replyId: post.id }) };
    article.append(byline);
    if (isReply) {
      const body = element('p', post.body);
      body.className = 'reply-body';
      article.append(body);
      if (post.exhibits.length) article.append(citationLinks(post.exhibits, discussion.dataset.reader));
    } else {
      article.append(postContent(post, discussion.dataset.reader));
      if (!thread) {
        const link = element('a', 'Open thread');
        link.className = 'thread-link';
        link.href = base + '/' + post.id;
        link.dataset.threadLink = post.id;
        article.append(link);
      }
    }
    article.append(controls(post, item, locked));
    return article;
  }

  function clearPosts() {
    viewer = null;
    posts.replaceChildren();
    root.replaceChildren();
    more.hidden = toolbar.hidden = all.hidden = replyForm.hidden = find('thread-locked').hidden = true;
    gate.hidden = false;
    if (reportDialog.open) reportDialog.close();
  }

  async function load(append = false) {
    if (loading) return;
    loading = more.disabled = true;
    sortButtons.forEach(button => { button.disabled = true; });
    status.textContent = 'Checking discussion access…';
    const currentView = view;
    try {
      const query = { case: caseId, sort };
      if (thread) query.thread = thread;
      if (append && after) query.after = after;
      const result = await discussionRequest(query);
      if (view !== currentView) return;
      if (result.status === 401 || result.status === 403) {
        clearPosts();
        status.textContent = '';
        return;
      }
      if (result.status === 404) {
        clearPosts();
        gate.hidden = true;
        all.hidden = false;
        status.textContent = 'This theory thread could not be found.';
        return;
      }
      if (result.status !== 200) {
        status.textContent = result.body.error ?? 'Could not load discussion. Refresh to try again.';
        return;
      }

      const body = result.body;
      ownThread = body.ownThread;
      viewer = body.viewer;
      const rows = thread ? body.replies : body.posts;
      const locked = body.post?.locked;
      gate.hidden = true;
      toolbar.hidden = false;
      all.hidden = !thread;
      find('moderation-link').hidden = !viewer.moderator;
      find('thread-locked').hidden = !locked;
      if (thread) {
        root.replaceChildren(card(body.post, locked));
        replyForm.hidden = locked;
        find('reply-label').textContent = thread === ownThread ? 'Add a follow-up' : 'Reply to this theory';
        replyButton.textContent = thread === ownThread ? 'Post follow-up' : 'Post reply';
      }

      for (const button of sortButtons) button.setAttribute('aria-pressed', String(button.dataset.sort === sort));
      if (!append) posts.replaceChildren();
      const existing = new Set([...posts.children].map(item => item.dataset.itemId));
      posts.append(...rows.filter(post => !existing.has(post.id)).map(post => card(post, thread ? locked : post.locked, Boolean(thread))));
      after = body.after;
      more.hidden = !after;
      status.textContent = posts.childElementCount ? '' : thread ? 'No replies yet.' : 'No visible theories yet.';
    } catch {
      if (view === currentView) status.textContent = 'Could not load discussion. Refresh to try again.';
    } finally {
      if (view === currentView) {
        loading = more.disabled = false;
        sortButtons.forEach(button => { button.disabled = false; });
      }
    }
  }

  function showThread(nextThread) {
    const hadAccess = Boolean(viewer);
    view++;
    loading = false;
    clearPosts();
    if (hadAccess) gate.hidden = true;
    if (thread !== nextThread) {
      thread = nextThread;
      after = requestId = null;
      sort = thread ? 'new' : 'top';
      replyForm.reset();
      replyStatus.textContent = '';
      draftLink.href = path + '/theory' + (isThreadId(thread) ? '?thread=' + thread : '');
      more.textContent = thread ? 'Load more replies' : 'Load more theories';
      toolbar.querySelector('[role="group"]').setAttribute('aria-label', thread ? 'Sort replies' : 'Sort theories');
    }
    return load();
  }

  replyForm.addEventListener('submit', async event => {
    event.preventDefault();
    const body = replyForm.querySelector('textarea').value;
    const exhibits = [...replyForm.querySelectorAll('[data-reply-exhibit]')].map(select => select.value).filter(Boolean);
    if (!body.trim() || new Set(exhibits).size !== exhibits.length) {
      replyStatus.textContent = 'Write a reply and use each exhibit at most once.';
      return;
    }
    requestId ??= crypto.randomUUID();
    const result = await change(replyButton, replyStatus, { action: 'reply', threadId: thread, requestId, body, exhibits });
    if (result) {
      replyForm.reset();
      requestId = null;
      sort = 'new';
      await load();
      replyStatus.textContent = 'Reply posted.';
    }
  });

  reportForm.addEventListener('submit', async event => {
    event.preventDefault();
    const reason = reportForm.querySelector('textarea').value;
    if (!reason.trim()) {
      reportStatus.textContent = 'Explain why you’re reporting this post.';
      return;
    }
    cancelReport.disabled = true;
    try {
      if (await change(sendReport, reportStatus, { action: 'report', ...reportTarget, reason })) {
        reportDialog.close();
        status.textContent = 'Report sent for review.';
      }
    } finally {
      cancelReport.disabled = false;
    }
  });
  cancelReport.addEventListener('click', () => reportDialog.close());
  reportDialog.addEventListener('cancel', event => {
    if (sendReport.disabled) event.preventDefault();
  });

  for (const button of sortButtons) button.addEventListener('click', () => {
    if (writing || loading || sort === button.dataset.sort) return;
    sort = button.dataset.sort;
    load();
  });
  more.addEventListener('click', () => load(true));
  if (onThreadChange) {
    discussion.addEventListener('click', event => {
      const link = event.target.closest('[data-thread-link], [data-all-theories]');
      if (!link || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      onThreadChange(link.dataset.threadLink ?? null);
    });
  }
  window.addEventListener('pagehide', event => {
    if (!event.persisted) return;
    view++;
    loading = false;
    clearPosts();
  });
  window.addEventListener('pageshow', event => {
    if (event.persisted && !discussion.closest('[hidden]')) load();
  });
  return showThread;
}

const standalone = document.querySelector('[data-discussion]:not([data-desk-discussion])');
if (standalone) {
  const base = standalone.dataset.casePath + '/discussion';
  const path = location.pathname.replace(/\/$/, '');
  setupDiscussion(standalone)(path === base ? null : path.slice(base.length + 1));
}
