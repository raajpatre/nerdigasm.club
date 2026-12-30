import { deskAccountPath, deskDiscussionPath, deskDiscussionUrl, deskTheoryPath, isThreadId } from './routes.js';
import './journal.js';

const desk = document.querySelector('[data-desk]');
const canvas = desk.querySelector('canvas');
const props = new Map(Array.from(desk.querySelectorAll('[data-prop]'), element => [element.dataset.prop, element]));
const panels = new Map(Array.from(desk.querySelectorAll('[data-desk-panel]'), element => [element.dataset.deskPanel, element]));
const caseNote = desk.querySelector('.desk__case-note');
const briefing = caseNote?.querySelector('[data-case-briefing]');
const casePages = new Map(Array.from(caseNote?.querySelectorAll('[data-case-page]') ?? [],
  page => [page.dataset.casePage, page]));
const theoryEditor = caseNote?.querySelector('[data-desk-theory-editor]');
const discussion = caseNote?.querySelector('[data-desk-discussion]');
const turningSheet = panels.get('case')?.querySelector('[data-case-turn]');
const newspaper = props.get('newspaper');
const newsCover = panels.get('newspaper').querySelector('.desk__news-front');
const newsHeadline = newspaper.querySelector('.desk__gazette-headline');
const newsPortrait = newspaper.querySelector('img');
const defaultHeadline = newsHeadline.textContent;
const defaultPortrait = newsPortrait.getAttribute('src');
const motion = matchMedia('(prefers-reduced-motion: reduce)');
const phone = matchMedia('(max-width: 36rem)');
const discussionHash = deskDiscussionPath.slice(1);
const discussionThreadPrefix = discussionHash + '-';
const bookDuration = 1650;
const bookResponseTime = 60;
const liftEnd = .32;
const swingEnd = .88;
let open = 'idle';
let hovered;
let focused;
let scene;
let sceneLoading = false;
let accountReady;
let theoryReady;
let discussionReady;
let casePage = 'briefing';
let discussionThread = null;
let turningPage = false;
const accountLookup = rjAccount.requestProfile().catch(() => null);
accountLookup.then(result => personalizeNewspaper(result?.body.profile));
let archiveCorners;
let bookOrigin;
let bookProgress = 0;
let bookVelocity = 0;
let bookTarget = 0;
let bookFrame = 0;
let bookTime = 0;

function canAnimate(folder) {
  return panels.has(folder);
}

function personalizeNewspaper(profile) {
  const headline = profile ? profile.name + ' in action' : defaultHeadline;
  const portrait = profile?.photoUrl || defaultPortrait;
  if (newsHeadline.textContent === headline && newsPortrait.getAttribute('src') === portrait) return;
  newsHeadline.textContent = headline;
  newspaper.setAttribute('aria-label', 'Account. ' + headline);
  newsCover.querySelector('[data-gazette-headline]').textContent = headline;
  const coverPhoto = newsCover.querySelector('img');
  coverPhoto.alt = profile?.photoUrl ? 'Profile photo of ' + profile.name : 'A silhouetted figure in a hat and overcoat';
  if (coverPhoto.getAttribute('src') !== portrait) coverPhoto.src = portrait;
  if (newsPortrait.getAttribute('src') !== portrait) {
    newsPortrait.crossOrigin = 'anonymous';
    newsPortrait.src = portrait;
  }
  scene?.setNewspaper(headline, newsPortrait);
}

function ramp(value) {
  const t = Math.min(1, Math.max(0, value));
  return t * t * (3 - 2 * t);
}

