import 'server-only';
import { db } from './db';
import { EMPTY } from './apply';
import { monthStart } from './partners';

const num = (v: unknown) => Number(v ?? 0);

export type Overview = {
  practices: { total: number; open: number; unverified: number; closed: number; full: number; priced: number; added30: number; noPhone: number };
  pending: { total: number; add: number; update: number; report: number; feature: number; oldest: string | null };
  partners: { total: number; active: number; billedCents: number };
  leads: { views: number; requests: number; delivered: number; waiting: number; employers: number; booked: number };
  invoices: { unpaid: number; unpaidCents: number; overdue: number };
  unreadMail: number;
  states: [state: string, count: number][];
  failedSignIns24h: number;
};

/** Everything the admin overview shows, in one round trip. */
export async function overview(): Promise<Overview> {
  const since = monthStart();
  const [p, s, sp, ev, inv, leads, st, fails] = await db().batch([
    `SELECT COUNT(*) AS total, SUM(status = 'open') AS open, SUM(status = 'unverified') AS unverified, SUM(status = 'closed') AS closed,
       SUM(listing = 'full' AND status != 'closed') AS full, SUM(tiers IS NOT NULL AND status != 'closed') AS priced,
       SUM(created_at > datetime('now', '-30 days')) AS added30, SUM(phone IS NULL AND status != 'closed') AS no_phone FROM practices`,
    `SELECT SUM(kind != 'feature') AS total, SUM(kind = 'add') AS a, SUM(kind = 'update') AS u, SUM(kind = 'report') AS r, SUM(kind = 'feature') AS f,
       MIN(CASE WHEN kind != 'feature' THEN created_at END) AS oldest FROM submissions WHERE status = 'pending'`,
    { sql: `SELECT COUNT(*) AS total, SUM(status = 'active') AS active, (SELECT COALESCE(SUM(plan_cents), 0) FROM accounts WHERE status = 'active') +
            (SELECT COALESCE(SUM(l.price_cents), 0) FROM leads l JOIN accounts a ON a.id = l.account_id AND a.billing = 'request' WHERE l.billable = 1 AND l.status != 'invalid' AND l.created_at >= ?) AS billed FROM accounts`, args: [since] },
    { sql: `SELECT (SELECT COUNT(*) FROM events WHERE type = 'view' AND created_at >= ?) AS views,
            COUNT(*) AS requests, SUM(account_id IS NOT NULL) AS delivered, SUM(status IN ('booked', 'joined')) AS booked FROM leads WHERE kind != 'waitlist' AND created_at >= ?`, args: [since, since] },
    `SELECT COUNT(*) AS n, SUM(amount_cents) AS cents, SUM(status = 'sent' AND due_on < date('now')) AS late, (SELECT COUNT(*) FROM email_threads WHERE folder = 'inbox' AND unread > 0) AS mail FROM invoices WHERE status = 'sent'`,
    `SELECT (SELECT COUNT(*) FROM leads WHERE account_id IS NULL AND forwarded_at IS NULL) AS waiting, (SELECT COUNT(*) FROM employer_requests WHERE status = 'new') AS employers`,
    `SELECT state, COUNT(*) AS n FROM practices WHERE status != 'closed' AND state IS NOT NULL GROUP BY state ORDER BY n DESC LIMIT 8`,
    `SELECT COUNT(*) AS n FROM admin_log WHERE action IN ('login_failed', 'login_blocked') AND created_at > datetime('now', '-1 day')`
  ], 'read');
  const P = p.rows[0], S = s.rows[0], SP = sp.rows[0], E = ev.rows[0], I = inv.rows[0];
  return {
    practices: { total: num(P.total), open: num(P.open), unverified: num(P.unverified), closed: num(P.closed), full: num(P.full), priced: num(P.priced), added30: num(P.added30), noPhone: num(P.no_phone) },
    pending: { total: num(S.total), add: num(S.a), update: num(S.u), report: num(S.r), feature: num(S.f), oldest: (S.oldest as string) ?? null },
    partners: { total: num(SP.total), active: num(SP.active), billedCents: num(SP.billed) },
    leads: { views: num(E.views), requests: num(E.requests), delivered: num(E.delivered), booked: num(E.booked), waiting: num(leads.rows[0]?.waiting), employers: num(leads.rows[0]?.employers) },
    invoices: { unpaid: num(I.n), unpaidCents: num(I.cents), overdue: num(I.late) },
    unreadMail: num(I.mail),
    states: st.rows.map(r => [String(r.state), num(r.n)]),
    failedSignIns24h: num(fails.rows[0]?.n)
  };
}

