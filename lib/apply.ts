import 'server-only';
import type { Practice, Submission, Tier } from './types';
import { getPractice, savePractice, db } from './db';

/** Values that mean "we don't know". */
export const EMPTY = /^(not (stated|posted|listed|available|found|shown|mentioned|specified)( on (the )?(site|website))?|unknown|unclear|n\/?a|none (stated|listed|found)|-+|\?)\.?$/i;

const month = () => new Date().toISOString().slice(0, 7);
const zip5 = (z?: string | null) => String(z || '').replace(/\D/g, '').slice(0, 5);

export function phoneFmt(p?: string | null) {
  const d = String(p || '').replace(/\D/g, '').replace(/^1(?=\d{10}$)/, '');
  return d.length === 10 ? `${d.slice(0, 3)}-${d.slice(3, 6)}-${d.slice(6)}` : null;
}

export function parseFees(text?: string | null): Tier[] | null {
  const tiers: Tier[] = [];
  for (const line of String(text || '').split('\n')) {
    const m = line.replace(/\b(ages?|years?|yrs?)\b/gi, '').match(/^\s*(any|all|\d+)\s*(?:(?:[-–]|to)\s*(\d+)|(\+|and up|or older))?\s*[:=]\s*\$?\s*(\d+(?:\.\d+)?)/i);
    if (!m) continue;
    const any = /^(any|all)$/i.test(m[1]);
    const lo = any ? 0 : +m[1];
    const hi = any || m[3] ? 120 : m[2] ? +m[2] : lo;
    tiers.push([lo, hi, Math.round(+m[4])]);
  }
  return tiers.length ? tiers.sort((a, b) => a[0] - b[0]) : null;
}

/** US Census Bureau geocoder: free, no key. */
export async function geocode(street?: string, city?: string, state?: string | null, zip?: string | null) {
  if (!street) return null;
  const address = [street, city, state, zip5(zip)].filter(Boolean).join(', ');
  const url = 'https://geocoding.geo.census.gov/geocoder/locations/onelineaddress?benchmark=Public_AR_Current&format=json&address=' + encodeURIComponent(address);
  try {
    const r = await fetch(url, { headers: { 'User-Agent': 'DPCFinder/2.0 (+https://dpcfinder.org)' }, cache: 'no-store' });
    const j = await r.json();
    const m = j?.result?.addressMatches?.[0];
    return m ? { lat: +Number(m.coordinates.y).toFixed(5), lng: +Number(m.coordinates.x).toFixed(5) } : null;
  } catch { return null; }
}

function slug(name: string, zip?: string | null) {
  return (name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) + '-' + zip5(zip)).replace(/-$/, '');
}
async function freeId(base: string) {
  let id = base, i = 2;
  while ((await db().execute({ sql: 'SELECT 1 FROM practices WHERE id = ?', args: [id] })).rows.length) id = `${base}-${i++}`;
  return id;
}

/** Applies an approved submission. Returns a one-line result, or throws with a message for the reviewer. */
export async function applySubmission(sub: Submission, opts: ApplyOptions = {}): Promise<string> {
  return (await applyWithId(sub, opts)).result;
}

export type ApplyOptions = {
  /** Let automated research replace details a listing already has. Off by default: research only fills gaps. */
  replace?: boolean;
};

const blank = (v: unknown) => v == null || v === '' || v === 'Not posted';
/** For an existing listing, the submission fields that already have a value (so research leaves them alone). */
export function filledFields(p: Practice): Set<string> {
  const has = new Set<string>(['name', 'care_type']);
  if (p.lat != null || p.mode === 'virtual') for (const k of ['street', 'city', 'state', 'zip']) has.add(k);
  const map: Record<string, unknown> = { phone: p.phone, website: p.web, fees: p.tiers, joining_fee: p.start, accepting: p.acc, hours: p.hours, family: p.family, doctor: p.doc, talk: p.talk, disc: p.disc, ages: p.ages, other: p.other };
  for (const [k, v] of Object.entries(map)) if (!blank(v)) has.add(k);
  return has;
}
const DETAIL_KEYS = ['name', 'care_type', 'street', 'city', 'state', 'zip', 'phone', 'website', 'fees', 'joining_fee', 'accepting', 'hours', 'family', 'doctor', 'talk', 'disc', 'ages', 'other'];

