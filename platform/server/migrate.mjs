import { readdir, readFile } from 'node:fs/promises';
import pg from 'pg';

const connectionString = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
if (!connectionString) throw new Error('Set DATABASE_URL_UNPOOLED or DATABASE_URL before migrating.');

const connection = new pg.Client({ connectionString });
await connection.connect();
try {
  const directory = new URL('./migrations/', import.meta.url);
  const migrations = (await readdir(directory)).filter(file => file.endsWith('.sql')).sort();
  for (const name of migrations) {
    await connection.query(await readFile(new URL(name, directory), 'utf8'));
  }
  console.log('Nerdigasm.club schema is ready.');
} finally {
  await connection.end();
}