export type PracticeRow = { id: string; name: string; city: string; state: string | null; status: string; listing: string; priced: boolean; phone: string | null; src: string; gplace: string | null; gplaceAt: string | null; updated: string };
export type PracticeQuery = { q?: string; state?: string; status?: string; listing?: string; page?: number };
export const PAGE_SIZE = 50;

/** Admin practice search: name, city, ZIP, phone or id; filters for state, status and listing type. */
export async function findPractices(f: PracticeQuery): Promise<{ rows: PracticeRow[]; total: number }> {
  const where: string[] = [], args: (string | number)[] = [];
  const q = (f.q || '').trim();
  if (q) {
    const digits = q.replace(/\D/g, '');
    where.push(`(name LIKE ? OR city LIKE ? OR id = ? OR zip = ?${digits.length >= 7 ? ' OR REPLACE(REPLACE(REPLACE(phone, \'-\', \'\'), \'(\', \'\'), \')\', \'\') LIKE ?' : ''})`);
    args.push(`%${q}%`, `%${q}%`, q, q);
    if (digits.length >= 7) args.push(`%${digits}%`);
  }
  if (f.state) { where.push('state = ?'); args.push(f.state.toUpperCase()); }
  if (f.status && ['open', 'unverified', 'closed'].includes(f.status)) { where.push('status = ?'); args.push(f.status); }
  if (f.listing === 'full' || f.listing === 'basic') { where.push('listing = ?'); args.push(f.listing); }
  if (f.listing === 'unpriced') where.push('tiers IS NULL');
  const w = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const page = Math.max(1, f.page || 1);
  const [rows, count] = await db().batch([
    { sql: `SELECT id, name, city, state, status, listing, tiers IS NOT NULL AS priced, phone, src, gplace, gplace_at, updated_at FROM practices ${w}
            ORDER BY updated_at DESC, name LIMIT ? OFFSET ?`, args: [...args, PAGE_SIZE, (page - 1) * PAGE_SIZE] },
    { sql: `SELECT COUNT(*) AS n FROM practices ${w}`, args }
  ], 'read');
  return {
    total: num(count.rows[0]?.n),
    rows: rows.rows.map(r => ({ id: String(r.id), name: String(r.name), city: String(r.city ?? ''), state: (r.state as string) ?? null, status: String(r.status), listing: String(r.listing), priced: !!num(r.priced), phone: (r.phone as string) ?? null, src: String(r.src ?? ''), gplace: (r.gplace as string) ?? null, gplaceAt: (r.gplace_at as string) ?? null, updated: String(r.updated_at) }))
  };
}

export const STATES = ['AL', 'AK', 'AZ', 'AR', 'CA', 'CO', 'CT', 'DE', 'DC', 'FL', 'GA', 'HI', 'ID', 'IL', 'IN', 'IA', 'KS', 'KY', 'LA', 'ME', 'MD', 'MA', 'MI', 'MN', 'MS', 'MO', 'MT', 'NE', 'NV', 'NH', 'NJ', 'NM', 'NY', 'NC', 'ND', 'OH', 'OK', 'OR', 'PA', 'RI', 'SC', 'SD', 'TN', 'TX', 'UT', 'VT', 'VA', 'WA', 'WV', 'WI', 'WY'];

