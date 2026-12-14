// Creates the tables, then imports data/practices.json if the database has no practices yet.
//   npm run db:setup              create tables (+ first import)
//   npm run db:setup -- --import  re-import data/practices.json (updates matching ids, adds new ones)
import { readFile } from 'node:fs/promises';
import { db, setupSchema, savePractices } from './lib.mjs';

await setupSchema();
console.log('Tables ready.');
const count = Number((await db().execute('SELECT COUNT(*) AS c FROM practices')).rows[0].c);
if (count === 0 || process.argv.includes('--import')) {
  const list = JSON.parse(await readFile(new URL('../data/practices.json', import.meta.url), 'utf8'));
  await savePractices(list);
  console.log(`Imported ${list.length} practices from data/practices.json.`);
} else {
  console.log(`Database already has ${count} practices; skipped the import (use --import to re-import).`);
}
