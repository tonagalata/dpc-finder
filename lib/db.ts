import 'server-only';
import { createClient, type Client, type Row } from '@libsql/client';
import type { Practice, Submission, SubmissionKind, SubmissionData, Tier } from './types';
import { niceCity } from './places';

let client: Client | undefined;
export function db(): Client {
  if (!client) {
    const url = process.env.TURSO_DATABASE_URL;
    if (!url) throw new Error('TURSO_DATABASE_URL is not set. See .env.example.');
    client = createClient({ url, authToken: process.env.TURSO_AUTH_TOKEN });
  }
  return client;
}

const s = (v: unknown) => (v == null ? null : String(v));
const n = (v: unknown) => (v == null ? null : Number(v));

const json = <T>(v: unknown): T | null => { try { return v ? JSON.parse(String(v)) as T : null; } catch { return null; } };

export function rowToPractice(r: Row): Practice {
  const tiers = json<Tier[]>(r.tiers);
  return {
    id: String(r.id), name: String(r.name), city: s(r.city) ?? '', state: s(r.state), zip: s(r.zip),
    addr: s(r.addr) ?? '', lat: n(r.lat), lng: n(r.lng), phone: s(r.phone), web: s(r.web), tiers,
    start: n(r.start), startText: s(r.start_text) ?? 'Not posted', other: s(r.other) ?? 'Not posted',
    family: s(r.family) ?? 'Not posted', acc: r.acc == null ? null : Number(r.acc) === 1,
    mode: r.mode === 'virtual' ? 'virtual' : 'in', hours: s(r.hours) ?? 'Not posted', doc: s(r.doc) ?? 'Not posted',
    since: n(r.since), ages: s(r.ages) ?? 'Not posted', talk: s(r.talk) ?? 'Not posted', disc: s(r.disc) ?? 'Not posted',
    note: s(r.note), src: s(r.src) ?? '', checked: s(r.checked),
    listing: r.listing === 'full' ? 'full' : 'basic',
    status: (['open', 'closed', 'unverified'].includes(String(r.status)) ? r.status : 'unverified') as Practice['status'],
    statusChecked: s(r.status_checked), statusSrc: s(r.status_src), statusNote: s(r.status_note),
    verified: s(r.verified), photos: json<string[]>(r.photos), video: s(r.video), services: json<string[]>(r.services),
    prices: json<[string, string][]>(r.prices), booking: s(r.booking), gplace: s(r.gplace) || null
  };
}

/** Listing fields. Imports and approved submissions write these. */
const COLS = 'id,name,city,state,zip,addr,lat,lng,phone,web,tiers,start,start_text,other,family,acc,mode,hours,doc,since,ages,talk,disc,note,src,checked,listing,status,status_checked,status_src,status_note';
/** Plus the extras a verified practice manages itself, which only its dashboard writes. */
const READ = COLS + ',verified,photos,video,services,prices,booking,gplace';

/**
 * Practices within roughly `miles` of a point (bounding box), plus virtual practices licensed in `state`
 * (all virtual practices when the state is unknown). Exact distance is computed by the caller.
 */
export async function practicesNear(lat: number, lng: number, miles: number, state: string | null): Promise<Practice[]> {
  const dLat = miles / 69, dLng = miles / (69 * Math.max(0.2, Math.cos(lat * Math.PI / 180)));
  const r = await db().execute({
    sql: `SELECT ${READ} FROM practices WHERE (mode != 'virtual' AND lat BETWEEN ? AND ? AND lng BETWEEN ? AND ?)
          OR (mode = 'virtual' AND (? IS NULL OR state IS NULL OR UPPER(state) = ?)) LIMIT 2000`,
    args: [lat - dLat, lat + dLat, lng - dLng, lng + dLng, state, state]
  });
  return r.rows.map(rowToPractice);
}

export async function getPractice(id: string): Promise<Practice | null> {
  const r = await db().execute({ sql: `SELECT ${READ} FROM practices WHERE id = ?`, args: [id] });
  return r.rows[0] ? rowToPractice(r.rows[0]) : null;
}

