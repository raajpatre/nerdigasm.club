import { copyFile, mkdir, rm, writeFile } from 'node:fs/promises';
import { makeSite } from './site.mjs';

const { pages, assets } = makeSite();
const out = new URL('./out/', import.meta.url);
await rm(out, { recursive: true, force: true });

for (const [path, page] of pages) {
  const output = new URL(path === '/' ? 'index.html' : path.slice(1) + '.html', out);
  await mkdir(new URL('.', output), { recursive: true });
  await writeFile(output, page);
}

for (const [path, source] of assets) {
  const output = new URL(path.slice(1), out);
  await mkdir(new URL('.', output), { recursive: true });
  await copyFile(source, output);
}

console.log('Nerdigasm.club built ' + pages.size + ' pages in platform/out');
