// Finds direct primary care practices across the US from public sources and adds the
// new ones to the database as "basic" listings (name, address, phone, map pin),
// marked for review. No API keys needed.
//
//   node scripts/discover.mjs --npi-api            NPI Registry API, every state (about 20 minutes)
//   node scripts/discover.mjs --npi-api --states NC,MD
//   node scripts/discover.mjs --nppes ~/Downloads/NPPES_Data_Dissemination_December_2026
//                                                  Unzipped NPPES monthly folder; finds both files itself
//   node scripts/discover.mjs --npi-file path/to/npidata_pfile_....csv [--othernames path/to/othername_pfile_....csv]
//                                                  Full NPPES monthly file: catches "... Direct Primary Care"
//                                                  anywhere in a name, not just at the start (most complete)
//   node scripts/discover.mjs --osm                OpenStreetMap (Overpass API)
//   add --dry-run to write data/candidates.json instead of changing practices.json
//
// Sources and terms
// - NPI Registry / NPPES (CMS): public data, free to reuse.
// - OpenStreetMap: © OpenStreetMap contributors, ODbL. Listings that come from OSM keep `"osm"` and
//   `"src": "OpenStreetMap"`; the site credits OSM. If you redistribute the dataset, keep it under ODbL.
// - US Census geocoder: public domain.
// Google Maps data is deliberately not used here: its terms don't allow storing names and addresses.

