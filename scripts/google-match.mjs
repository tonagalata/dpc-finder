// Finds each practice's Google Maps place ID, once, so its page can show Google reviews.
// Only the place ID is stored: Google's terms allow keeping place IDs indefinitely, but not ratings, reviews,
// names or addresses, so those are fetched live by the practice page (see lib/google.ts).
//
//   npm run google:match                    every practice not looked up yet
//   npm run google:match -- --state NC      one state
//   npm run google:match -- --limit 20      try a few first
//   npm run google:match -- --id some-id    one listing
//   npm run google:match -- --dry-run       print what it finds; store nothing
//   npm run google:match -- --redo          look up again, including practices already matched
//   npm run google:match -- --monthly 500   change the monthly limit (default 1,000)
//
// At most 1,000 Google requests per calendar month (UTC), counted in the google_usage table across every run,
// so you can run it as often as you like: once this month's 1,000 are used, it stops until the 1st.
// .github/workflows/google-match.yml runs it on the 1st of each month until every practice has been looked up.
// It goes in order of value: verified (partner) listings, then open practices, then the most viewed.
//
// Needs in .env: TURSO_DATABASE_URL (+ TURSO_AUTH_TOKEN) and GOOGLE_MAPS_API_KEY with the Places API (New) enabled.
// One Text Search request per practice, asking for id, name and location (the Text Search Pro SKU; see
// Google's pricing page for the current price and monthly free allowance).
// A match needs the name to agree and the place to be close to the listing's address; anything doubtful is
// left unmatched (stored as '') rather than linked to the wrong business. Writes data/google-match-report.csv.

import { writeFile } from 'node:fs/promises';
import { db, month, sleep } from './lib.mjs';

const args = process.argv.slice(2);
const flag = f => args.includes(f);
const opt = f => { const i = args.indexOf(f); return i > -1 ? args[i + 1] : null; };
const KEY = process.env.GOOGLE_MAPS_API_KEY;
if (!KEY) { console.error('Set GOOGLE_MAPS_API_KEY in .env (Google Cloud console → APIs & Services → Credentials, with "Places API (New)" enabled).'); process.exit(1); }
const DRY = flag('--dry-run');
const MONTHLY = Number(opt('--monthly') || process.env.GOOGLE_MATCH_MONTHLY) || 1000;
const MONTH = month();
const usedThisMonth = async () => Number((await db().execute({ sql: `SELECT requests FROM google_usage WHERE month = ? AND kind = 'match'`, args: [MONTH] })).rows[0]?.requests ?? 0);
const countRequest = () => db().execute({ sql: `INSERT INTO google_usage (month, kind, requests) VALUES (?, 'match', 1)
  ON CONFLICT(month, kind) DO UPDATE SET requests = requests + 1`, args: [MONTH] });
let used = await usedThisMonth();
const budget = Math.max(0, MONTHLY - used);
if (!budget) { console.log(`This month's limit of ${MONTHLY.toLocaleString('en-US')} Google requests is used up (${MONTH}). It continues on the 1st.`); process.exit(0); }

// Words that say what kind of place it is rather than which one.
const GENERIC = new Set('the of and at a an dpc direct primary care medical medicine health healthcare clinic center centre practice family doctor doctors dr physician physicians md do np fnp pllc llc pc pa inc group associates wellness internal pediatrics pediatric membership'.split(' '));
// A result with one of these in its name is a different kind of business, however close it is.
const OTHER = /\b(dental|dentist|dentistry|orthodont\w*|veterinar\w*|vet|animal|pet|pharmacy|chiropract\w*|spa|salon|massage|optometr\w*|eye|vision|physical therapy|urgent care|hospital|lab|labs|imaging|radiology|insurance|realty|church|school)\b/i;
const words = s => String(s || '').toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter(Boolean);
/** Shared distinctive words over the longer name's count (0–1): "Oak DPC" vs "Oak Direct Primary Care" is 1, vs "Oak Ridge Pediatrics" 0.5. */
function nameScore(a, b) {
  const A = [...new Set(words(a).filter(w => !GENERIC.has(w)))], B = new Set(words(b).filter(w => !GENERIC.has(w)));
  if (!A.length || !B.size) return null;
  return A.filter(w => B.has(w)).length / Math.max(A.length, B.size);
}
const metres = (a, b) => {
  const R = 6371000, r = Math.PI / 180;
  const dLat = (b.latitude - a.lat) * r, dLng = (b.longitude - a.lng) * r;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.latitude * r) * Math.sin(dLng / 2) ** 2;
  return Math.round(2 * R * Math.asin(Math.sqrt(h)));
};