function layoutBook() {
  const panel = panels.get(open);
  if (!canAnimate(open) || !panel.offsetWidth) {
    bookOrigin = undefined;
    return;
  }
  const deskRect = desk.getBoundingClientRect();
  if (open === 'newspaper') {
    const folded = newspaper.getBoundingClientRect();
    const centerX = newsCover.offsetLeft + newsCover.offsetWidth / 2;
    const centerY = newsCover.offsetTop + newsCover.offsetHeight / 2;
    panel.style.transformOrigin = centerX + 'px ' + centerY + 'px';
    bookOrigin = {
      x: folded.left + folded.width / 2 - (deskRect.left + deskRect.width / 2 - panel.offsetWidth / 2 + centerX),
      y: folded.top + folded.height / 2 - (deskRect.top + deskRect.height / 2 - panel.offsetHeight / 2 + centerY),
      rotation: .157,
      scaleX: folded.width / newsCover.offsetWidth,
      scaleY: folded.height / newsCover.offsetHeight
    };
    return;
  }
  let x, y, width, height, rotation;
  if (open === 'archive' && scene && archiveCorners) {
    const [top, right, bottom] = archiveCorners;
    const dx = (right[0] - top[0]) * deskRect.width / 2;
    const dy = (top[1] - right[1]) * deskRect.height / 2;
    x = (top[0] + bottom[0]) * deskRect.width / 4;
    y = -(top[1] + bottom[1]) * deskRect.height / 4;
    width = Math.hypot(dx, dy);
    height = Math.hypot((bottom[0] - top[0]) * deskRect.width / 2, (top[1] - bottom[1]) * deskRect.height / 2);
    rotation = Math.atan2(dy, dx);
  } else {
    const prop = props.get(open);
    const rect = prop.getBoundingClientRect();
    const image = prop.querySelector('img');
    width = prop.offsetWidth;
    height = prop.offsetHeight;
    if (image?.naturalWidth && getComputedStyle(image).display !== 'none') {
      const scale = Math.min(width / image.naturalWidth, height / image.naturalHeight);
      width = image.naturalWidth * scale;
      height = image.naturalHeight * scale;
    }
    rotation = (open === 'archive' ? 7 : -8) * Math.PI / 180;
    x = rect.left + rect.width / 2 - deskRect.left - deskRect.width / 2 - Math.cos(rotation) * width / 2;
    y = rect.top + rect.height / 2 - deskRect.top - deskRect.height / 2 - Math.sin(rotation) * width / 2;
  }
  if (open === 'archive') {
    panel.style.setProperty('--archive-spread-width', 2 * width * 1.2 + 'px');
  }
  bookOrigin = { x, y, rotation, scaleX: 2 * width / panel.offsetWidth, scaleY: height / panel.offsetHeight };
}

function renderBook() {
  const progress = bookProgress;
  if (open === 'newspaper' && bookOrigin) {
    const { style } = panels.get(open);
    const { x, y, rotation, scaleX, scaleY } = bookOrigin;
    const travel = ramp(progress / .52);
    const unfold = ramp((progress - .18) / .68);
    const lift = Math.sin(Math.PI * progress);
    const rebound = Math.sin((progress - .74) * 42) * ramp((progress - .74) / .08) * (1 - progress) * .34;
    style.setProperty('--paper-x', x * (1 - travel) + 'px');
    style.setProperty('--paper-y', (y * (1 - travel) - lift * 22) + 'px');
    style.setProperty('--paper-rotation', (rotation * (1 - travel) - lift * .03) + 'rad');
    style.setProperty('--paper-scale-x', 1 + (scaleX - 1) * (1 - travel));
    style.setProperty('--paper-scale-y', 1 + (scaleY - 1) * (1 - travel));
    style.setProperty('--paper-hinge', (-Math.PI / 2 * (1 - unfold) + rebound) + 'rad');
    style.setProperty('--paper-curl', (Math.sin(unfold * Math.PI) * .55 + rebound * 2) + 'rad');
    style.setProperty('--paper-shadow', Math.sin(unfold * Math.PI) * .48);
    style.setProperty('--paper-ink', ramp((progress - .65) / .29));
    scene?.setOpen(open);
    return;
  }
  // Lift the closed book, turn its cover in place, then lower the open book.
  const travel = ramp((progress - .04) / (liftEnd - .04));
  const hinge = Math.PI * ramp((progress - liftEnd) / (swingEnd - liftEnd));
  const lift = ramp(progress / .24) * (1 - ramp((progress - swingEnd) / (1 - swingEnd)));
  if (canAnimate(open)) {
    const { style } = panels.get(open);
    const liftHeight = 26 * lift;
    if (bookOrigin) {
      const { x, y, rotation, scaleX, scaleY } = bookOrigin;
      const rest = 1 - travel;
      style.setProperty('--book-x', x * rest + 'px');
      style.setProperty('--book-y', (y * rest - liftHeight) + 'px');
      style.setProperty('--book-rotation', rotation * rest + 'rad');
      style.setProperty('--book-scale-x', 1 + (scaleX - 1) * rest);
      style.setProperty('--book-scale-y', 1 + (scaleY - 1) * rest);
    }
    style.setProperty('--book-angle', -hinge + 'rad');
    style.setProperty('--book-lift', liftHeight + 'px');
    style.setProperty('--book-light', 1 - .22 * Math.sin(hinge));
    style.setProperty('--book-reveal', ramp((hinge - 1.65) / .9));
  }
  scene?.setOpen(open, open === 'case' ? { travel, hinge, lift } : undefined);
}

