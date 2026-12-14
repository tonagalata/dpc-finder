// Imports a scraped practice list (dpc_practices.json) into the database.
//   - New practices are added as unverified listings (full when prices are known, basic otherwise).
//   - Practices already listed are matched by name + ZIP, or by name or phone nearby. NPI Registry
//     ("basic") listings take the imported details; researched ("full") listings keep what they have
//     and only get fields that are empty or "Not posted".
//   - Only pure and hybrid DPC practices are imported; onsite/employer clinics and unknown kinds are skipped.
//
//   node --env-file-if-exists=.env scripts/import-practices.mjs              dry run: report only
//   node --env-file-if-exists=.env scripts/import-practices.mjs --write      back up the table, then save
//   node --env-file-if-exists=.env scripts/import-practices.mjs other.json   import a different file
import { readFile, writeFile } from 'node:fs/promises';
import { loadPractices, savePractices, keyOf, norm, zip5, slug, phoneFmt, month, STATES } from './lib.mjs';

const args = process.argv.slice(2);
const WRITE = args.includes('--write');
const FILE = args.find((a) => !a.startsWith('--')) || 'dpc_practices.json';
const SRC = 'Public directory listing';
const NOT = 'Not posted';
const UNVERIFIED_NOTE = 'Prices come from a public directory listing. Call before you go.';

const STATE_NAMES = { alabama: 'AL', alaska: 'AK', arizona: 'AZ', arkansas: 'AR', california: 'CA', colorado: 'CO', connecticut: 'CT', delaware: 'DE', 'district of columbia': 'DC', florida: 'FL', georgia: 'GA', hawaii: 'HI', idaho: 'ID', illinois: 'IL', indiana: 'IN', iowa: 'IA', kansas: 'KS', kentucky: 'KY', louisiana: 'LA', maine: 'ME', maryland: 'MD', massachusetts: 'MA', michigan: 'MI', minnesota: 'MN', mississippi: 'MS', missouri: 'MO', montana: 'MT', nebraska: 'NE', nevada: 'NV', 'new hampshire': 'NH', 'new jersey': 'NJ', 'new mexico': 'NM', 'new york': 'NY', 'north carolina': 'NC', 'north dakota': 'ND', ohio: 'OH', oklahoma: 'OK', oregon: 'OR', pennsylvania: 'PA', 'rhode island': 'RI', 'south carolina': 'SC', 'south dakota': 'SD', tennessee: 'TN', texas: 'TX', utah: 'UT', vermont: 'VT', virginia: 'VA', washington: 'WA', 'west virginia': 'WV', wisconsin: 'WI', wyoming: 'WY' };
const stateCode = (s) => {
  const t = String(s || '').replace(/[^A-Za-z ().-]/g, '').trim();
  if (STATES.includes(t.toUpperCase())) return t.toUpperCase();
  const name = STATE_NAMES[t.toLowerCase().replace(/\./g, '')];
  if (name) return name;
  // "MO - Missouri", "Utah (UT)"
  const code = t.match(/^([A-Za-z]{2})\s*-|\(([A-Za-z]{2})\)/);
  const c = code && (code[1] || code[2]).toUpperCase();
  return c && STATES.includes(c) ? c : null;
};
const SPECIALTY = { fam: 'Family medicine', im: 'Internal medicine', ped: 'Pediatrics', medpeds: 'Internal medicine and pediatrics', emergency: 'Emergency medicine', preventive: 'Preventive medicine', obgyn: 'OB/GYN', general: 'General practice', sports: 'Sports medicine', endo: 'Endocrinology', rheum: 'Rheumatology', psych: 'Psychiatry', gs: 'General surgery', cardio: 'Cardiology', geriatrics: 'Geriatrics', occupational: 'Occupational medicine', gastro: 'Gastroenterology', pulm: 'Pulmonology', neuro: 'Neurology', dermatology: 'Dermatology', podiatry: 'Podiatry', physiatry: 'Physical medicine' };
const clean = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();
const money = (n) => `$${Number(n).toLocaleString('en-US')}`;
const num = (v) => (v === '' || v == null || !Number.isFinite(Number(v)) ? null : Number(v));

