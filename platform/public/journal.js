const dialog = document.querySelector('#desk-journal');
const cover = document.querySelector('[data-journal-open]');
const spread = dialog.querySelector('[data-journal-spread]');
const indexPage = spread.querySelector('.journal-index');
const casePage = spread.querySelector('.journal-page');
const title = indexPage.querySelector('h2');
const index = dialog.querySelector('[data-journal-cases]');
const entry = dialog.querySelector('[data-journal-page]');
const status = dialog.querySelector('[data-journal-status]');
const back = dialog.querySelector('[data-journal-back]');
const close = dialog.querySelector('.journal-close button');
const narrow = matchMedia('(max-width: 42rem)');
const phone = matchMedia('(max-width: 36rem)');
const motion = matchMedia('(prefers-reduced-motion: reduce)');
const catalogue = JSON.parse(dialog.dataset.cases);
const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' });
let selected;
let opening = 0;
let movingCover;
let animations = [];
let coverNeedsLayout = false;
let closing = false;
let resumeTransition = false;
let resumeZoom;

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function renderAttempt(attempt, number, reader) {
  const details = element('details', undefined, 'journal-attempt');
  const summary = element('summary');
  const date = Date.parse(attempt.filedAt);
  const label = 'Attempt ' + number + (Number.isFinite(date) ? ' · ' + dateFormat.format(date) : '');
  summary.append(element('span', label), element('strong', attempt.score.total + '%'));
  details.append(summary);
  const report = element('ol', undefined, 'journal-report');
  for (const [index, statement] of attempt.report.entries.entries()) {
    const item = element('li');
    item.append(element('h5', 'Question ' + (index + 1) + ' · ' + attempt.score.questions[index] + ' / 20'),
      element('p', statement.answer), element('p', statement.reason));
    const citations = element('div', undefined, 'journal-citations');
    for (const citation of statement.cites) {
      const link = element('a', citation);
      link.href = reader + '#exhibit-' + citation;
      citations.append(link);
    }
    item.append(citations, element('p', statement.challenge.prompt), element('p', statement.reply));
    report.append(item);
  }
  details.append(report, element('h4', 'Notes when filed'),
    element('p', attempt.notes || 'No notes recorded.', 'journal-notes'));
  return details;
}

function renderEntry(caseRecord, button, reveal = false) {
  const { title, issue, notes, attempts, best, label, reader, path, awaitingScore } = caseRecord;
  selected?.removeAttribute('aria-current');
  selected = button;
  selected.setAttribute('aria-current', 'true');
  const heading = element('h3', title);
  heading.tabIndex = -1;
  const meta = element('p', 'Case ' + issue + ' · ' + label + (best === null ? '' : ' · Best ' + best + '%'), 'journal-meta');
  const resume = element('a', best === null ? 'Resume investigation' : 'Open casebook');
  resume.href = reader ? reader + (awaitingScore || best !== null ? '#questions' : '') : path;
  if (best === null) resume.addEventListener('click', event => resumeInvestigation(event, heading));
  entry.replaceChildren(meta, heading, resume, element('h4', 'My notes'),
    element('p', notes || 'No notes yet.', 'journal-notes'));
  if (awaitingScore) entry.append(element('p', 'Open the casebook to score your saved report.'));
  if (attempts.length) {
    entry.append(element('h4', 'Attempt history'));
    for (const [index, attempt] of attempts.entries()) {
      entry.append(renderAttempt(attempt, attempts.length - index, reader));
    }
  }
  if (reveal) {
    spread.dataset.page = 'entry';
    entry.parentElement.scrollTop = 0;
    heading.focus({ preventScroll: true });
  }
}

