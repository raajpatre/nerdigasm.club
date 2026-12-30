export const deskAccountPath = '/#desk-account';
export const deskTheoryPath = '/#desk-theory';
export const deskDiscussionPath = '/#desk-discussion';

export function isThreadId(id) {
  return typeof id === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(id);
}

export function deskDiscussionUrl(thread) {
  return isThreadId(thread) ? deskDiscussionPath + '-' + thread : deskDiscussionPath;
}

export function safeReturnPath(value, origin) {
  if (typeof value !== 'string' || !value.startsWith('/')) return '/';
  const url = URL.parse(value, origin);
  if (url?.origin !== origin) return '/';
  const route = /^\/cases\/[a-z0-9-]+(?:\/(read|theory|discussion|moderation)(?:\/([a-z0-9_-]+))?)?$/.exec(url.pathname);
  if (!route && url.pathname !== '/' && url.pathname !== '/archive') return '/';
  if (route?.[2] && (route[1] !== 'discussion' || !isThreadId(route[2]))) return '/';
  const thread = url.searchParams.get('thread');
  const query = route?.[1] === 'theory' && isThreadId(thread) ? '?thread=' + thread : '';
  return url.pathname + query + (/^#[a-zA-Z0-9-]+$/.test(url.hash) ? url.hash : '');
}