/* ---------- prices ---------- */
// Group plans go to `family`; anything per year or per visit is not a monthly tier.
const GROUP = /famil|couple|household|parent|spouse|partner|\b(2|two|3|three|4|four)\s+(adult|people|person|member|kid|child)|adults\b|additional|each\s|\+\s*(child|kid)|\bwith\b.*\b(adult|parent|member|subscription)|sibling|dependen|\s\+\s/i;
const NOT_MONTHLY = /annual|per year|yearly|\/\s*y(ea)?r\b|per visit|visit fee|enroll|registration|sign.?up|one.?time|employer|business|group plan|corporate|contact us|call for/i;
function ageRange(label) {
  const l = label.toLowerCase().replace(/[–—]/g, '-');
  let m;
  if ((m = l.match(/(\d{1,3})\s*(?:-|to|through|thru)\s*(\d{1,3})/))) return [+m[1], +m[2]];
  if ((m = l.match(/(\d{1,3})\s*(?:\+|(?:and|&) (?:up|over|older|above)|or (?:older|over)|years? and (?:up|older))/))) return [+m[1], 120];
  if ((m = l.match(/(?:>|over|above)\s*=?\s*(\d{1,3})/))) return [+m[1] + (/>=|≥/.test(l) ? 0 : 1), 120];
  if ((m = l.match(/(?:<|under|below|up to)\s*=?\s*(\d{1,3})/))) return [/adult/.test(l) ? 18 : 0, /up to/.test(l) ? +m[1] : +m[1] - 1];
  if (/\b(senior|medicare)\b/.test(l)) return [65, 120];
  if (/\b(all members|everyone|all ages|flat rate)\b/.test(l)) return [0, 120];
  if (/\b(child|kid|pediatric|minor|student)\b/.test(l)) return [0, 17];
  if (/\b(adult|individual|single|member(ship)?|monthly)\b/.test(l)) return [18, 120];
  return null;
}
function parsePrices(prices = []) {
  const tiers = [];
  const groups = [];
  for (const p of prices) {
    const amount = num(p?.amount);
    const label = clean(p?.fee).replace(/:$/, '');
    if (amount == null || amount < 5) continue;
    if (GROUP.test(label)) { if (amount < 5000) groups.push(`${label} ${money(amount)}/month`); continue; }
    if (NOT_MONTHLY.test(label) || amount > 1000) continue;
    const r = ageRange(label);
    if (!r || r[0] > r[1] || r[1] > 120) continue;
    tiers.push([r[0], r[1], amount]);
  }
  // Several prices with no ages (Basic / Premium plans) are service levels, not age tiers.
  const levels = prices.filter((p) => num(p?.amount) >= 5 && !GROUP.test(clean(p?.fee)) && !NOT_MONTHLY.test(clean(p?.fee)) && !ageRange(clean(p?.fee)));
  if (levels.length >= 2) return { tiers: null, family: groups.length ? groups.join('; ') : null };
  tiers.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const uniq = tiers.filter((t, i) => !tiers.slice(0, i).some((u) => u[0] === t[0] && u[1] === t[1]));
  return { tiers: uniq.length ? uniq : null, family: groups.length ? groups.join('; ') : null };
}

/* ---------- one record ---------- */
function skipReason(f) {
  if (f.onsite) return 'onsite/employer clinic';
  if (!['pure', 'hybrid'].includes(f.kind)) return `kind: ${f.kind}`;
  if (!clean(f.name)) return 'no name';
  const a = f.address || {};
  if (!clean(a.line1) || /^x+$/i.test(clean(a.line1)) || /^x+$/i.test(clean(a.city))) return 'no street address';
  if (!stateCode(a.region)) return `unknown state: ${a.region}`;
  if (!zip5(a.postal)) return 'no ZIP';
  return null;
}

