// Checks whether each practice is still open, using the Google Places API (New),
// and updates `status`, `statusChecked` and `statusNote` in data/practices.json.
//
// Usage:  GOOGLE_MAPS_API_KEY=your-key node scripts/check-status.mjs
// Needs Node 18+ (built-in fetch). Enable "Places API (New)" for the key.

import { readFile, writeFile } from 'node:fs/promises';

const KEY = process.env.GOOGLE_MAPS_API_KEY;
if (!KEY) { console.error('Set GOOGLE_MAPS_API_KEY first.'); process.exit(1); }

const FILE = new URL('../data/practices.json', import.meta.url);
const practices = JSON.parse(await readFile(FILE, 'utf8'));
const month = new Date().toISOString().slice(0, 7);
const norm = s => s.toLowerCase().replace(/[^a-z0-9]/g, '');

async function lookup(p) {
  const res = await fetch('https://places.googleapis.com/v1/places:searchText', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Goog-Api-Key': KEY,
      'X-Goog-FieldMask': 'places.displayName,places.businessStatus,places.formattedAddress'
    },
    body: JSON.stringify({ textQuery: `${p.name}, ${p.addr}`, maxResultCount: 3 })
  });
  if (!res.ok) throw new Error(`${res.status} ${await res.text()}`);
  const { places = [] } = await res.json();
  const want = norm(p.name);
  return places.find(x => norm(x.displayName?.text || '').includes(want) || want.includes(norm(x.displayName?.text || ''))) || null;
}

let changed = 0;
for (const p of practices) {
  if (p.lat == null) { console.log(`skip    ${p.name} (virtual)`); continue; }
  let status = 'unverified', note = 'No matching Google Maps listing found. Call before you go.';
  try {
    const hit = await lookup(p);
    if (hit?.businessStatus === 'OPERATIONAL') { status = 'open'; note = undefined; }
    else if (hit?.businessStatus === 'CLOSED_PERMANENTLY') { status = 'closed'; note = 'Marked permanently closed on Google Maps.'; }
    else if (hit?.businessStatus === 'CLOSED_TEMPORARILY') { status = 'unverified'; note = 'Marked temporarily closed on Google Maps.'; }
  } catch (e) {
    console.error(`error   ${p.name}: ${e.message}`);
    continue;
  }
  if (p.status !== status) changed++;
  console.log(`${status.padEnd(10)} ${p.name}${p.status !== status ? `  (was ${p.status})` : ''}`);
  p.status = status;
  p.statusChecked = month;
  p.statusSrc = 'Google Maps listing';
  if (note) p.statusNote = note; else delete p.statusNote;
  await new Promise(r => setTimeout(r, 200));
}

await writeFile(FILE, JSON.stringify(practices, null, 1) + '\n');
console.log(`\nDone. ${changed} status change(s).`);