export async function practiceIds(): Promise<{ id: string; updated: string }[]> {
  const r = await db().execute(`SELECT id, updated_at FROM practices WHERE status != 'closed'`);
  return r.rows.map(x => ({ id: String(x.id), updated: String(x.updated_at) }));
}

/** Open (or not yet verified) practices in a state, in-person and virtual, for the location pages. */
export async function practicesInState(state: string): Promise<Practice[]> {
  const r = await db().execute({ sql: `SELECT ${READ} FROM practices WHERE status != 'closed' AND UPPER(state) = ? ORDER BY name`, args: [state.toUpperCase()] });
  return r.rows.map(rowToPractice);
}

/** How many open practices each state has (in-person and virtual), for the state index and the sitemap. */
export async function stateCounts(): Promise<{ state: string; n: number; inPerson: number }[]> {
  const r = await db().execute(`SELECT UPPER(state) AS st, COUNT(*) AS n, SUM(mode != 'virtual') AS ip FROM practices
    WHERE status != 'closed' AND state IS NOT NULL AND state != '' GROUP BY UPPER(state) ORDER BY st`);
  return r.rows.map(x => ({ state: String(x.st), n: Number(x.n), inPerson: Number(x.ip ?? 0) }));
}

/** Cities with at least `min` open in-person practices: these get their own page. */
export async function cityCounts(min: number): Promise<{ state: string; city: string; n: number }[]> {
  const r = await db().execute({ sql: `SELECT UPPER(state) AS st, GROUP_CONCAT(TRIM(city), '|') AS city, COUNT(*) AS n FROM practices
    WHERE status != 'closed' AND mode != 'virtual' AND state IS NOT NULL AND city IS NOT NULL AND TRIM(city) != ''
    GROUP BY UPPER(state), LOWER(TRIM(city)) HAVING COUNT(*) >= ? ORDER BY st, city`, args: [min] });
  return r.rows.map(x => ({ state: String(x.st), city: niceCity(String(x.city).split('|')), n: Number(x.n) }));
}

/** Open in-person practices in one city (matched case-insensitively), to know whether it has a page. */
export async function cityPracticeCount(state: string, city: string): Promise<number> {
  const r = await db().execute({ sql: `SELECT COUNT(*) AS n FROM practices WHERE status != 'closed' AND mode != 'virtual' AND UPPER(state) = ? AND LOWER(TRIM(city)) = ?`, args: [state.toUpperCase(), city.trim().toLowerCase()] });
  return Number(r.rows[0]?.n ?? 0);
}

/**
 * Every open practice as a dot for the nationwide map. Deliberately thin: no names, and positions rounded to
 * about 100 m, so this one response isn't a copy of the directory. Details load per search or per listing.
 */
export async function allPoints(): Promise<[id: string, lat: number, lng: number, city: string][]> {
  const r = await db().execute(`SELECT id, lat, lng, city FROM practices WHERE status != 'closed' AND lat IS NOT NULL AND lng IS NOT NULL`);
  const round = (v: unknown) => Math.round(Number(v) * 1000) / 1000;
  return r.rows.map(x => [String(x.id), round(x.lat), round(x.lng), String(x.city ?? '')]);
}

export async function stats(): Promise<{ total: number; states: number }> {
  const r = await db().execute(`SELECT COUNT(*) AS total, COUNT(DISTINCT state) AS states FROM practices WHERE status != 'closed'`);
  return { total: Number(r.rows[0]?.total ?? 0), states: Number(r.rows[0]?.states ?? 0) };
}