function toPractice(f) {
  const a = f.address;
  const state = stateCode(a.region);
  const zip = zip5(a.postal);
  const city = clean(a.city);
  const street = [clean(a.line1), clean(a.line2)].filter(Boolean).join(', ');
  const { tiers, family } = parsePrices(f.prices);

  const enroll = num(f.enrollFee);
  const visit = num(f.visitFee);
  const extras = [...(f.procedureFees || []), ...(f.additionalFees || [])]
    .filter((x) => x && clean(x.fee))
    .map((x) => (num(x.amount) ? `${clean(x.fee)} ${money(x.amount)}` : clean(x.fee)));
  const other = [
    f.kind === 'hybrid' ? 'Also bills insurance (hybrid practice)' : null,
    visit != null ? `${money(visit)} per visit` : null,
    f.homeVisits ? 'Home visits available' : null,
    ...extras,
  ].filter(Boolean).join('; ').slice(0, 500);

  const talk = [
    f.messageCommunication && 'Text',
    f.cellCommunication && 'Cell phone',
    f.emailCommunication && 'Email',
    f.videoCommunication && 'Video',
  ].filter(Boolean).join(', ');
  const discList = [f.labDiscounts && 'labs', f.radiologyDiscounts && 'imaging', f.dispensing && 'in-office medications'].filter(Boolean);
  const disc = discList.length ? `Discounted ${discList.join(', ').replace(/, ([^,]*)$/, ' and $1')}` : '';

  const hours = (f.hours || [])
    .filter((h) => clean(h?.days) || clean(h?.hours))
    .map((h) => `${clean(h.days).replace(/\b(Mon|Tues?|Wed(nes)?|Thu(rs)?|Fri|Sat(ur)?|Sun)day\b/gi, (d) => d.slice(0, 3))} ${clean(h.hours)}`.trim())
    .join('; ');

  const people = (f.people || []).filter((p) => clean(p?.fn) || clean(p?.ln));
  const doc = people.slice(0, 6).map((p) => {
    const name = [clean(p.fn), clean(p.ln)].filter(Boolean).join(' ');
    const cert = clean(p.cert);
    const spec = SPECIALTY[p.specialty];
    return `${name}${cert ? `, ${cert}` : ''}${spec ? ` (${spec})` : ''}`;
  }).join('; ') + (people.length > 6 ? `; and ${people.length - 6} more` : '');
  const panels = people.map((p) => p.panelStatus).filter(Boolean);
  const acc = panels.includes('open') ? true : panels.length ? false : null;

  const ages = clean(f.acceptedAges);
  const year = Number(String(f.openDate || '').slice(0, 4));
  const web = f.deadWebsite ? null : clean(f.website);
  const note = clean(f.description).slice(0, 600);

  const full = !!(tiers || family || enroll != null);
  return {
    id: slug(clean(f.name), zip),
    name: clean(f.name),
    city, state, zip,
    addr: `${street}, ${city}, ${state} ${zip}`,
    lat: +Number(f.lat).toFixed(5),
    lng: +Number(f.lng).toFixed(5),
    phone: phoneFmt(f.phone),
    web: web ? (/^https?:\/\//i.test(web) ? web : `https://${web}`) : null,
    tiers,
    start: enroll,
    startText: enroll == null ? NOT : enroll === 0 ? 'No joining fee' : `${money(enroll)} joining fee`,
    other: other || NOT,
    family: family || NOT,
    acc,
    mode: 'in',
    hours: hours || NOT,
    doc: doc || NOT,
    since: year >= 1990 && year <= new Date().getFullYear() ? year : null,
    ages: !ages ? NOT : /^(all|all ages|all!|0\+|no age restri)/i.test(ages) ? 'All ages' : ages,
    talk: talk || NOT,
    disc: disc || NOT,
    note: note || null,
    src: SRC,
    checked: month(),
    listing: full ? 'full' : 'basic',
    status: 'unverified',
    statusChecked: month(),
    statusSrc: SRC,
    statusNote: full ? UNVERIFIED_NOTE : 'Found in public records. Prices and details haven’t been checked yet.',
  };
}

/* ---------- merging into existing listings ---------- */
const EMPTY = (v) => v == null || v === '' || v === NOT || (Array.isArray(v) && !v.length);
const FILLABLE = ['phone', 'web', 'tiers', 'start', 'startText', 'other', 'family', 'acc', 'hours', 'doc', 'since', 'ages', 'talk', 'disc', 'note', 'state', 'zip', 'lat', 'lng'];

function mergeExisting(old, imp) {
  const next = { ...old };
  const changed = [];
  if (old.listing === 'basic') {
    // NPI Registry listings: take the imported details; keep id, NPI/OSM ids and status checks.
    for (const k of ['name', 'city', 'addr', ...FILLABLE]) {
      if (!EMPTY(imp[k]) && JSON.stringify(imp[k]) !== JSON.stringify(old[k])) { next[k] = imp[k]; changed.push(k); }
    }
    if (imp.listing === 'full') {
      next.listing = 'full';
      changed.push('listing');
      if (next.status === 'unverified') next.statusNote = UNVERIFIED_NOTE;
    }
    if (changed.length) { next.src = `${old.src || 'NPI Registry'}; ${SRC}`.replace(`${SRC}; ${SRC}`, SRC); next.checked = month(); }
  } else {
    // Researched listings: only fill what is missing.
    for (const k of FILLABLE) {
      if (EMPTY(old[k]) && !EMPTY(imp[k])) { next[k] = imp[k]; changed.push(k); }
    }
  }
  return { next, changed };
}
// A practice name without the generic words ("Direct Primary Care", "DPC", "PLLC"...).
const GENERIC = /\b(direct primary care|direct care|primary care|dpc|medical clinic|clinic|medicine|medical|health ?care|pllc|llc|p\.?c|p\.?a|inc|corp(oration)?|an advanced practice nursing corp|of|the|and)\b|&/gi;
const core = (name) => norm(String(name).replace(GENERIC, ' '));
const STOP = new Set(['direct', 'primary', 'care', 'dpc', 'health', 'healthcare', 'medical', 'medicine', 'clinic', 'family', 'the', 'and', 'of', 'pllc', 'llc', 'pc', 'md', 'do', 'center', 'practice', 'wellness']);
const words = (name) => new Set(String(name).toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 2 && !STOP.has(w)));
const shareWord = (a, b) => { const w = words(b); return [...words(a)].some((x) => w.has(x)); };