import { createReadStream, existsSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { writeFile } from 'node:fs/promises';
import readline from 'node:readline';
import { loadPractices, savePractices, mergeInto, basicListing, geocode, titleCase, sleep, STATES, UA, norm } from './lib.mjs';

const args = process.argv.slice(2);
const flag = f => args.includes(f);
const opt = f => { const i = args.indexOf(f); return i > -1 ? args[i + 1] : null; };
const states = (opt('--states') || STATES.join(',')).toUpperCase().split(',').map(s => s.trim()).filter(Boolean);

// Name patterns. "high" = almost certainly DPC; "medium" = likely, check before trusting.
const HIGH = /\bdirect\s+primary\b|\bdpc\b|\bdirect\s+pediatric|\bdirect\s+family\s+(medicine|care|practice)\b/i;
const MEDIUM = /\bdirect\s+(care|medical|medicine|health\s*care)\b|\bmembership\s+medicine\b/i;
// Primary-care taxonomies (family, internal, pediatrics, general practice, NP, PA, primary-care clinics, groups).
const PRIMARY = /^(207Q|207R|2080|208D|363L|363A|261QP2300X|261QM1300X|1932|1934)/;
const EXCLUDE = /dental|dentist|chiropract|veterin|pharmacy|physical therapy|counsel|behavioral|massage|spa\b|aesthetic|ortho(dontic)?s?\b/i;

const found = new Map(); // key -> raw candidate
function consider(c) {
  const name = c.name || '';
  if (!(HIGH.test(name) || MEDIUM.test(name)) || EXCLUDE.test(name)) return;
  if (c.taxonomy && !PRIMARY.test(c.taxonomy) && !HIGH.test(name)) return;
  if (!c.state || !STATES.includes(c.state) || !states.includes(c.state)) return;
  const key = c.npi || (norm(name) + ':' + String(c.zip).slice(0, 5));
  if (!found.has(key)) found.set(key, { ...c, confidence: HIGH.test(name) ? 'high' : 'medium' });
}

/* ---------- NPI Registry API (prefix search per state) ---------- */
async function npiApi() {
  const prefixes = ['direct primary*', 'dpc*', 'direct care*', 'direct family*', 'direct pediatric*', 'direct medical*', 'direct medicine*'];
  for (const st of states) {
    let n = 0;
    for (const pre of prefixes) {
      for (let skip = 0; skip <= 1000; skip += 200) {
        const u = `https://npiregistry.cms.hhs.gov/api/?version=2.1&enumeration_type=NPI-2&organization_name=${encodeURIComponent(pre)}&state=${st}&limit=200&skip=${skip}`;
        let j;
        try { const r = await fetch(u, { headers: { 'User-Agent': UA } }); j = await r.json(); } catch (e) { console.error(`  ${st} ${pre}: ${e.message}`); break; }
        const rs = j.results || [];
        for (const r of rs) {
          if (r.basic?.status && r.basic.status !== 'A') continue;
          const loc = (r.addresses || []).find(a => a.address_purpose === 'LOCATION') || r.addresses?.[0];
          if (!loc || loc.state !== st) continue;
          const tax = (r.taxonomies || []).find(t => t.primary) || r.taxonomies?.[0];
          const names = [r.basic?.organization_name, ...(r.other_names || []).map(o => o.organization_name)].filter(Boolean);
          const name = names.find(x => HIGH.test(x)) || names.find(x => MEDIUM.test(x)) || names[0];
          consider({ name, street: loc.address_1, street2: loc.address_2, city: loc.city, state: loc.state, zip: loc.postal_code, phone: loc.telephone_number, npi: String(r.number), taxonomy: tax?.code, src: 'NPI Registry' });
          n++;
        }
        await sleep(150);
        if (rs.length < 200) break;
      }
    }
    console.log(`NPI API ${st}: ${n} records checked, ${found.size} candidates so far`);
  }
}

/* ---------- NPPES full monthly file (download from download.cms.gov/nppes/NPI_Files.html) ---------- */
function csvRow(line) {
  const out = []; let cur = '', q = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (q) { if (ch === '"') { if (line[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += ch; }
    else if (ch === '"') q = true; else if (ch === ',') { out.push(cur); cur = ''; } else cur += ch;
  }
  out.push(cur); return out;
}
async function* rows(path) {
  const rl = readline.createInterface({ input: createReadStream(path), crlfDelay: Infinity });
  let head = null;
  for await (const line of rl) { const r = csvRow(line); if (!head) { head = r; continue; } yield Object.fromEntries(head.map((h, i) => [h, r[i]])); }
}
async function npiFile(path, otherPath) {
  const dba = new Map();
  if (otherPath) {
    for await (const r of rows(otherPath)) {
      const nm = r['Provider Other Organization Name'];
      if (nm && (HIGH.test(nm) || MEDIUM.test(nm))) dba.set(r['NPI'], nm);
    }
    console.log(`Other-names file: ${dba.size} matching names`);
  }
  let seen = 0;
  for await (const r of rows(path)) {
    if (++seen % 1e6 === 0) console.log(`  ${seen / 1e6}M rows, ${found.size} candidates`);
    if (r['Entity Type Code'] !== '2' || r['NPI Deactivation Date']) continue;
    const names = [dba.get(r['NPI']), r['Provider Other Organization Name'], r['Provider Organization Name (Legal Business Name)']].filter(Boolean);
    const name = names.find(x => HIGH.test(x)) || names.find(x => MEDIUM.test(x));
    if (!name) continue;
    consider({
      name, street: r['Provider First Line Business Practice Location Address'], street2: r['Provider Second Line Business Practice Location Address'],
      city: r['Provider Business Practice Location Address City Name'], state: r['Provider Business Practice Location Address State Name'],
      zip: r['Provider Business Practice Location Address Postal Code'], phone: r['Provider Business Practice Location Address Telephone Number'],
      npi: r['NPI'], taxonomy: r['Healthcare Provider Taxonomy Code_1'], src: 'NPI Registry'
    });
  }
  console.log(`NPPES file: ${seen} rows read, ${found.size} candidates`);
}

/* ---------- OpenStreetMap (Overpass API) ---------- */
async function osm() {
  const q = `[out:json][timeout:300];area["ISO3166-1"="US"][admin_level=2]->.us;(nwr(area.us)["name"~"direct primary|dpc|direct care|direct family",i];);out center tags;`;
  const r = await fetch('https://overpass-api.de/api/interpreter', { method: 'POST', headers: { 'User-Agent': UA, 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'data=' + encodeURIComponent(q) });
  const j = await r.json();
  for (const e of j.elements || []) {
    const t = e.tags || {};
    const medical = t.amenity === 'doctors' || t.amenity === 'clinic' || t.healthcare || t.office === 'physician' || /direct primary/i.test(t.name);
    if (!medical) continue;
    consider({
      name: t.name, street: [t['addr:housenumber'], t['addr:street']].filter(Boolean).join(' '), street2: t['addr:unit'] ? 'Ste ' + t['addr:unit'] : '',
      city: t['addr:city'], state: (t['addr:state'] || '').toUpperCase(), zip: t['addr:postcode'], phone: t.phone || t['contact:phone'],
      web: t.website || t['contact:website'], lat: e.lat ?? e.center?.lat, lng: e.lon ?? e.center?.lon, osm: `${e.type}/${e.id}`, src: 'OpenStreetMap'
    });
  }
  console.log(`OpenStreetMap: ${found.size} candidates so far`);
}

/* ---------- run ---------- */
const home = p => p && p.replace(/^~(?=$|\/)/, process.env.HOME || '~');
let npiPath = home(opt('--npi-file')), otherPath = home(opt('--othernames'));
if (opt('--nppes')) {
  const dir = home(opt('--nppes'));
  if (!existsSync(dir) || !statSync(dir).isDirectory()) {
    console.error(`Can't find the folder ${dir}.\nDownload the "Full Replacement Monthly NPI File" from https://download.cms.gov/nppes/NPI_Files.html, unzip it, and pass the unzipped folder.`);
    process.exit(1);
  }
  const files = readdirSync(dir);
  const pick = re => files.filter(f => re.test(f) && !/fileheader/i.test(f)).sort().pop();
  const main = pick(/^npidata_pfile_.*\.csv$/i), other = pick(/^othername_pfile_.*\.csv$/i);
  if (!main) { console.error(`No npidata_pfile_….csv in ${dir}. Is this the unzipped NPPES folder?`); process.exit(1); }
  npiPath = path.join(dir, main); otherPath = other ? path.join(dir, other) : null;
  console.log(`Using ${main}${other ? ` and ${other}` : ' (no other-names file found)'}`);
}
for (const [label, f] of [['--npi-file', npiPath], ['--othernames', otherPath]]) {
  if (f && !existsSync(f)) {
    console.error(`Can't find ${f} (${label}).${/X{3,}/.test(f) ? ' That\'s the example name: use the real file name, which has dates in it, or pass the folder with --nppes.' : ''}`);
    process.exit(1);
  }
}
if (!flag('--npi-api') && !npiPath && !flag('--osm')) {
  console.log('Pick at least one source: --nppes <folder>, --npi-file <csv>, --npi-api or --osm. See the top of this file.');
  process.exit(1);
}
if (flag('--npi-api')) await npiApi();
if (npiPath) await npiFile(npiPath, otherPath);
if (flag('--osm')) await osm();

console.log(`\nGeocoding ${found.size} candidates with the US Census geocoder…`);
const list = await loadPractices();
const ready = [], unplaced = [];
let i = 0;
for (const c of found.values()) {
  i++;
  const name = /[a-z]/.test(c.name) ? c.name : titleCase(c.name);
  let { lat, lng } = c;
  if (lat == null) { const g = await geocode(c.street, c.city, c.state, c.zip); if (g) ({ lat, lng } = g); await sleep(120); }
  const item = { ...basicListing({ ...c, name, lat, lng }), confidence: c.confidence };
  (lat == null ? unplaced : ready).push(item);
  if (i % 50 === 0) console.log(`  ${i}/${found.size}`);
}

if (flag('--dry-run')) {
  await writeFile(new URL('../data/candidates.json', import.meta.url), JSON.stringify({ ready, unplaced }, null, 1) + '\n');
  console.log(`Dry run: ${ready.length} ready, ${unplaced.length} couldn't be placed on the map. Wrote data/candidates.json.`);
} else {
  const added = mergeInto(list, ready);
  await savePractices(added);
  if (unplaced.length) await writeFile(new URL('../data/unplaced.json', import.meta.url), JSON.stringify(unplaced, null, 1) + '\n');
  console.log(`Added ${added.length} new practices (${added.filter(a => a.confidence === 'medium').length} lower-confidence names to review).`);
  if (unplaced.length) console.log(`${unplaced.length} couldn't be placed on the map; see data/unplaced.json.`);
  console.log('Next: node scripts/check-status.mjs (needs GOOGLE_MAPS_API_KEY) to drop closed practices.');
}