async function search(p) {
  const body = { textQuery: [p.name, p.addr || [p.city, p.state, p.zip].filter(Boolean).join(', ')].join(', '), pageSize: 5, languageCode: 'en', regionCode: 'US' };
  if (p.lat != null) body.locationBias = { circle: { center: { latitude: p.lat, longitude: p.lng }, radius: 2000 } };
  for (let attempt = 0; attempt < 4; attempt++) {
    if (used >= MONTHLY) throw new Error('monthly limit reached');
    used++;
    await countRequest();
    const r = await fetch('https://places.googleapis.com/v1/places:searchText', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': KEY, 'X-Goog-FieldMask': 'places.id,places.displayName,places.location,places.formattedAddress' },
      body: JSON.stringify(body)
    });
    if (r.status === 429 || r.status >= 500) { await sleep(2000 * (attempt + 1)); continue; }
    const j = await r.json();
    if (!r.ok) throw new Error(`Places API ${r.status}: ${j.error?.message || ''}`);
    return j.places || [];
  }
  throw new Error('Places API kept failing; try again later.');
}

/** The one result that is clearly this practice, or null. */
function pick(p, places) {
  let best = null;
  for (const g of places) {
    const gname = g.displayName?.text || '';
    if (OTHER.test(gname) && !OTHER.test(p.name)) continue;
    const score = Math.max(nameScore(p.name, gname) ?? 0, p.doc ? nameScore(p.doc, gname) ?? 0 : 0);
    const dist = p.lat != null && g.location ? metres(p, g.location) : null;
    const zipOk = !!p.zip && String(g.formattedAddress || '').includes(String(p.zip).slice(0, 5));
    const ok = dist != null
      ? (dist <= 150 && score >= 0.5) || (dist <= 1000 && score >= 0.75)
      : zipOk && score >= 0.75;
    if (ok && (!best || score > best.score || (score === best.score && (dist ?? 1e9) < (best.dist ?? 1e9)))) best = { id: g.id, score, dist };
  }
  return best;
}

const where = ["status != 'closed'"], params = [];
if (!flag('--redo')) where.push('gplace_at IS NULL');
if (opt('--state')) { where.push('UPPER(state) = ?'); params.push(opt('--state').toUpperCase()); }
if (opt('--id')) { where.push('id = ?'); params.push(opt('--id')); }
const limit = Math.min(Number(opt('--limit')) || Infinity, budget);
const left = Number((await db().execute({ sql: `SELECT COUNT(*) AS n FROM practices WHERE ${where.join(' AND ')}`, args: params })).rows[0].n);
const rows = (await db().execute({
  sql: `SELECT id, name, doc, addr, city, state, zip, lat, lng, mode FROM practices p WHERE ${where.join(' AND ')}
        ORDER BY verified IS NULL, status = 'open' DESC, (SELECT COUNT(*) FROM events e WHERE e.practice_id = p.id) DESC, id LIMIT ${limit}`,
  args: params
})).rows.map(r => ({ ...r, lat: r.lat == null ? null : Number(r.lat), lng: r.lng == null ? null : Number(r.lng) }));

console.log(`${left.toLocaleString('en-US')} practices still to look up; ${rows.length.toLocaleString('en-US')} this run (${used.toLocaleString('en-US')} of this month's ${MONTHLY.toLocaleString('en-US')} Google requests used so far)${DRY ? '. Dry run: nothing is stored, but requests still count' : ''}.`);
const report = [['id', 'practice', 'place_id', 'distance_m', 'name_score', 'result', 'google_maps_link']];
let matched = 0, none = 0, failed = 0, i = 0, finished = 0;
const WORKERS = 4;
await Promise.all(Array.from({ length: WORKERS }, async () => {
  while (i < rows.length) {
    const p = rows[i++];
    try {
      const m = pick(p, await search(p));
      if (m) matched++; else none++;
      report.push([p.id, p.name, m?.id ?? '', m?.dist ?? '', m ? m.score.toFixed(2) : '', m ? 'matched' : 'no match',
        m ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(p.name)}&query_place_id=${m.id}` : '']);
      if (!DRY) await db().execute({ sql: `UPDATE practices SET gplace = ?, gplace_at = datetime('now') WHERE id = ?`, args: [m?.id ?? '', p.id] });
    } catch (e) {
      if (e.message === 'monthly limit reached') { i = rows.length; break; }
      failed++;
      report.push([p.id, p.name, '', '', '', `error: ${e.message}`, '']);
      if (/API key|PERMISSION_DENIED|403|400/.test(e.message)) { console.error(e.message); process.exit(1); }
    }
    const done = ++finished;
    if (done % 50 === 0 || done === rows.length) console.log(`  ${done}/${rows.length}: ${matched} matched, ${none} no match, ${failed} errors`);
    await sleep(100);
  }
}));

const csv = report.map(r => r.map(v => /[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : v).join(',')).join('\n');
await writeFile('data/google-match-report.csv', csv + '\n');
console.log(`Done: ${matched} matched, ${none} without a confident match, ${failed} errors. Details in data/google-match-report.csv.`);
const remaining = DRY ? left : left - matched - none;
console.log(remaining > 0 ? `${remaining.toLocaleString('en-US')} practices left; ${Math.max(0, MONTHLY - used).toLocaleString('en-US')} Google requests left this month.` : 'Every practice has been looked up.');
if (none) console.log('Practices without a match keep no Google link. Set one by hand in /admin → Practices if you know it.');
