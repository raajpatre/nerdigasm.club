export async function discussionRequest(query, data) {
  const controller = new AbortController();
  const deadline = setTimeout(() => controller.abort(), 10000);
  const options = data ? {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data)
  } : {};
  try {
    const response = await fetch('/api/discussion?' + new URLSearchParams(query), {
      ...options, cache: 'no-store', signal: controller.signal
    });
    return { status: response.status, body: await response.json() };
  } finally {
    clearTimeout(deadline);
  }
}

export function element(tag, text) {
  const node = document.createElement(tag);
  node.textContent = text;
  return node;
}

export function actionButton(label, handler, className = 'text-button') {
  const button = element('button', label);
  button.type = 'button';
  button.className = className;
  button.addEventListener('click', handler);
  return button;
}

export function citationLinks(ids, reader) {
  const list = document.createElement('ul');
  list.className = 'discussion-citations';
  for (const id of ids) {
    const item = document.createElement('li');
    const citation = element(reader ? 'a' : 'span', 'Exhibit ' + id);
    if (reader) citation.href = reader + '#exhibit-' + encodeURIComponent(id);
    item.append(citation);
    list.append(item);
  }
  return list;
}

export function postContent(post, reader) {
  const content = document.createElement('div');
  content.className = 'theory-content';
  content.append(
    element('h3', 'Theory'),
    element('p', post.theory),
    element('h3', 'Cited exhibits'),
    citationLinks([post.exhibit1, post.exhibit2], reader),
    element('h3', 'Clue that challenges the theory'),
    element('p', post.challenge)
  );
  return content;
}
