import { activeCase } from '../platform/catalogue.mjs';
import { isThreadId } from '../platform/routes.mjs';
import { authEnabled, currentReader, json, sameOrigin } from '../platform/server/auth.mjs';
import { discussionAccess, publishOpening, readDiscussion, validDiscussionText, validExhibits, validOpening } from '../platform/server/discussion.mjs';
import { actOnDiscussion } from '../platform/server/discussion-actions.mjs';
import { readModeration } from '../platform/server/moderation.mjs';
import { rateLimit, rejectDeclaredBot, requestNetwork } from '../platform/server/traffic.mjs';

function fail(error, status) {
  return json({ error }, status);
}

function unavailable(error) {
  if (error) console.error('Discussion request failed', error.code ?? error.name);
  return fail('Discussion is unavailable. Try again shortly.', 503);
}

export async function GET(request) {
  const blocked = rejectDeclaredBot(request);
  if (blocked) return blocked;
  const query = new URL(request.url).searchParams;
  const entry = activeCase(query.get('case'));
  if (!entry) return fail('Case not found.', 404);
  if (!authEnabled) return unavailable();

  try {
    const networkLimit = await rateLimit('discussion-read-network', requestNetwork(request));
    if (networkLimit) return networkLimit;
    const reader = await currentReader(request);
    if (!reader) return fail('Sign in and publish your theory to unlock discussion.', 401);
    const readerLimit = await rateLimit('discussion-read-account', reader.id);
    if (readerLimit) return readerLimit;
    if (query.get('mode') === 'moderation') {
      const access = await discussionAccess(reader.id, entry.id);
      if (!access?.moderator) return fail('Moderator access required.', 403);
      return json({ accountId: reader.id, ...await readModeration(entry.id) });
    }
    const thread = query.get('thread');
    const after = query.get('after');
    const sort = query.get('sort');
    const accessOnly = query.get('mode') === 'access';
    const invalid = (thread !== null && !isThreadId(thread)) || (after !== null && !isThreadId(after))
      || (sort !== null && sort !== 'top' && sort !== 'new');
    const result = await readDiscussion(reader.id, entry.id, { thread, after, sort, accessOnly: accessOnly || invalid });
    if (!result) return fail('Publish your theory to unlock this case’s discussion.', 403);
    if (invalid || result.post === null) return fail('Theory thread not found.', 404);
    return json(result);
  } catch (error) {
    return unavailable(error);
  }
}

function validAction(entry, { action, threadId, replyId, requestId, body, exhibits, value, reason, command, reportId }) {
  if (!isThreadId(threadId) || (replyId != null && !isThreadId(replyId))) return false;
  switch (action) {
    case 'reply':
      return replyId == null && isThreadId(requestId) && validDiscussionText(body, 4000)
        && Array.isArray(exhibits) && exhibits.length <= 2 && validExhibits(entry, exhibits);
    case 'vote':
      return [-1, 0, 1].includes(value);
    case 'report':
      return validDiscussionText(reason, 1200);
    case 'moderate':
      if (command === 'resolve') return isThreadId(reportId);
      if (reportId != null) return false;
      if (command === 'lock' || command === 'unlock') return replyId == null;
      return command === 'hide' || command === 'restore';
    default:
      return false;
  }
}

export async function POST(request) {
  const blocked = rejectDeclaredBot(request);
  if (blocked) return blocked;
  if (!authEnabled) return unavailable();
  if (!sameOrigin(request)) return fail('Use the Nerdigasm.club discussion page.', 403);
  if (request.headers.get('Content-Type')?.split(';')[0] !== 'application/json') {
    return fail('Send the discussion request as JSON.', 415);
  }

  try {
    const networkLimit = await rateLimit('discussion-write-network', requestNetwork(request));
    if (networkLimit) return networkLimit;
    const reader = await currentReader(request);
    if (!reader) return fail('Sign in to take part in discussion.', 401);
    const readerLimit = await rateLimit('discussion-write-account', reader.id);
    if (readerLimit) return readerLimit;
    let data;
    try {
      const body = await request.text();
      if (body.length > 54000) return fail('This discussion request is too large.', 413);
      data = JSON.parse(body);
      if (!data || Array.isArray(data) || typeof data !== 'object') throw new Error('Invalid theory');
    } catch {
      return fail('The discussion request could not be read.', 400);
    }
    if (data.accountId !== reader.id) return fail('The signed-in account changed. Refresh to continue.', 403);
    const entry = activeCase(data.caseId);
    if (!entry) return fail('Case not found.', 404);
    if (data.action !== undefined) {
      if (!validAction(entry, data)) return fail('Check the discussion action and the text or exhibits you entered.', 422);
      const { status, ...result } = await actOnDiscussion(reader.id, entry.id, { ...data, replyId: data.replyId ?? null });
      return json(result, status);
    }
    if (!validOpening(entry, data)) {
      return fail('Write a theory, select two different exhibits from this case, and explain which clue challenges it.', 422);
    }
    const result = await publishOpening(reader.id, entry.id, data);
    return json(result, result.published ? 201 : 200);
  } catch (error) {
    return unavailable(error);
  }
}