function stepBook(now) {
  // Ease into the new direction so reversing mid-swing keeps the cover moving smoothly.
  const elapsed = Math.min(48, Math.max(0, now - bookTime));
  const speed = (2 * bookTarget - 1) / (open === 'newspaper' ? 1040 : bookDuration);
  const response = 1 - Math.exp(-elapsed / bookResponseTime);
  const distance = speed * elapsed + (bookVelocity - speed) * bookResponseTime * response;
  bookProgress = Math.min(1, Math.max(0, bookProgress + distance));
  bookVelocity += (speed - bookVelocity) * response;
  bookTime = now;
  if (bookProgress === bookTarget) {
    settleBook();
    return;
  }
  renderBook();
  bookFrame = requestAnimationFrame(stepBook);
}

function settleBook() {
  cancelAnimationFrame(bookFrame);
  bookFrame = 0;
  bookVelocity = 0;
  bookProgress = bookTarget;
  if (bookTarget === 0 && canAnimate(open)) {
    returnToDesk();
  } else {
    renderBook();
    if (open === 'newspaper') {
      const panel = panels.get(open);
      panel.inert = false;
      if (!phone.matches) panel.querySelector('[data-close-desk]').focus({ preventScroll: true });
    }
  }
}

function moveBook(target) {
  if (!phone.matches) layoutBook();
  bookTarget = target;
  panels.get(open).inert = target === 0 || open === 'newspaper';
  props.get(open).setAttribute('aria-expanded', String(target === 1));
  if (phone.matches || motion.matches || (bookProgress === target && bookVelocity === 0)) {
    settleBook();
    return;
  }
  renderBook();
  if (bookFrame) return;
  bookTime = performance.now();
  bookFrame = requestAnimationFrame(stepBook);
}

