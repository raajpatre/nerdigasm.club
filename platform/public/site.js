'use strict';

const share = document.querySelector('[data-share]');
if (share) {
  const link = share.querySelector('input');
  const copy = share.querySelector('[data-copy]');
  const nativeShare = share.querySelector('[data-native-share]');
  const status = share.querySelector('[role="status"]');

  copy.hidden = false;
  copy.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(link.value);
      status.textContent = 'Link copied.';
    } catch {
      link.focus();
      link.select();
      status.textContent = 'Copy the selected link.';
    }
  });

  nativeShare.hidden = typeof navigator.share !== 'function';
  nativeShare.addEventListener('click', async () => {
    try {
      await navigator.share({ title: document.title, url: link.value });
    } catch (error) {
      if (error.name !== 'AbortError') status.textContent = 'Use Copy link to share this case.';
    }
  });
}

