import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname } from 'node:path';
import { POST as blackLedgerRegistry } from '../api/black-ledger/investigation.mjs';
import { GET as getCaseArt, POST as openCasebook } from '../api/black-ledger/casebook.mjs';
import { GET as getAccount, POST as changeAccount } from '../api/account.mjs';
import { GET as getDiscussion, POST as publishTheory } from '../api/discussion.mjs';
import { GET as googleCallback } from '../api/auth/callback/google.mjs';
import { makeSite } from './site.mjs';

const { pages, assets, port } = makeSite();
const api = {
  '/api/black-ledger/casebook': new Map([['GET', getCaseArt], ['POST', openCasebook]]),
  '/api/black-ledger/investigation': new Map([['POST', blackLedgerRegistry]]),
  '/api/account': new Map([['GET', getAccount], ['POST', changeAccount]]),
  '/api/discussion': new Map([['GET', getDiscussion], ['POST', publishTheory]]),
  '/api/auth/callback/google': new Map([['GET', googleCallback]])
};
const caseArt = new Map([
  ['/media/black-ledger/reader/assets/portraits.webp', 'portraits'],
  ['/media/black-ledger/reader/assets/plates.webp', 'plates']
]);
const types = {
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.woff': 'font/woff',
  '.webp': 'image/webp',
  '.jpg': 'image/jpeg',
  '.png': 'image/png',
  '.txt': 'text/plain; charset=utf-8'
};

createServer(async (req, res) => {
  const url = URL.parse(req.url, 'http://' + (req.headers.host ?? '127.0.0.1:' + port));
  if (!url) {
    res.writeHead(400).end();
    return;
  }

  let pathname = url.pathname.replace(/\/$/, '') || '/';
  if (caseArt.has(pathname)) {
    url.searchParams.set('art', caseArt.get(pathname));
    pathname = '/api/black-ledger/casebook';
  }
  if (Object.hasOwn(api, pathname)) {
    const handlers = api[pathname];
    if (!handlers.has(req.method)) {
      res.writeHead(405, { Allow: [...handlers.keys()].join(', ') }).end();
      return;
    }
    try {
      const requestHeaders = new Headers(req.headers);
      requestHeaders.set('x-rj-client-ip', req.socket.remoteAddress ?? '');
      const response = await handlers.get(req.method)(new Request(url, {
        method: req.method, headers: requestHeaders,
        ...(req.method === 'POST' && { body: req, duplex: 'half' })
      }));
      const headers = Object.fromEntries(response.headers);
      if (response.headers.has('Set-Cookie')) headers['set-cookie'] = response.headers.getSetCookie();
      res.writeHead(response.status, headers);
      res.end(Buffer.from(await response.arrayBuffer()));
    } catch (error) {
      console.error(error);
      res.writeHead(500).end();
    }
    return;
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { Allow: 'GET, HEAD' }).end();
    return;
  }

  const path = pathname.replace(/^(\/cases\/[a-z0-9-]+\/discussion)\/[a-zA-Z0-9_-]+$/, '$1');
  const asset = assets.get(path);
  const page = path === '/404' ? null : pages.get(path);

  try {
    const content = asset ? await readFile(asset) : page ?? pages.get('/404');
    const contentType = asset ? types[extname(path)] : 'text/html; charset=utf-8';
    res.writeHead(page || asset ? 200 : 404, { 'Content-Type': contentType, 'Cache-Control': 'no-store' });
    res.end(req.method === 'HEAD' ? undefined : content);
  } catch (error) {
    console.error(error);
    res.writeHead(500).end();
  }
}).listen(port, '127.0.0.1', () => {
  console.log('Nerdigasm.club on http://127.0.0.1:' + port);
});
