import { randomBytes } from 'node:crypto';
// Shared helpers for the data scripts (Node 18+, no dependencies).
import { readFile } from 'node:fs/promises';
import { createClient } from '@libsql/client';

// Scripts read TURSO_DATABASE_URL / TURSO_AUTH_TOKEN from the environment (npm scripts load .env).
export function db() {
  if (!process.env.TURSO_DATABASE_URL) { console.error('Set TURSO_DATABASE_URL (and TURSO_AUTH_TOKEN) first. See .env.example.'); process.exit(1); }
  return (db.c ??= createClient({ url: process.env.TURSO_DATABASE_URL, authToken: process.env.TURSO_AUTH_TOKEN }));
}
export const UA = 'DPCFinder/2.0 (+https://dpcfinder.org)';
export const month = () => new Date().toISOString().slice(0, 7);
export const sleep = ms => new Promise(r => setTimeout(r, ms));

// Column <-> object field mapping (objects use the same shape as data/practices.json)
const MAP = { id: 'id', name: 'name', city: 'city', state: 'state', zip: 'zip', addr: 'addr', lat: 'lat', lng: 'lng', phone: 'phone', web: 'web',
  tiers: 'tiers', start: 'start', start_text: 'startText', other: 'other', family: 'family', acc: 'acc', mode: 'mode', hours: 'hours', doc: 'doc',
  since: 'since', ages: 'ages', talk: 'talk', disc: 'disc', note: 'note', src: 'src', checked: 'checked', listing: 'listing', status: 'status',
  status_checked: 'statusChecked', status_src: 'statusSrc', status_note: 'statusNote', npi: 'npi', osm: 'osm', taxonomy: 'taxonomy', confidence: 'confidence' };
const COLS = Object.keys(MAP);
export function fromRow(r) {
  const o = {};
  for (const c of COLS) { const v = r[c]; if (v != null) o[MAP[c]] = v; }
  o.tiers = r.tiers ? JSON.parse(r.tiers) : null;
  o.acc = r.acc == null ? null : Number(r.acc) === 1;
  for (const k of ['lat', 'lng', 'start', 'since']) if (o[k] != null) o[k] = Number(o[k]);
  return o;
}
function toArgs(p) {
  return COLS.map(c => {
    const v = p[MAP[c]];
    if (c === 'tiers') return v ? JSON.stringify(v) : null;
    if (c === 'acc') return v == null ? null : v ? 1 : 0;
    return v === undefined ? null : v;
  });
}
const UPSERT = `INSERT INTO practices (${COLS.join(',')}) VALUES (${COLS.map(() => '?').join(',')})
  ON CONFLICT(id) DO UPDATE SET ${COLS.filter(c => c !== 'id').map(c => `${c}=excluded.${c}`).join(',')}, updated_at=datetime('now')`;