function show(folder) {
  const readingNewspaper = folder === 'newspaper';
  const wasReadingNewspaper = open === 'newspaper';
  const leavingCase = open === 'case' && folder !== 'case';
  const liftFromDesk = readingNewspaper || folder === 'archive';
  if (canAnimate(open)) {
    cancelAnimationFrame(bookFrame);
    bookFrame = 0;
    bookOrigin = undefined;
    bookProgress = 0;
    bookVelocity = 0;
  }
  open = folder;
  desk.dataset.open = folder;
  for (const [name, panel] of panels) {
    const active = name === open;
    panel.hidden = !active;
    panel.inert = !active;
    props.get(name).setAttribute('aria-expanded', String(active));
  }
  for (const [name, prop] of props) prop.inert = liftFromDesk || (folder === 'case' && name !== 'case');
  desk.querySelector('[data-journal-open]').inert = folder !== 'idle';
  if (leavingCase) setCasePage('briefing');
  if (readingNewspaper || (wasReadingNewspaper && location.hash === deskAccountPath.slice(1))
      || (leavingCase && casePageFromHash(location.hash))) {
    const url = new URL(location.href);
    url.hash = readingNewspaper ? deskAccountPath.slice(1) : '';
    if (!readingNewspaper && url.searchParams.get('error') === 'sign-in') url.searchParams.delete('error');
    history.replaceState(history.state, '', url);
  }
  if (readingNewspaper) {
    const account = panels.get(folder).querySelector('[data-account-screen]');
    accountReady ??= import('./account-screen.js').then(({ showAccount }) => showAccount(account, {
      lookup: accountLookup, onProfile: personalizeNewspaper
    })).catch(() => {
      account.querySelector('[data-account-status]').textContent = 'Could not open your account. Refresh to try again.';
      accountReady = undefined;
    });
  }
  if (canAnimate(folder)) {
    moveBook(1);
    const panel = panels.get(folder);
    if (phone.matches) {
      window.scrollTo(0, 0);
      panel.querySelector('h2').focus({ preventScroll: true });
    } else if (folder === 'archive') {
      panel.querySelector('[data-close-desk]').focus({ preventScroll: true });
    }
  } else {
    renderBook();
  }
}

function returnToDesk() {
  const folder = open;
  show('idle');
  props.get(folder).focus({ preventScroll: !phone.matches });
}

function close() {
  if (canAnimate(open)) moveBook(0);
  else if (open !== 'idle') returnToDesk();
}

function prepareTheory() {
  theoryReady ??= import('./theory-publish.js')
    .then(({ setupTheoryEditor }) => setupTheoryEditor(theoryEditor))
    .catch(() => {
      const fallback = document.createElement('a');
      fallback.href = briefing.querySelector('[data-turn-to="theory"]').href;
      fallback.textContent = 'Open the full theory editor';
      theoryEditor.querySelector('[data-theory-loading]').replaceChildren(fallback);
    });
}

function setCasePage(page, thread = null) {
  if (page === casePage && (page !== 'discussion' || thread === discussionThread)) return;
  casePage = page;
  discussionThread = thread;
  briefing.hidden = page !== 'briefing';
  for (const [name, section] of casePages) section.hidden = name !== page;
  caseNote.classList.toggle('desk__case-note--inner-page', page !== 'briefing');
  turningSheet.toggleAttribute('data-turned', page !== 'briefing');
  if (!turningPage) turningSheet.hidden = page === 'briefing';
  if (page === 'theory') prepareTheory();
  if (page === 'discussion') {
    casePages.get(page).querySelector('.desk__dossier-content').scrollTop = 0;
    discussionReady ??= import('./discussion-screen.js')
      .then(({ setupDiscussion }) => setupDiscussion(discussion, { onThreadChange: openDiscussionThread }));
    discussionReady.then(showThread => {
      if (casePage === 'discussion' && discussionThread === thread) showThread(thread);
    }).catch(() => {
      discussion.querySelector('[data-discussion-status]').textContent = 'Could not load discussion. Refresh to try again.';
      discussionReady = undefined;
    });
  }
}

function openDiscussionThread(thread) {
  history.pushState(history.state, '', deskDiscussionUrl(thread));
  setCasePage('discussion', thread);
  casePages.get('discussion').querySelector('h2').focus({ preventScroll: true });
}