function findMatch(imp, existing, byKey, byPhone, taken) {
  const free = (p) => p && !taken.has(p.id);
  const k = byKey.get(keyOf(imp));
  if (free(k)) return k;
  const near = (p, d) => p.lat != null && Math.abs(p.lat - imp.lat) < d && Math.abs(p.lng - imp.lng) < d;
  const c = core(imp.name);
  // Same practice name (ignoring generic words) within about a third of a mile.
  const named = c.length >= 4 && existing.find((p) => free(p) && near(p, 0.005) && core(p.name) === c);
  if (named) return named;
  // Same phone number nearby, and the names share a distinctive word (chains share phones across branches).
  const digits = String(imp.phone || '').replace(/\D/g, '');
  const ph = digits && byPhone.get(digits);
  if (free(ph) && near(ph, 0.02) && shareWord(ph.name, imp.name) && core(ph.name) && (c.includes(core(ph.name)) || core(ph.name).includes(c))) return ph;
  return null;
}

/* ---------- run ---------- */
const scraped = JSON.parse(await readFile(FILE, 'utf8'));
const existing = await loadPractices();
const byKey = new Map(existing.map((p) => [keyOf(p), p]));
const byPhone = new Map(existing.filter((p) => p.phone).map((p) => [String(p.phone).replace(/\D/g, ''), p]));
const ids = new Set(existing.map((p) => p.id));