export async function loadPractices() {
  const r = await db().execute('SELECT * FROM practices');
  return r.rows.map(fromRow);
}
/** Upserts the given practices (all of them, or just the changed ones). */
export async function savePractices(list) {
  for (let i = 0; i < list.length; i += 100) {
    await db().batch(list.slice(i, i + 100).map(p => ({ sql: UPSERT, args: toArgs(p) })), 'write');
  }
}
export async function setupSchema() {
  const sql = await readFile(new URL('../db/schema.sql', import.meta.url), 'utf8');
  // Invoices gained numbers, line items and bill-to details. Move the old table aside and copy it over.
  const cols = (await db().execute('PRAGMA table_info(invoices)')).rows.map(r => String(r.name));
  const migrate = cols.length > 0 && !cols.includes('number');
  if (migrate) await db().execute('ALTER TABLE invoices RENAME TO invoices_old');
  // Sponsored listings (pay per click) became lead reports for every listing: events and leads no longer need a
  // sponsor account. Move the old tables aside (their indexes too, so the new ones get created), then copy them over.
  const colsOf = async t => (await db().execute(`PRAGMA table_info(${t})`)).rows.map(r => String(r.name));
  const oldEvents = (await colsOf('events')).includes('cost_cents');
  const oldLeads = (await colsOf('leads')).length > 0 && !(await colsOf('leads')).includes('kind');
  if (oldEvents) await db().batch(['DROP INDEX IF EXISTS events_account_time', 'DROP INDEX IF EXISTS events_dedupe', 'ALTER TABLE events RENAME TO events_old'], 'write');
  if (oldLeads) await db().batch(['DROP INDEX IF EXISTS leads_account', 'ALTER TABLE leads RENAME TO leads_old'], 'write');
  await db().executeMultiple(sql);
  if (oldEvents) {
    // A click on a sponsored listing opened it, which is a view. Impressions aren't kept.
    await db().batch([`INSERT INTO events (practice_id, type, visitor, created_at)
        SELECT practice_id, CASE type WHEN 'click' THEN 'view' ELSE type END, visitor, created_at FROM events_old
        WHERE type IN ('click', 'call', 'website', 'directions')`, 'DROP TABLE events_old'], 'write');
    console.log('Moved listing activity to the new format.');
  }
  if (oldLeads) {
    await db().batch([`INSERT INTO leads (id, practice_id, account_id, kind, name, email, phone, message, status, visitor, created_at)
        SELECT id, practice_id, account_id, 'info', name, email, phone, message, status, visitor, created_at FROM leads_old`, 'DROP TABLE leads_old'], 'write');
    console.log('Moved patient requests to the new format.');
  }
  // Columns added since a table was first created.
  const add = { practices: ['verified TEXT', 'photos TEXT', 'video TEXT', 'services TEXT', 'prices TEXT', 'booking TEXT', 'gplace TEXT', 'gplace_at TEXT'],
    accounts: ['plan_cents INTEGER NOT NULL DEFAULT 0', 'lead_cents INTEGER NOT NULL DEFAULT 0', 'employer_lead_cents INTEGER NOT NULL DEFAULT 0', 'notify INTEGER NOT NULL DEFAULT 1', "billing TEXT NOT NULL DEFAULT 'flat'"] };
  for (const [t, list] of Object.entries(add)) {
    const have = await colsOf(t);
    for (const c of list) if (!have.includes(c.split(' ')[0])) await db().execute(`ALTER TABLE ${t} ADD COLUMN ${c}`);
  }
  // Sponsors could pause themselves; partners can't (they say they're full instead, and get a waitlist).
  await db().execute(`UPDATE accounts SET status = 'active' WHERE status = 'paused'`);
  // A listing linked to an account was confirmed by the practice when it was set up.
  await db().execute(`UPDATE practices SET verified = date('now') WHERE verified IS NULL AND id IN (SELECT practice_id FROM account_practices)`);
  if (migrate) {
    const old = (await db().execute(`SELECT i.*, a.name AS a_name, a.contact_email AS a_email
      FROM invoices_old i LEFT JOIN accounts a ON a.id = i.account_id ORDER BY i.id`)).rows;
    const seq = {};
    for (const r of old) {
      const issued = String(r.created_at).slice(0, 10), year = issued.slice(0, 4);
      seq[year] = (seq[year] || 0) + 1;
      const number = `DPC-${year}-${String(seq[year]).padStart(4, '0')}`;
      const due = new Date(Date.parse(issued + 'T00:00:00Z') + 15 * 864e5).toISOString().slice(0, 10);
      const token = randomBytes(24).toString('base64url');
      const ins = await db().execute({ sql: `INSERT INTO invoices (id, number, account_id, month, bill_name, bill_email, issued_on, due_on, clicks, amount_cents, status, token, created_at, updated_at, sent_at, paid_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        args: [r.id, number, r.account_id, r.month, r.a_name ?? 'Sponsor', r.a_email ?? null, issued, due, r.clicks, r.amount_cents, r.status, token, r.created_at, r.created_at, r.sent_at, r.paid_at] });
      const label = new Date(String(r.month) + '-01T00:00:00Z').toLocaleString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' });
      await db().execute({ sql: `INSERT INTO invoice_items (invoice_id, position, description, qty, unit_cents) VALUES (?, 0, ?, 1, ?)`,
        args: [Number(ins.lastInsertRowid ?? r.id), `Sponsored listing, ${label}: ${r.clicks} paid ${Number(r.clicks) === 1 ? 'click' : 'clicks'}`, r.amount_cents] });
    }
    await db().execute('DROP TABLE invoices_old');
    console.log(`Moved ${old.length} invoices to the new format.`);
  }
}

export const norm = s => String(s || '').toLowerCase().replace(/&/g, 'and').replace(/\b(pllc|llc|pc|pa|inc|md|do|ltd|corp|corporation|the)\b/g, '').replace(/[^a-z0-9]/g, '');
export const zip5 = z => String(z || '').replace(/\D/g, '').slice(0, 5);
export const keyOf = p => norm(p.name) + ':' + zip5(p.zip || (p.addr || '').match(/\b\d{5}\b(?!.*\b\d{5}\b)/)?.[0]);

const SMALL = new Set(['of', 'and', 'the', 'for', 'at', 'in', 'on']);
const KEEP = new Set(['DPC', 'MD', 'DO', 'PA', 'NP', 'PLLC', 'LLC', 'PC', 'USA', 'II', 'III', 'IV']);
export function titleCase(s) {
  return String(s || '').toLowerCase().split(/(\s+|-|\/)/).map((w, i) => {
    const up = w.toUpperCase();
    if (KEEP.has(up.replace(/[^A-Z]/g, ''))) return up;
    if (i > 0 && SMALL.has(w)) return w;
    return w.charAt(0).toUpperCase() + w.slice(1);
  }).join('').replace(/\b(Pllc|Llc|Inc|Pc|Pa)\.?$/i, '').trim().replace(/,\s*$/, '');
}
export function slug(name, zip) {
  return (String(name).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) + '-' + zip5(zip)).replace(/-$/, '');
}
export function phoneFmt(p) {
  const d = String(p || '').replace(/\D/g, '').replace(/^1(?=\d{10}$)/, '');
  return d.length === 10 ? `${d.slice(0, 3)}-${d.slice(3, 6)}-${d.slice(6)}` : null;
}

// US Census Bureau geocoder: free, no key, public domain results.
export async function geocode(street, city, state, zip) {
  const address = [street, city, state, zip5(zip)].filter(Boolean).join(', ');
  if (!street) return null;
  const url = 'https://geocoding.geo.census.gov/geocoder/locations/onelineaddress?benchmark=Public_AR_Current&format=json&address=' + encodeURIComponent(address);
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const r = await fetch(url, { headers: { 'User-Agent': UA } });
      if (!r.ok) throw new Error(r.status);
      const j = await r.json();
      const m = j?.result?.addressMatches?.[0];
      return m ? { lat: +m.coordinates.y.toFixed(5), lng: +m.coordinates.x.toFixed(5) } : null;
    } catch (e) { await sleep(1000 * (attempt + 1)); }
  }
  return null;
}

// A new practice in the app's format, with everything we don't know marked "Not posted".
export function basicListing({ name, street, street2, city, state, zip, phone, web, lat, lng, src, npi, osm, taxonomy }) {
  const z = zip5(zip);
  return {
    id: slug(name, z), name, city: titleCase(city), state,
    addr: `${[street, street2].filter(Boolean).map(x => /[a-z]/.test(x) ? x : titleCase(x)).join(', ')}, ${titleCase(city)}, ${state} ${z}`,
    zip: z, lat, lng, phone: phoneFmt(phone), web: web || null,
    tiers: null, start: null, startText: 'Not posted', other: 'Not posted', family: 'Not posted',
    acc: null, mode: 'in', hours: 'Not posted', doc: 'Not posted', since: null, ages: 'Not posted',
    talk: 'Not posted', disc: 'Not posted',
    src, checked: month(), listing: 'basic',
    status: 'unverified', statusChecked: month(), statusSrc: src,
    statusNote: 'Found in public records. Prices and details haven’t been checked yet.',
    ...(npi ? { npi } : {}), ...(osm ? { osm } : {}), ...(taxonomy ? { taxonomy } : {})
  };
}

// Adds candidates that aren't already listed (matched by NPI, name + ZIP, or name within ~0.3 miles).
export function mergeInto(list, candidates) {
  const npis = new Set(list.map(p => p.npi).filter(Boolean));
  const keys = new Set(list.map(keyOf));
  const near = (a, b) => a.lat != null && b.lat != null && Math.abs(a.lat - b.lat) < 0.005 && Math.abs(a.lng - b.lng) < 0.005;
  const ids = new Set(list.map(p => p.id));
  const added = [];
  for (const c of candidates) {
    if (c.npi && npis.has(c.npi)) continue;
    if (keys.has(keyOf(c))) continue;
    if (list.some(p => norm(p.name) === norm(c.name) && near(p, c))) continue;
    let id = c.id, n = 2; while (ids.has(id)) id = `${c.id}-${n++}`;
    c.id = id; ids.add(id); keys.add(keyOf(c)); if (c.npi) npis.add(c.npi);
    list.push(c); added.push(c);
  }
  return added;
}

export const STATES = ['AL','AK','AZ','AR','CA','CO','CT','DE','DC','FL','GA','HI','ID','IL','IN','IA','KS','KY','LA','ME','MD','MA','MI','MN','MS','MO','MT','NE','NV','NH','NJ','NM','NY','NC','ND','OH','OK','OR','PA','RI','SC','SD','TN','TX','UT','VT','VA','WA','WV','WI','WY'];