async function resumeInvestigation(event, heading) {
  if (phone.matches || motion.matches || event.defaultPrevented || event.button !== 0
      || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  if (closing || resumeTransition) return;
  const destination = event.currentTarget.href;
  resumeTransition = true;
  try {
    await Promise.all(animations.map(animation => animation.finished));
    if (closing || !dialog.open || !heading.isConnected) return;

    const page = spread.getBoundingClientRect();
    const text = document.createRange();
    text.selectNodeContents(heading);
    const target = text.getBoundingClientRect();
    const width = document.documentElement.clientWidth;
    const height = document.documentElement.clientHeight;
    const scale = Math.max(1.15, Math.min(3, width * .8 / target.width));
    const x = width / 2 - page.left - (target.left - page.left + target.width / 2) * scale;
    const y = height / 2 - page.top - (target.top - page.top + target.height / 2) * scale;

    resumeZoom = spread.animate([
      { transformOrigin: '0 0', transform: 'translate(0, 0) scale(1)' },
      { transformOrigin: '0 0', transform: `translate(${x}px, ${y}px) scale(${scale})` }
    ], { duration: 650, easing: 'cubic-bezier(.4, 0, .2, 1)', fill: 'forwards' });
    await resumeZoom.finished;
    location.assign(destination);
  } catch {
    // Closing the journal or leaving the page cancels the transition.
  } finally {
    resumeTransition = false;
  }
}

function summarize(caseInfo, journal) {
  const attempts = [...journal.attempts].sort((a, b) => (Date.parse(b.filedAt) || 0) - (Date.parse(a.filedAt) || 0));
  const best = attempts.reduce((highest, { score }) => Math.max(highest ?? 0, score.total), null);
  let report;
  try { report = JSON.parse(journal.report); } catch {}
  const awaitingScore = best === null && report?.entries?.length === 5 && Boolean(report.entries.at(-1).reply);
  return {
    ...caseInfo, ...journal, attempts, best, awaitingScore,
    started: Boolean(report || journal.notes || attempts.length),
    label: best === null ? 'In progress' : rjAccount.isSolved(best) ? 'Solved' : 'Unsolved'
  };
}

function liftCover(origin, width, height) {
  const singlePage = narrow.matches;
  const target = dialog.getBoundingClientRect();
  const hingeX = singlePage ? .5 : .75;
  const leafWidth = target.width * (singlePage ? 1 : .5);
  const x = origin.left + origin.width / 2 - target.left - target.width * hingeX;
  const y = origin.top + origin.height / 2 - target.top - target.height / 2;
  const timing = { duration: 1250, fill: 'both' };
  const travel = 'cubic-bezier(.3, 0, .25, 1)';
  const swingStart = .35;
  movingCover = element('div', undefined, 'journal-hinge');
  movingCover.inert = true;
  movingCover.setAttribute('aria-hidden', 'true');
  const front = cover.cloneNode(true);
  front.removeAttribute('data-journal-open');
  movingCover.append(front, element('div', undefined, 'journal-cover-liner'));
  spread.append(movingCover);
  const ink = [...indexPage.children, entry, back, close.parentElement];
  animations = [
    spread.animate([
      { transform: `translate(${x}px, ${y}px) rotate(-8deg) scale(${width / leafWidth}, ${height / target.height})`, easing: travel },
      { transform: 'translateY(-16px)', offset: .38, easing: travel },
      { transform: 'translateY(-12px)', offset: .84, easing: travel },
      { transform: 'translateY(0)' }
    ], timing),
    movingCover.animate([
      { transform: 'rotateY(0)' },
      { transform: 'rotateY(0)', offset: swingStart, easing: 'cubic-bezier(.4, .04, .65, 1)' },
      { transform: 'rotateY(-178deg)', offset: .86, easing: travel },
      { transform: 'rotateY(-182deg)', offset: .93, easing: travel },
      { transform: 'rotateY(-180deg)' }
    ], timing),
    ...ink.map(node => node.animate([{ opacity: 0 }, { opacity: 0, offset: .86 }, { opacity: 1 }], timing))
  ];
  // The right-hand paper is underneath the closed cover during the lift.
  // Reveal it only as the hinge exposes it, and tuck it away again on close.
  const paper = [{ opacity: 0 }, { opacity: 0, offset: swingStart + .1 }, { opacity: 1, offset: .64 }, { opacity: 1 }];
  animations.push(casePage.animate(paper, timing));
  if (singlePage) {
    animations.push(indexPage.animate(paper, timing));
  } else {
    animations.push(indexPage.animate([{ opacity: 0 }, { opacity: 0, offset: .94 }, { opacity: 1 }], timing));
  }
  // Keep both cover faces in 3D for the entire swing. Fading the hinge
  // itself flattens its children and can expose the front at the wrong angle.
  const hinge = movingCover;
  Promise.all(animations.map(animation => animation.finished)).then(() => {
    if (!closing && movingCover === hinge) hinge.hidden = true;
  }, () => {});
}

function clearCoverAnimation() {
  for (const animation of animations) animation.cancel();
  animations = [];
  movingCover?.remove();
  movingCover = undefined;
  coverNeedsLayout = false;
}

function closeJournal() {
  if (!dialog.open || closing) return;
  closing = true;
  resumeZoom?.cancel();
  resumeZoom = undefined;
  if (phone.matches || motion.matches || !animations.length) {
    dialog.close();
    return;
  }
  if (coverNeedsLayout) {
    clearCoverAnimation();
    liftCover(cover.getBoundingClientRect(), cover.offsetWidth, cover.offsetHeight);
    for (const animation of animations) animation.finish();
  }
  movingCover.hidden = false;
  for (const animation of animations) animation.reverse();
  Promise.all(animations.map(animation => animation.finished)).then(() => dialog.close(), () => {});
}

async function showJournal() {
  if (dialog.open || cover.inert) return;
  const origin = cover.getBoundingClientRect();
  const width = cover.offsetWidth;
  const height = cover.offsetHeight;
  const openingId = ++opening;
  selected = undefined;
  spread.dataset.page = 'index';
  index.replaceChildren();
  entry.replaceChildren();
  status.textContent = 'Opening your journal…';
  title.tabIndex = -1;
  title.autofocus = true;
  dialog.showModal();
  if (!phone.matches && !motion.matches && width && height) liftCover(origin, width, height);
  const cases = await Promise.all(catalogue.map(async info => summarize(info, await rjAccount.readJournal(info.id))));
  if (openingId !== opening || !dialog.open) return;
  const recorded = cases.filter(item => item.started);
  const unavailable = cases.some(item => item.accountUnavailable);
  const empty = recorded.length ? '' : 'Your cases will appear here when you begin investigating.';
  status.textContent = unavailable ? 'Some account records could not be loaded. ' + empty : empty;
  for (const caseRecord of recorded) {
    const row = element('li');
    const button = element('button', undefined, 'journal-case');
    const points = caseRecord.best === null ? '' : ' · Best ' + caseRecord.best + '%';
    button.type = 'button';
    button.append(element('small', 'Case ' + caseRecord.issue), element('strong', caseRecord.title),
      element('span', caseRecord.label + points, 'journal-meta'));
    button.addEventListener('click', () => renderEntry(caseRecord, button, true));
    row.append(button);
    index.append(row);
    if (!selected && !narrow.matches) renderEntry(caseRecord, button);
  }
}

cover.addEventListener('click', () => {
  history.replaceState(history.state, '', '#journal');
  showJournal();
});
back.addEventListener('click', () => {
  spread.dataset.page = 'index';
  selected?.focus();
});
dialog.addEventListener('close', () => {
  opening++;
  resumeZoom?.cancel();
  resumeZoom = undefined;
  clearCoverAnimation();
  closing = false;
  if (location.hash === '#journal') history.replaceState(history.state, '', location.pathname + location.search);
  cover.focus();
});
window.addEventListener('resize', () => {
  if (!dialog.open || !animations.length) return;
  if (closing) {
    dialog.close();
    return;
  }
  coverNeedsLayout = true;
  if (!movingCover.hidden) {
    for (const animation of animations) animation.finish();
  }
});
window.addEventListener('pagehide', () => {
  resumeZoom?.cancel();
  resumeZoom = undefined;
});
dialog.addEventListener('cancel', event => {
  event.preventDefault();
  closeJournal();
});
close.closest('form').addEventListener('submit', event => {
  event.preventDefault();
  closeJournal();
});
window.addEventListener('hashchange', () => {
  if (location.hash === '#journal') showJournal();
  else closeJournal();
});
if (location.hash === '#journal') showJournal();
