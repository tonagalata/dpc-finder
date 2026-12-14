// Checks whether each practice is still open with the Google Places API (New) and updates
// status, statusChecked and statusNote in the database. Only the open/closed result is kept;
// no Google content is stored.
//
//   npm run check-status                 (needs GOOGLE_MAPS_API_KEY plus the Turso settings in .env)
//   npm run check-status -- --state NC   (one state)
//   npm run check-status -- --stale 6    (only listings not checked in the last 6 months)

import { loadPractices, savePractices, month, sleep, norm } from './lib.mjs';

const KEY = process.env.GOOGLE_MAPS_API_KEY;
if (!KEY) { console.error('Set GOOGLE_MAPS_API_KEY first.'); process.exit(1); }
const args = process.argv.slice(2);
const opt = f => { const i = args.indexOf(f); return i > -1 ? args[i + 1] : null; };
const onlyState = opt('--state')?.toUpperCase();
const staleMonths = opt('--stale') ? +opt('--stale') : null;
const cutoff = staleMonths ? new Date(Date.now() - staleMonths * 30.4 * 864e5).toISOString().slice(0, 7) : null;

async function lookup(p) {
  const res = await fetch('https://places.googleapis.com/v1/places:searchText', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': KEY, 'X-Goog-FieldMask': 'places.displayName,places.businessStatus' },
    body: JSON.stringify({ textQuery: `${p.name}, ${p.addr}`, maxResultCount: 3 })
  });
  if (!res.ok) throw new Error(`${res.status} ${await res.text()}`);
  const { places = [] } = await res.json();
  const want = norm(p.name);
  return places.find(x => { const got = norm(x.displayName?.text); return got && (got.includes(want) || want.includes(got)); }) || null;
}

const all = await loadPractices();
const todo = all.filter(p => p.mode !== 'virtual' && (!onlyState || p.state === onlyState) && (!cutoff || !p.statusChecked || p.statusChecked < cutoff));
console.log(`Checking ${todo.length} of ${all.length} practices…`);
const changed = [];
let n = 0;
for (const p of todo) {
  let status = 'unverified', note = 'No matching Google Maps listing found. Call before you go.';
  try {
    const hit = await lookup(p);
    if (hit?.businessStatus === 'OPERATIONAL') { status = 'open'; note = null; }
    else if (hit?.businessStatus === 'CLOSED_PERMANENTLY') { status = 'closed'; note = 'Marked permanently closed on Google Maps.'; }
    else if (hit?.businessStatus === 'CLOSED_TEMPORARILY') { status = 'unverified'; note = 'Marked temporarily closed on Google Maps.'; }
  } catch (e) { console.error(`error   ${p.name}: ${e.message}`); continue; }
  // A basic listing that Google confirms as open keeps its "details not checked" label; only status changes.
  if (p.status !== status) console.log(`${status.padEnd(10)} ${p.name} (${p.state})  was ${p.status}`);
  Object.assign(p, { status, statusChecked: month(), statusSrc: 'Google Maps listing', statusNote: note });
  changed.push(p);
  if (changed.length >= 100) { await savePractices(changed.splice(0)); }
  if (++n % 100 === 0) console.log(`  ${n}/${todo.length}`);
  await sleep(150);
}
await savePractices(changed);
console.log('Done.');