async function turnCasePage(page, thread = null) {
  if (turningPage || casePage === page) return;
  const previousPage = casePage;
  turningPage = true;
  caseNote.inert = true;
  const animations = [];
  try {
    if (!phone.matches && !motion.matches) {
      const poses = [
        { transform: 'perspective(65rem) rotateY(0deg)' },
        { transform: 'perspective(65rem) rotateY(-90deg)' },
        { transform: 'perspective(65rem) rotateY(-180deg)' }
      ];
      if (page === 'briefing') poses.reverse();
      turningSheet.hidden = false;
      const lift = turningSheet.animate(poses.slice(0, 2), { duration: 260, easing: 'ease-in', fill: 'forwards' });
      animations.push(lift);
      await lift.finished;
      if (open !== 'case' || bookTarget === 0) return;
      const settle = turningSheet.animate(poses.slice(1), { duration: 300, easing: 'ease-out', fill: 'forwards' });
      animations.push(settle);
      setCasePage(page, thread);
      await settle.finished;
    } else {
      setCasePage(page, thread);
    }
    if (open === 'case' && bookTarget === 1) {
      const url = new URL(location.href);
      url.hash = page === 'theory' ? deskTheoryPath.slice(1)
        : page === 'discussion' ? deskDiscussionUrl(thread).slice(1) : '';
      history.replaceState(history.state, '', url);
    }
  } finally {
    turningSheet.hidden = casePage === 'briefing';
    animations.forEach(animation => animation.cancel());
    caseNote.inert = false;
    turningPage = false;
    if (open === 'case' && bookTarget === 1) {
      const focus = casePages.get(casePage)?.querySelector('h2')
        ?? briefing.querySelector('[data-turn-to="' + previousPage + '"]');
      focus?.focus({ preventScroll: !phone.matches });
    }
  }
}

caseNote?.addEventListener('click', event => {
  const link = event.target.closest('[data-turn-to]');
  if (link && !(event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)) {
    event.preventDefault();
    turnCasePage(link.dataset.turnTo);
  } else if (event.target.closest('[data-return-to-briefing]')) {
    turnCasePage('briefing');
  }
});

for (const [name, prop] of props) {
  prop.addEventListener('pointerenter', () => {
    hovered = name;
    scene?.setHighlight(hovered);
  });
  prop.addEventListener('pointerleave', () => {
    hovered = undefined;
    scene?.setHighlight(focused);
  });
  prop.addEventListener('focus', () => {
    focused = name;
    scene?.setHighlight(hovered ?? focused);
  });
  prop.addEventListener('blur', () => {
    focused = undefined;
    scene?.setHighlight(hovered);
  });

  if (!panels.has(name)) continue;
  const panel = panels.get(name);
  if (name === 'newspaper') prop.href = deskAccountPath;
  prop.setAttribute('role', 'button');
  prop.setAttribute('aria-controls', panel.id);
  prop.setAttribute('aria-expanded', 'false');
  prop.addEventListener('click', event => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    if (name === 'case' && turningPage) return;
    if (open !== name) show(name);
    else if (canAnimate(name) && bookTarget === 0) moveBook(1);
    else close();
    if (!phone.matches && name === 'case' && open === 'case' && bookTarget === 1 && event.detail === 0) {
      panel.querySelector('.case-tools__link').focus();
    }
  });
  prop.addEventListener('keydown', event => {
    if (event.key !== ' ') return;
    event.preventDefault();
    if (!event.repeat) prop.click();
  });
  panel.querySelector('[data-close-desk]')?.addEventListener('click', close);
  if (name === 'case') {
    panel.addEventListener('click', event => {
      if (!phone.matches && !turningPage && casePage === 'briefing' && !event.target.closest('a, button, .case-tools')) close();
    });
  }
}

document.addEventListener('keydown', event => {
  if (event.key !== 'Escape' || turningPage || desk.querySelector('dialog[open]')) return;
  if (open === 'case' && casePage !== 'briefing') turnCasePage('briefing');
  else close();
});
motion.addEventListener('change', () => {
  if (motion.matches && bookFrame) settleBook();
});

function casePageFromHash(hash) {
  if (hash === deskTheoryPath.slice(1)) return 'theory';
  if (hash === discussionHash || (hash.startsWith(discussionThreadPrefix)
      && isThreadId(hash.slice(discussionThreadPrefix.length)))) return 'discussion';
  return null;
}