/** Same as applySubmission, and also returns the id of the listing it added or changed. */
export async function applyWithId(sub: Submission, opts: ApplyOptions = {}): Promise<{ result: string; id: string | null }> {
  // Research often answers "Not stated" for things a site doesn't say. Those mean "no information", so they never overwrite a listing.
  const raw = Object.fromEntries(Object.entries(sub.data).filter(([, v]) => typeof v !== 'string' || !EMPTY.test(v.trim()))) as Submission['data'];
  const existing = sub.practiceId ? await getPractice(sub.practiceId) : null;
  // Automated research only fills what a listing is missing, unless the reviewer chose to take its values.
  if (sub.kind === 'update' && existing && /research/i.test(raw.role || '') && !opts.replace) {
    const has = filledFields(existing);
    for (const k of DETAIL_KEYS) if (has.has(k)) delete (raw as Record<string, unknown>)[k];
    if (!DETAIL_KEYS.some(k => (raw as Record<string, unknown>)[k])) return { result: `Nothing new for ${existing.name}: it already has everything the research found.`, id: existing.id };
  }

  if (sub.kind === 'feature') {
    return { result: 'Partner request noted. Set up the account under Partners.', id: null };
  }
  if (sub.kind === 'report') {
    if (!existing) throw new Error('The listing this report is about no longer exists.');
    if (/isn.t a DPC|not a DPC/i.test(raw.reason || '')) {
      await savePractice({ ...existing, status: 'closed', statusChecked: month(), statusSrc: 'Review', statusNote: 'Not a direct primary care practice.' });
      return { result: `Removed ${existing.name} from the directory (not DPC).`, id: existing.id };
    }
    if (/closed/i.test(raw.reason || '')) {
      await savePractice({ ...existing, status: 'closed', statusChecked: month(), statusSrc: 'Report, reviewed', statusNote: 'Reported closed.' });
      return { result: `Marked ${existing.name} as closed.`, id: existing.id };
    }
    return { result: 'Report reviewed. Edit the listing with an update if details need changing.', id: existing.id };
  }

  // No care type given means "same as now".
  const virtual = raw.care_type ? /virtual/i.test(raw.care_type) : existing?.mode === 'virtual';
  const state = raw.state ? raw.state.trim().toUpperCase().slice(0, 2) : existing?.state ?? null;
  const zip = raw.zip ? zip5(raw.zip) : existing?.zip ?? null;
  const p: Practice = existing ? { ...existing } : {
    id: '', name: '', city: '', state, zip, addr: '', lat: null, lng: null, phone: null, web: null, tiers: null,
    start: null, startText: 'Not posted', other: 'Not posted', family: 'Not posted', acc: null, mode: 'in',
    hours: 'Not posted', doc: 'Not posted', since: null, ages: 'Not posted', talk: 'Not posted', disc: 'Not posted',
    note: null, src: 'Practice submission', checked: month(), listing: 'basic', status: 'open',
    statusChecked: month(), statusSrc: 'Practice submission, reviewed', statusNote: null,
    verified: null, photos: null, video: null, services: null, prices: null, booking: null, gplace: null
  };

  if (raw.name) p.name = raw.name.trim();
  if (!p.name) throw new Error('The submission has no practice name.');

  // Update forms arrive pre-filled, so only re-place the pin when the address really changed.
  const norm = (x?: string | null) => String(x || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const oldStreet = existing?.addr.split(',').slice(0, -2).join(','), oldCity = existing?.addr.split(',').slice(-2, -1)[0];
  const addressChanged = !existing || existing.lat == null ||
    (!!raw.street && norm(raw.street) !== norm(oldStreet)) || (!!raw.city && norm(raw.city) !== norm(oldCity)) ||
    (!!raw.zip && zip5(raw.zip) !== existing.zip) || (!!raw.state && raw.state.trim().toUpperCase() !== existing.state);
  if (virtual) {
    p.mode = 'virtual'; p.lat = null; p.lng = null;
    p.addr = `Virtual care${state ? ' in ' + state : ''}`; p.city = `Virtual${state ? ' · ' + state : ''}`;
  } else if (addressChanged) {
    const street = raw.street || existing?.addr.split(',').slice(0, -2).join(',').trim();
    const city = raw.city || existing?.addr.split(',').slice(-2, -1)[0]?.trim() || '';
    const geo = await geocode(street, city, state, zip);
    if (!geo) throw new Error('Couldn’t find that address on the map. Check the street, city, state and ZIP, or edit the submission.');
    Object.assign(p, geo, { mode: 'in', addr: `${street}, ${city}, ${state} ${zip}`, city: existing && !raw.city ? p.city : city });
  }
  p.state = state; p.zip = zip;
  if (raw.phone) p.phone = phoneFmt(raw.phone) || raw.phone;
  if (raw.website) p.web = /^https?:\/\//i.test(raw.website) ? raw.website.trim() : 'https://' + raw.website.trim();
  const tiers = parseFees(raw.fees); if (tiers) p.tiers = tiers;
  if (raw.joining_fee && /\d/.test(raw.joining_fee)) { p.start = Math.round(+raw.joining_fee.replace(/[^\d.]/g, '')); p.startText = p.start ? `$${p.start} joining fee` : 'No joining fee'; }
  if (raw.accepting) p.acc = /^yes/i.test(raw.accepting) ? true : /^(no|waitlist)/i.test(raw.accepting) ? false : null;
  if (raw.hours) p.hours = raw.hours;
  if (raw.family) p.family = raw.family;
  if (raw.doctor) p.doc = raw.doctor;
  if (raw.talk) p.talk = raw.talk;
  if (raw.disc) p.disc = raw.disc;
  if (raw.ages) p.ages = raw.ages;
  if (raw.other) p.other = raw.other;
  if (raw.details && !/research/i.test(raw.role || '')) p.note = raw.details.slice(0, 600);
  if (p.tiers) p.listing = 'full';
  const research = /research/i.test(raw.role || '');
  const site = (sub.data.website ? (() => { try { return new URL(/^https?:/i.test(sub.data.website!) ? sub.data.website! : 'https://' + sub.data.website).hostname.replace(/^www\./, ''); } catch { return 'practice website'; } })() : 'practice website');
  p.src = research && existing && !opts.replace ? (existing.src.includes(site) ? existing.src : `${existing.src}; gaps filled from ${site}`)
    : research ? `${site} (researched by DPC Finder)`
    : existing ? `${existing.src.replace(/; updated by submission$/, '')}; updated by submission` : 'Practice submission';
  p.checked = month();
  // Researched listings keep their open/closed status from the status check; practice submissions confirm it.
  if (!research) { p.status = 'open'; p.statusChecked = month(); p.statusSrc = 'Practice submission, reviewed'; p.statusNote = null; }
  else if (p.status === 'unverified' && p.listing === 'full') { p.statusNote = 'Prices come from the practice’s website. Call before you go.'; }
  if (!existing) p.id = await freeId(slug(p.name, zip));

  await savePractice(p);
  return { result: `${existing ? 'Updated' : 'Added'} ${p.name}.`, id: p.id };
}