const skipped = {};
const added = [];
const updated = new Map(); // id -> { next, changed }
const matchedIds = new Set();

for (const f of scraped) {
  const why = skipReason(f);
  if (why) { skipped[why.replace(/:.*/, '')] = (skipped[why.replace(/:.*/, '')] || 0) + 1; continue; }
  const imp = toPractice(f);
  const match = findMatch(imp, existing, byKey, byPhone, matchedIds);
  if (match) {
    matchedIds.add(match.id);
    if (process.env.SHOW_MATCHES && norm(match.name) !== norm(imp.name)) console.log(`  match: ${match.name}  <=  ${imp.name} (${imp.city}, ${imp.state})`);
    const { next, changed } = mergeExisting(match, imp);
    if (changed.length) updated.set(match.id, { next, changed });
    continue;
  }
  // Same name + ZIP twice in the scrape (or a slug clash): keep the first, give clashes a suffix.
  if (added.some((p) => keyOf(p) === keyOf(imp))) { skipped['duplicate in scrape'] = (skipped['duplicate in scrape'] || 0) + 1; continue; }
  let id = imp.id, n = 2;
  while (ids.has(id)) id = `${imp.id}-${n++}`;
  imp.id = id; ids.add(id);
  added.push(imp);
}

// Listings whose source names the directory they came from: relabel them.
for (const p of existing) {
  const cur = updated.get(p.id)?.next ?? p;
  if (![cur.src, cur.statusSrc, cur.statusNote].some((v) => /dpc ?frontier/i.test(v || ''))) continue;
  const next = { ...cur };
  for (const k of ['src', 'statusSrc', 'statusNote']) if (next[k]) next[k] = next[k].replace(/DPC Frontier profile|DPC Frontier/gi, SRC);
  const entry = updated.get(p.id) ?? { next, changed: [] };
  entry.next = next;
  entry.changed.push('src');
  updated.set(p.id, entry);
}

/* ---------- report ---------- */
const fieldCounts = {};
for (const { changed } of updated.values()) for (const k of new Set(changed)) fieldCounts[k] = (fieldCounts[k] || 0) + 1;
console.log(`Scraped records:      ${scraped.length}`);
console.log(`Skipped:              ${Object.values(skipped).reduce((a, b) => a + b, 0)}`, skipped);
console.log(`Matched existing:     ${matchedIds.size} (of ${existing.length} in the database)`);
console.log(`  updated:            ${updated.size}`, fieldCounts);
console.log(`New listings:         ${added.length} (${added.filter((p) => p.listing === 'full').length} full, ${added.filter((p) => p.listing === 'basic').length} basic, ${added.filter((p) => p.tiers).length} with age tiers)`);

const report = [['action', 'id', 'name', 'city', 'state', 'listing', 'fields'].join(',')];
const csv = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
for (const { next, changed } of updated.values()) report.push(['update', next.id, next.name, next.city, next.state, next.listing, [...new Set(changed)].join(' ')].map(csv).join(','));
for (const p of added) report.push(['add', p.id, p.name, p.city, p.state, p.listing, ''].map(csv).join(','));
await writeFile('data/import-report.csv', report.join('\n') + '\n');
console.log('Details: data/import-report.csv');

if (!WRITE) {
  console.log('\nDry run: nothing saved. Run again with --write to save.');
  process.exit(0);
}
const backup = `data/backup-practices-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.json`;
await writeFile(backup, JSON.stringify(existing, null, 1));
console.log(`\nBacked up ${existing.length} current practices to ${backup}`);
const toSave = [...[...updated.values()].map((u) => u.next), ...added];
await savePractices(toSave);
console.log(`Saved ${updated.size} updated and ${added.length} new practices.`);