/** What practices that post prices charge someone of `age` each month: quartiles plus $10 buckets from $20 to $200. */
export async function priceSnapshot(age: number): Promise<{ n: number; p25: number; median: number; p75: number; bins: [from: number, count: number][] }> {
  const r = await db().execute({
    sql: `SELECT MIN(CAST(json_extract(t.value, '$[2]') AS REAL)) AS fee FROM practices, json_each(practices.tiers) AS t
          WHERE status != 'closed' AND tiers IS NOT NULL AND json_extract(t.value, '$[0]') <= ? AND json_extract(t.value, '$[1]') >= ?
          GROUP BY practices.id`,
    args: [age, age]
  });
  const fees = r.rows.map(x => Number(x.fee)).filter(f => f > 0).sort((a, b) => a - b);
  const q = (f: number) => fees[Math.floor((fees.length - 1) * f)] ?? 0;
  const bins: [number, number][] = [];
  for (let v = 20; v < 200; v += 10) bins.push([v, fees.filter(f => f >= v && (v === 190 ? true : f < v + 10)).length]);
  return { n: fees.length, p25: q(0.25), median: q(0.5), p75: q(0.75), bins };
}

export async function savePractice(p: Practice): Promise<void> {
  await db().execute({
    sql: `INSERT INTO practices (${COLS}) VALUES (${COLS.split(',').map(() => '?').join(',')})
          ON CONFLICT(id) DO UPDATE SET ${COLS.split(',').filter(c => c !== 'id').map(c => `${c}=excluded.${c}`).join(',')}, updated_at=datetime('now')`,
    args: [p.id, p.name, p.city, p.state, p.zip, p.addr, p.lat, p.lng, p.phone, p.web, p.tiers ? JSON.stringify(p.tiers) : null,
      p.start, p.startText, p.other, p.family, p.acc == null ? null : p.acc ? 1 : 0, p.mode, p.hours, p.doc, p.since, p.ages,
      p.talk, p.disc, p.note, p.src, p.checked, p.listing, p.status, p.statusChecked, p.statusSrc, p.statusNote]
  });
}

export async function setPracticeStatus(id: string, status: Practice['status'], src: string, note: string | null): Promise<void> {
  await db().execute({
    sql: `UPDATE practices SET status = ?, status_checked = ?, status_src = ?, status_note = ?, updated_at = datetime('now') WHERE id = ?`,
    args: [status, new Date().toISOString().slice(0, 7), src, note, id]
  });
}

/* ---------- submissions ---------- */
function rowToSubmission(r: Row): Submission {
  let data: SubmissionData = {};
  try { data = JSON.parse(String(r.data)); } catch { data = {}; }
  return {
    id: Number(r.id), kind: String(r.kind) as SubmissionKind, practiceId: s(r.practice_id), data, contact: s(r.contact),
    status: String(r.status) as Submission['status'], result: s(r.result), createdAt: String(r.created_at), reviewedAt: s(r.reviewed_at)
  };
}
export async function addSubmission(kind: SubmissionKind, practiceId: string | null, data: SubmissionData, contact: string | null, ipHash: string): Promise<void> {
  await db().execute({ sql: `INSERT INTO submissions (kind, practice_id, data, contact, ip_hash) VALUES (?, ?, ?, ?, ?)`, args: [kind, practiceId, JSON.stringify(data), contact, ipHash] });
}
export async function recentSubmissionsFrom(ipHash: string): Promise<number> {
  const r = await db().execute({ sql: `SELECT COUNT(*) AS c FROM submissions WHERE ip_hash = ? AND created_at > datetime('now', '-1 hour')`, args: [ipHash] });
  return Number(r.rows[0]?.c ?? 0);
}
export async function listSubmissions(status: Submission['status'] = 'pending', limit = 100): Promise<Submission[]> {
  const r = await db().execute({ sql: `SELECT * FROM submissions WHERE status = ? ORDER BY created_at ${status === 'pending' ? 'ASC' : 'DESC'} LIMIT ?`, args: [status, limit] });
  return r.rows.map(rowToSubmission);
}
export async function getSubmission(id: number): Promise<Submission | null> {
  const r = await db().execute({ sql: `SELECT * FROM submissions WHERE id = ?`, args: [id] });
  return r.rows[0] ? rowToSubmission(r.rows[0]) : null;
}
export async function setSubmissionStatus(id: number, status: Submission['status'], result: string): Promise<void> {
  await db().execute({ sql: `UPDATE submissions SET status = ?, result = ?, reviewed_at = datetime('now') WHERE id = ?`, args: [status, result, id] });
}