/* ---------- review queue ---------- */
export type QueueRow = {
  id: number; kind: string; practiceId: string | null; name: string; place: string; source: 'research' | 'practice' | 'patient' | 'other';
  fields: string[]; reason: string | null; contact: string | null; createdAt: string; reviewedAt: string | null; result: string | null; hasPrices: boolean;
};
const META = new Set(['role', 'evidence', 'sources', 'name', 'website', 'care_type', 'reason', 'details']);
export const FIELD_LABEL: Record<string, string> = {
  street: 'address', city: 'city', state: 'state', zip: 'ZIP', phone: 'phone', fees: 'prices', joining_fee: 'joining fee', accepting: 'new patients',
  hours: 'hours', family: 'family pricing', doctor: 'clinicians', talk: 'how to reach', disc: 'discounts', ages: 'ages', other: 'other fees'
};
export const sourceOf = (role?: string | null): QueueRow['source'] =>
  /research/i.test(role || '') ? 'research' : /owner|staff/i.test(role || '') ? 'practice' : /patient/i.test(role || '') ? 'patient' : 'other';

export async function reviewQueue(status: string, kind?: string, source?: string): Promise<QueueRow[]> {
  const args: (string | number)[] = [status];
  let where = `s.status = ? AND s.kind != 'feature'`;
  if (kind && ['add', 'update', 'report'].includes(kind)) { where += ' AND s.kind = ?'; args.push(kind); }
  const r = await db().execute({ sql: `SELECT s.id, s.kind, s.practice_id, s.data, s.contact, s.created_at, s.reviewed_at, s.result, p.name AS p_name, p.city AS p_city, p.state AS p_state,
        p.phone AS p_phone, p.web AS p_web, p.tiers AS p_tiers, p.start AS p_start, p.acc AS p_acc, p.hours AS p_hours, p.family AS p_family, p.doc AS p_doc,
        p.talk AS p_talk, p.disc AS p_disc, p.ages AS p_ages, p.other AS p_other, p.lat AS p_lat, p.mode AS p_mode
      FROM submissions s LEFT JOIN practices p ON p.id = s.practice_id WHERE ${where}
      ORDER BY s.created_at ${status === 'pending' ? 'ASC' : 'DESC'}, s.id LIMIT 1000`, args });
  const rows = r.rows.map(x => {
    let d: Record<string, string> = {};
    try { d = JSON.parse(String(x.data)); } catch { /* keep empty */ }
    // Research only fills empty fields on an existing listing, so leave out the ones it would keep.
    const blank = (v: unknown) => v == null || v === '' || v === 'Not posted';
    const cur: Record<string, unknown> = { phone: x.p_phone, website: x.p_web, fees: x.p_tiers, joining_fee: x.p_start, accepting: x.p_acc, hours: x.p_hours, family: x.p_family, doctor: x.p_doc, talk: x.p_talk, disc: x.p_disc, ages: x.p_ages, other: x.p_other };
    const located = x.p_lat != null || x.p_mode === 'virtual';
    const gapsOnly = String(x.kind) === 'update' && x.p_name != null && sourceOf(d.role) === 'research';
    const kept = (k: string) => gapsOnly && (['street', 'city', 'state', 'zip'].includes(k) ? located : k in cur && !blank(cur[k]));
    const fields = Object.keys(d).filter(k => !META.has(k) && d[k] && !EMPTY.test(String(d[k]).trim()) && !kept(k)).map(k => FIELD_LABEL[k] ?? k);
    return {
      id: Number(x.id), kind: String(x.kind), practiceId: (x.practice_id as string) ?? null, name: d.name || (x.p_name as string) || 'Unnamed',
      place: [x.p_city ?? d.city, x.p_state ?? d.state].filter(Boolean).join(', '), source: sourceOf(d.role), fields, reason: d.reason ?? null,
      contact: (x.contact as string) ?? null, createdAt: String(x.created_at), reviewedAt: (x.reviewed_at as string) ?? null, result: (x.result as string) ?? null, hasPrices: !!d.fees
    };
  });
  return source ? rows.filter(x => x.source === source) : rows;
}

/** Where a pending submission sits in the queue, and the ones either side of it. */
export async function queuePosition(id: number) {
  const r = await db().execute(`SELECT id FROM submissions WHERE status = 'pending' AND kind != 'feature' ORDER BY created_at, id`);
  const ids = r.rows.map(x => Number(x.id));
  const i = ids.indexOf(id);
  return { pos: i + 1, total: ids.length, prev: i > 0 ? ids[i - 1] : null, next: i >= 0 && i < ids.length - 1 ? ids[i + 1] : ids.find(x => x !== id) ?? null };
}
