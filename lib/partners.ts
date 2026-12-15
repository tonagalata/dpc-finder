import 'server-only';
import { db } from './db';

/**
 * Partner practices: practice businesses that get patient requests from DPC Finder. What they pay is agreed offline:
 * a flat monthly fee, or a price per request. Neither is shown on the site, and invoices show one total a month.
 * Every listing is shown the same way in search, partner or not; being a partner never changes the order.
 */
export type Account = {
  id: number; name: string; contactName: string | null; contactEmail: string | null; contactPhone: string | null;
  status: 'active' | 'suspended'; billing: Billing; planCents: number; leadCents: number; employerLeadCents: number; notify: boolean;
  notes: string | null; createdAt: string;
};

export type Billing = 'flat' | 'request';

export const monthStart = (d = new Date()) => `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-01 00:00:00`;
export const thisMonth = () => new Date().toISOString().slice(0, 7);
export const lastMonth = () => { const d = new Date(); d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() - 1); return d.toISOString().slice(0, 7); };
export const prevMonth = (m: string) => { const [y, n] = m.split('-').map(Number); return n === 1 ? `${y - 1}-12` : `${y}-${String(n - 1).padStart(2, '0')}`; };
/** [first moment of the month, first moment of the next], as stored in created_at columns. */
export function monthRange(month: string): [string, string] {
  const [y, m] = month.split('-').map(Number);
  const next = m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`;
  return [`${month}-01 00:00:00`, `${next}-01 00:00:00`];
}
export const dollars = (c: number) => '$' + (c / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const rowToAccount = (r: Record<string, unknown>): Account => ({
  id: Number(r.id), name: String(r.name), contactName: (r.contact_name as string) ?? null, contactEmail: (r.contact_email as string) ?? null,
  contactPhone: (r.contact_phone as string) ?? null, status: r.status === 'suspended' ? 'suspended' : 'active', billing: r.billing === 'request' ? 'request' : 'flat',
  planCents: Number(r.plan_cents ?? 0), leadCents: Number(r.lead_cents ?? 0), employerLeadCents: Number(r.employer_lead_cents ?? 0),
  notify: Number(r.notify ?? 1) === 1, notes: (r.notes as string) ?? null, createdAt: String(r.created_at)
});

/** The active partner that runs a listing, if any. Requests for it go straight to them. */
export async function partnerOf(practiceId: string): Promise<Account | null> {
  const r = await db().execute({ sql: `SELECT a.* FROM account_practices ap JOIN accounts a ON a.id = ap.account_id WHERE ap.practice_id = ? AND a.status = 'active'`, args: [practiceId] });
  return r.rows[0] ? rowToAccount(r.rows[0]) : null;
}

/** Where a partner's request alerts and reports go: everyone who can sign in, plus the billing contact. */
export async function recipients(accountId: number): Promise<string[]> {
  const r = await db().execute({ sql: `SELECT email FROM users WHERE account_id = ? AND password_hash IS NOT NULL UNION SELECT contact_email FROM accounts WHERE id = ? AND contact_email IS NOT NULL`, args: [accountId, accountId] });
  return [...new Set(r.rows.map(x => String(x.email).trim().toLowerCase()).filter(e => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)))];
}

/* ---------- accounts ---------- */
export type AccountRow = Account & { practices: number; users: number; newLeads: number; month: { views: number; requests: number; billedCents: number } };

export async function listAccounts(): Promise<AccountRow[]> {
  const [from] = monthRange(thisMonth());
  const r = await db().execute({ sql: `SELECT a.*,
      (SELECT COUNT(*) FROM account_practices WHERE account_id = a.id) AS practices,
      (SELECT COUNT(*) FROM users WHERE account_id = a.id) AS users,
      (SELECT COUNT(*) FROM leads WHERE account_id = a.id AND status = 'new') AS new_leads,
      (SELECT COUNT(*) FROM events e JOIN account_practices ap ON ap.practice_id = e.practice_id WHERE ap.account_id = a.id AND e.type = 'view' AND e.created_at >= ?) AS views,
      (SELECT COUNT(*) FROM leads WHERE account_id = a.id AND created_at >= ?) AS requests,
      CASE WHEN a.billing = 'request' THEN (SELECT COALESCE(SUM(price_cents), 0) FROM leads WHERE account_id = a.id AND billable = 1 AND status != 'invalid' AND created_at >= ?) ELSE 0 END AS billed
    FROM accounts a ORDER BY a.status = 'active' DESC, a.name`, args: [from, from, from] });
  return r.rows.map(x => ({ ...rowToAccount(x), practices: Number(x.practices), users: Number(x.users), newLeads: Number(x.new_leads),
    month: { views: Number(x.views ?? 0), requests: Number(x.requests ?? 0), billedCents: Number(x.billed ?? 0) + Number(x.plan_cents ?? 0) } }));
}
export async function getAccount(id: number): Promise<Account | null> {
  const r = await db().execute({ sql: `SELECT * FROM accounts WHERE id = ?`, args: [id] });
  return r.rows[0] ? rowToAccount(r.rows[0]) : null;
}
export type AccountInput = Omit<Account, 'id' | 'createdAt'> & { id?: number };
export async function saveAccount(a: AccountInput): Promise<number> {
  const vals = [a.name, a.contactName, a.contactEmail, a.contactPhone, a.status, a.billing, a.planCents, a.leadCents, a.employerLeadCents, a.notify ? 1 : 0, a.notes];
  if (a.id) {
    await db().execute({ sql: `UPDATE accounts SET name=?, contact_name=?, contact_email=?, contact_phone=?, status=?, billing=?, plan_cents=?, lead_cents=?, employer_lead_cents=?, notify=?, notes=? WHERE id=?`, args: [...vals, a.id] });
    return a.id;
  }
  const r = await db().execute({ sql: `INSERT INTO accounts (name, contact_name, contact_email, contact_phone, status, billing, plan_cents, lead_cents, employer_lead_cents, notify, notes) VALUES (?,?,?,?,?,?,?,?,?,?,?)`, args: vals });
  return Number(r.lastInsertRowid);
}
export async function setNotify(id: number, on: boolean) {
  await db().execute({ sql: `UPDATE accounts SET notify = ? WHERE id = ?`, args: [on ? 1 : 0, id] });
}
export async function deleteAccount(id: number) {
  await db().batch([
    { sql: 'DELETE FROM sessions WHERE user_id IN (SELECT id FROM users WHERE account_id = ?)', args: [id] },
    { sql: 'DELETE FROM users WHERE account_id = ?', args: [id] },
    { sql: `UPDATE practices SET verified = NULL WHERE id IN (SELECT practice_id FROM account_practices WHERE account_id = ?)`, args: [id] },
    { sql: 'DELETE FROM account_practices WHERE account_id = ?', args: [id] },
    { sql: 'DELETE FROM accounts WHERE id = ?', args: [id] }
  ], 'write');
}

/* ---------- listings ---------- */
export async function accountPractices(id: number): Promise<{ id: string; name: string; addr: string; status: string }[]> {
  const r = await db().execute({ sql: `SELECT p.id, p.name, p.addr, p.status FROM account_practices ap JOIN practices p ON p.id = ap.practice_id WHERE ap.account_id = ? ORDER BY p.name`, args: [id] });
  return r.rows.map(x => ({ id: String(x.id), name: String(x.name), addr: String(x.addr ?? ''), status: String(x.status) }));
}
export async function ownsPractice(accountId: number, practiceId: string): Promise<boolean> {
  const r = await db().execute({ sql: `SELECT 1 FROM account_practices WHERE account_id = ? AND practice_id = ?`, args: [accountId, practiceId] });
  return r.rows.length > 0;
}
/** Links a listing to a partner. The practice has confirmed it runs it, so the listing shows as Verified. */
export async function linkPractice(accountId: number, practiceId: string): Promise<string | null> {
  const taken = await db().execute({ sql: `SELECT a.name FROM account_practices ap JOIN accounts a ON a.id = ap.account_id WHERE ap.practice_id = ?`, args: [practiceId] });
  if (taken.rows.length) return `That listing is already run by ${taken.rows[0].name}.`;
  await db().batch([
    { sql: `INSERT INTO account_practices (account_id, practice_id) VALUES (?, ?)`, args: [accountId, practiceId] },
    { sql: `UPDATE practices SET verified = COALESCE(verified, date('now')) WHERE id = ?`, args: [practiceId] }
  ], 'write');
  return null;
}
export async function unlinkPractice(accountId: number, practiceId: string) {
  await db().batch([
    { sql: `DELETE FROM account_practices WHERE account_id = ? AND practice_id = ?`, args: [accountId, practiceId] },
    { sql: `UPDATE practices SET verified = NULL WHERE id = ?`, args: [practiceId] }
  ], 'write');
}
export async function searchPractices(q: string) {
  const like = `%${q.replace(/[%_]/g, '')}%`;
  const r = await db().execute({ sql: `SELECT p.id, p.name, p.addr, p.status, (SELECT a.name FROM account_practices ap JOIN accounts a ON a.id = ap.account_id WHERE ap.practice_id = p.id) AS partner
    FROM practices p WHERE p.name LIKE ? OR p.id = ? OR p.addr LIKE ? ORDER BY p.name LIMIT 15`, args: [like, q, like] });
  return r.rows.map(x => ({ id: String(x.id), name: String(x.name), addr: String(x.addr ?? ''), status: String(x.status), partner: (x.partner as string) ?? null }));
}

/** What a partner can change on its own listing, straight away: the extras and whether it's taking new patients. */
export type ListingExtras = {
  acc: boolean | null; note: string | null; photos: string[]; video: string | null; services: string[]; prices: [string, string][]; booking: string | null;
};
export async function saveListingExtras(practiceId: string, x: ListingExtras) {
  const j = (v: unknown[]) => (v.length ? JSON.stringify(v) : null);
  await db().execute({ sql: `UPDATE practices SET acc = ?, note = ?, photos = ?, video = ?, services = ?, prices = ?, booking = ?, updated_at = datetime('now') WHERE id = ?`,
    args: [x.acc == null ? null : x.acc ? 1 : 0, x.note, j(x.photos), x.video, j(x.services), j(x.prices), x.booking, practiceId] });
}

/* ---------- requests to become a partner ---------- */
export type ListingMatch = { id: string; name: string; addr: string; status: string; partner: string | null };
const STOP = /\b(the|and|of|at|llc|pllc|pc|inc|md|do|dpc|direct|primary|care|family|medicine|medical|clinic|health|practice|center|wellness)\b/g;

/** Listings that look like the practice named in a request: same phone, or a similar name in the same state or ZIP. */
export async function matchListings(d: { name?: string; state?: string; zip?: string; phone?: string; city?: string }): Promise<ListingMatch[]> {
  const phone = String(d.phone || '').replace(/\D/g, '').replace(/^1(?=\d{10}$)/, '');
  const words = String(d.name || '').toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(STOP, ' ').split(/\s+/).filter(w => w.length > 2).slice(0, 3);
  const state = String(d.state || '').trim().toUpperCase().slice(0, 2);
  const zip = String(d.zip || '').replace(/\D/g, '').slice(0, 5);
  const ors: string[] = []; const args: (string | number)[] = [];
  if (phone.length === 10) { ors.push(`replace(replace(replace(replace(p.phone,'-',''),' ',''),'(',''),')','') = ?`); args.push(phone); }
  if (words.length) {
    ors.push(`(${words.map(() => 'lower(p.name) LIKE ?').join(' AND ')}${state || zip ? ' AND (p.state = ? OR p.zip = ?)' : ''})`);
    args.push(...words.map(w => `%${w}%`)); if (state || zip) args.push(state, zip);
  }
  if (!ors.length) return [];
  const r = await db().execute({ sql: `SELECT p.id, p.name, p.addr, p.status,
      (SELECT a.name FROM account_practices ap JOIN accounts a ON a.id = ap.account_id WHERE ap.practice_id = p.id) AS partner
    FROM practices p WHERE ${ors.join(' OR ')} ORDER BY p.status = 'closed', p.name LIMIT 5`, args });
  return r.rows.map(x => ({ id: String(x.id), name: String(x.name), addr: String(x.addr ?? ''), status: String(x.status), partner: (x.partner as string) ?? null }));
}

export async function pendingPartnerRequests() {
  const r = await db().execute(`SELECT * FROM submissions WHERE kind = 'feature' AND status = 'pending' ORDER BY created_at ASC LIMIT 100`);
  return r.rows.map(x => {
    let data: Record<string, string> = {};
    try { data = JSON.parse(String(x.data)); } catch { /* keep empty */ }
    return { id: Number(x.id), practiceId: (x.practice_id as string) ?? null, data, contact: (x.contact as string) ?? null, createdAt: String(x.created_at) };
  });
}