function syncDeskLocation() {
  const page = casePageFromHash(location.hash);
  if (casePages.has(page)) {
    const thread = page === 'discussion' ? location.hash.slice(discussionThreadPrefix.length) || null : null;
    if (!turningPage && open === 'case' && bookTarget === 1 && casePage !== 'briefing' && casePage !== page) {
      turnCasePage(page, thread);
      return;
    }
    if (open !== 'case' || bookTarget === 0) show('case');
    if (!turningPage) setCasePage(page, thread);
    if (phone.matches || document.activeElement === document.body) {
      casePages.get(page).querySelector('h2').focus({ preventScroll: true });
    }
  } else if (location.hash === deskAccountPath.slice(1) && open !== 'newspaper') show('newspaper');
  else if (location.hash !== deskAccountPath.slice(1) && open === 'newspaper') close();
  else if (open === 'case' && !turningPage) setCasePage('briefing');
}

window.addEventListener('hashchange', syncDeskLocation);
syncDeskLocation();

function placeProp(name, corners) {
  if (name === 'archive') archiveCorners = corners;
  const elements = name === 'briefing' ? [caseNote, turningSheet] : [props.get(name)];
  const points = corners.map(([x, y]) => [(x + 1) * 50, (1 - y) * 50]);
  const left = Math.min(...points.map(([x]) => x));
  const top = Math.min(...points.map(([, y]) => y));
  const width = Math.max(...points.map(([x]) => x)) - left;
  const height = Math.max(...points.map(([, y]) => y)) - top;
  const polygon = [0, 1, 3, 2].map(index => {
    const [x, y] = points[index];
    return (x - left) / width * 100 + '% ' + (y - top) / height * 100 + '%';
  });
  for (const { style } of elements) {
    style.setProperty('--prop-left', left + '%');
    style.setProperty('--prop-top', top + '%');
    style.setProperty('--prop-width', width + '%');
    style.setProperty('--prop-height', height + '%');
    style.setProperty('--prop-shape', 'polygon(' + polygon.join(', ') + ')');
  }
}

async function loadPhoto(url, image = new Image()) {
  if (url) image.src = url;
  try {
    await image.decode();
    return image;
  } catch {
    return undefined;
  }
}

async function loadScene() {
  if (!canvas || phone.matches || scene || sceneLoading) return;
  sceneLoading = true;
  try {
    const { createDeskScene } = await import('./desk-scene.js');
    const folder = props.get('case').querySelector('img');
    const [cover, liner, dossier, archive] = await Promise.all([
      folder && loadPhoto(undefined, folder),
      canvas.dataset.liner && loadPhoto(canvas.dataset.liner),
      canvas.dataset.dossier && loadPhoto(canvas.dataset.dossier),
      loadPhoto(undefined, props.get('archive').querySelector('img')),
      document.fonts.load('32px "EB Garamond"')
    ]);
    if (phone.matches) return;
    if (cover) props.get('case').classList.add('desk__object--photo-ready');
    caseNote.classList.toggle('desk__case-note--printed', Boolean(dossier));
    scene = createDeskScene(canvas, newspaper, placeProp, { cover, liner, dossier }, archive);
    if (!scene) return;
    desk.dataset.renderer = 'webgl';
    scene.setHighlight(hovered ?? focused);
    layoutBook();
    renderBook();
  } catch (error) {
    console.warn('Using the still desk view.', error);
  } finally {
    sceneLoading = false;
  }
}

function removeScene() {
  scene?.dispose();
  scene = undefined;
  delete desk.dataset.renderer;
}

canvas?.addEventListener('webglcontextlost', event => {
  event.preventDefault();
  removeScene();
  if (!phone.matches) {
    layoutBook();
    renderBook();
  }
});
canvas?.addEventListener('webglcontextrestored', loadScene);

phone.addEventListener('change', () => {
  if (phone.matches) {
    removeScene();
    bookOrigin = undefined;
    if (bookFrame) settleBook();
  } else {
    layoutBook();
    renderBook();
    loadScene();
  }
});

new ResizeObserver(() => {
  if (phone.matches) return;
  // Refresh projected prop coordinates before measuring the open panel's animation.
  scene?.resize();
  if (!canAnimate(open)) return;
  layoutBook();
  renderBook();
}).observe(desk);
loadScene();
