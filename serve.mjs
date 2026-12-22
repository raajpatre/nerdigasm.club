// Minimal loopback server for the same report handler and public files as Vercel.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname } from 'node:path';
import { POST } from './dist/api/investigation.mjs';

const types = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.txt': 'text/plain; charset=utf-8',
  '.woff': 'font/woff', '.webp': 'image/webp', '.png': 'image/png'
};

const server = createServer(async (req, res) => {
  const url = new URL(req.url, 'http://127.0.0.1');
  const file = url.pathname === '/' ? '/index.html' : url.pathname;
  try {
    if (file === '/api/investigation' && req.method === 'POST') {
      const result = await POST(new Request(url, {
        method: 'POST', headers: req.headers, body: req, duplex: 'half'
      }));
      res.writeHead(result.status, Object.fromEntries(result.headers));
      res.end(await result.text());
    } else if (/^\/(?:assets\/)?[a-zA-Z0-9_-]+\.[a-z]+$/.test(file) && types[extname(file)]) {
      const data = await readFile(new URL('./dist' + file, import.meta.url));
      res.writeHead(200, { 'Content-Type': types[extname(file)], 'Cache-Control': 'no-store' });
      res.end(data);
    } else {
      res.writeHead(404).end();
    }
  } catch (err) {
    res.writeHead(err.code === 'ENOENT' ? 404 : 500).end();
  }
});
server.listen(Number(process.env.PORT || 4173), '127.0.0.1', () => {
  console.log('Black Ledger on http://127.0.0.1:' + server.address().port);
});
