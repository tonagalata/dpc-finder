import 'server-only';
import { createHash } from 'node:crypto';
import { db } from './db';

export type EventType = 'impression' | 'click' | 'call' | 'website' | 'directions' | 'lead';
export const EVENT_TYPES: EventType[] = ['impression', 'click', 'call', 'website', 'directions', 'lead'];

export type Account = {
  id: number; name: string; contactName: string | null; contactEmail: string | null; contactPhone: string | null;
  status: 'active' | 'paused' | 'suspended'; cpcCents: number; budgetCents: number; reachMiles: number;
  tagline: string | null; notes: string | null; createdAt: string;
};
export type MonthStats = { impressions: number; clicks: number; spendCents: number; calls: number; websites: number; directions: number; leads: number };
export type Lead = { id: number; practiceId: string; practiceName: string | null; name: string; email: string | null; phone: string | null; message: string | null; status: 'new' | 'contacted' | 'closed'; createdAt: string };

export const monthStart = (d = new Date()) => `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-01 00:00:00`;
export const thisMonth = () => new Date().toISOString().slice(0, 7);
export const dollars = (c: number) => '$' + (c / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const rowToAccount = (r: Record<string, unknown>): Account => ({
  id: Number(r.id), name: String(r.name), contactName: (r.contact_name as string) ?? null, contactEmail: (r.contact_email as string) ?? null,
  contactPhone: (r.contact_phone as string) ?? null, status: String(r.status) as Account['status'], cpcCents: Number(r.cpc_cents),
  budgetCents: Number(r.budget_cents), reachMiles: Number(r.reach_miles), tagline: (r.tagline as string) ?? null, notes: (r.notes as string) ?? null,
  createdAt: String(r.created_at)
});

/* ---------- visitors ---------- */
const BOT = /bot|crawl|spider|slurp|headless|lighthouse|preview|facebookexternalhit|curl|wget|python|httpclient|axios|node-fetch|monitor/i;
export function visitorOf(req: Request): { visitor: string; bot: boolean } {
  const ip = (req.headers.get('x-nf-client-connection-ip') || req.headers.get('x-forwarded-for') || '').split(',')[0].trim();
  const ua = req.headers.get('user-agent') || '';
  const day = new Date().toISOString().slice(0, 10);
  const visitor = createHash('sha256').update(`${ip}|${ua}|${day}|${process.env.ADMIN_PASSWORD || 'dpc'}`).digest('hex').slice(0, 24);
  return { visitor, bot: !ua || BOT.test(ua) };
}

/* ---------- which listings are sponsored right now ---------- */
/** Practice id -> sponsor info, for active accounts that haven't used up this month's budget. */
export async function liveSponsors(practiceIds: string[]): Promise<Map<string, { accountId: number; tagline: string | null; reach: number }>> {
  const out = new Map<string, { accountId: number; tagline: string | null; reach: number }>();
  if (!practiceIds.length) return out;
  const r = await db().execute({
    sql: `SELECT ap.practice_id, a.id, a.tagline, a.reach_miles, a.budget_cents, a.cpc_cents,
            COALESCE((SELECT SUM(cost_cents) FROM events e WHERE e.account_id = a.id AND e.created_at >= ?), 0) AS spent
          FROM account_practices ap JOIN accounts a ON a.id = ap.account_id
          WHERE a.status = 'active' AND ap.practice_id IN (${practiceIds.map(() => '?').join(',')})`,
    args: [monthStart(), ...practiceIds]
  });
  for (const x of r.rows) {
    if (Number(x.spent) + Number(x.cpc_cents) > Number(x.budget_cents)) continue;
    out.set(String(x.practice_id), { accountId: Number(x.id), tagline: (x.tagline as string) ?? null, reach: Number(x.reach_miles) });
  }
  return out;
}

/* ---------- recording events ---------- */
/**
 * Records events on sponsored listings. A click is billable when the account is active, the visitor
 * hasn't had a billable click on that listing in the last 24 hours, it isn't a bot, and the charge
 * fits within this month's budget. Impressions are counted once per visitor per listing per day.
 */
export async function recordEvents(events: { type: EventType; practiceId: string }[], visitor: string, bot: boolean) {
  if (bot || !events.length) return;
  const sponsors = await liveSponsorsAny(events.map(e => e.practiceId));
  for (const e of events.slice(0, 40)) {
    const s = sponsors.get(e.practiceId); if (!s) continue;
    if (e.type === 'impression' || e.type === 'click') {
      const window = e.type === 'impression' ? "datetime('now', '-1 day')" : "datetime('now', '-1 day')";
      const dup = await db().execute({ sql: `SELECT 1 FROM events WHERE practice_id = ? AND visitor = ? AND type = ? AND created_at > ${window} LIMIT 1`, args: [e.practiceId, visitor, e.type] });
      if (dup.rows.length) continue;
    }
    let billable = 0, cost = 0;
    if (e.type === 'click' && s.status === 'active' && s.spent + s.cpc <= s.budget) { billable = 1; cost = s.cpc; s.spent += cost; }
    await db().execute({ sql: `INSERT INTO events (account_id, practice_id, type, billable, cost_cents, visitor) VALUES (?, ?, ?, ?, ?, ?)`, args: [s.accountId, e.practiceId, e.type, billable, cost, visitor] });
  }
}
async function liveSponsorsAny(ids: string[]) {
  const out = new Map<string, { accountId: number; status: string; cpc: number; budget: number; spent: number }>();
  const uniq = [...new Set(ids)].slice(0, 40); if (!uniq.length) return out;
  const r = await db().execute({
    sql: `SELECT ap.practice_id, a.id, a.status, a.cpc_cents, a.budget_cents,
            COALESCE((SELECT SUM(cost_cents) FROM events e WHERE e.account_id = a.id AND e.created_at >= ?), 0) AS spent
          FROM account_practices ap JOIN accounts a ON a.id = ap.account_id WHERE ap.practice_id IN (${uniq.map(() => '?').join(',')})`,
    args: [monthStart(), ...uniq]
  });
  for (const x of r.rows) out.set(String(x.practice_id), { accountId: Number(x.id), status: String(x.status), cpc: Number(x.cpc_cents), budget: Number(x.budget_cents), spent: Number(x.spent) });
  return out;
}

/* ---------- leads ---------- */
export async function sponsorOf(practiceId: string): Promise<number | null> {
  const r = await db().execute({ sql: `SELECT a.id FROM account_practices ap JOIN accounts a ON a.id = ap.account_id WHERE ap.practice_id = ? AND a.status != 'suspended'`, args: [practiceId] });
  return r.rows[0] ? Number(r.rows[0].id) : null;
}
export async function addLead(accountId: number, practiceId: string, l: { name: string; email: string | null; phone: string | null; message: string | null }, visitor: string) {
  await db().batch([
    { sql: `INSERT INTO leads (account_id, practice_id, name, email, phone, message, visitor) VALUES (?, ?, ?, ?, ?, ?, ?)`, args: [accountId, practiceId, l.name, l.email, l.phone, l.message, visitor] },
    { sql: `INSERT INTO events (account_id, practice_id, type, visitor) VALUES (?, ?, 'lead', ?)`, args: [accountId, practiceId, visitor] }
  ], 'write');
}
export async function recentLeadsFrom(visitor: string) {
  const r = await db().execute({ sql: `SELECT COUNT(*) AS c FROM leads WHERE visitor = ? AND created_at > datetime('now', '-1 hour')`, args: [visitor] });
  return Number(r.rows[0]?.c ?? 0);
}
export async function listLeads(accountId: number, limit = 200): Promise<Lead[]> {
  const r = await db().execute({ sql: `SELECT l.*, p.name AS practice_name FROM leads l LEFT JOIN practices p ON p.id = l.practice_id WHERE l.account_id = ? ORDER BY l.created_at DESC LIMIT ?`, args: [accountId, limit] });
  return r.rows.map(x => ({ id: Number(x.id), practiceId: String(x.practice_id), practiceName: (x.practice_name as string) ?? null, name: String(x.name), email: (x.email as string) ?? null, phone: (x.phone as string) ?? null, message: (x.message as string) ?? null, status: String(x.status) as Lead['status'], createdAt: String(x.created_at) }));
}
export async function setLeadStatus(accountId: number, leadId: number, status: Lead['status']) {
  await db().execute({ sql: `UPDATE leads SET status = ? WHERE id = ? AND account_id = ?`, args: [status, leadId, accountId] });
}

/* ---------- accounts ---------- */
export async function listAccounts(): Promise<(Account & { month: MonthStats; practices: number; users: number; newLeads: number })[]> {
  const r = await db().execute({ sql: `SELECT a.*,
      (SELECT COUNT(*) FROM account_practices WHERE account_id = a.id) AS practices,
      (SELECT COUNT(*) FROM users WHERE account_id = a.id) AS users,
      (SELECT COUNT(*) FROM leads WHERE account_id = a.id AND status = 'new') AS new_leads
    FROM accounts a ORDER BY a.status = 'active' DESC, a.name`, args: [] });
  const stats = await monthStatsAll(monthStart());
  return r.rows.map(x => ({ ...rowToAccount(x), practices: Number(x.practices), users: Number(x.users), newLeads: Number(x.new_leads), month: stats.get(Number(x.id)) ?? emptyStats() }));
}
export async function getAccount(id: number): Promise<Account | null> {
  const r = await db().execute({ sql: `SELECT * FROM accounts WHERE id = ?`, args: [id] });
  return r.rows[0] ? rowToAccount(r.rows[0]) : null;
}
export async function saveAccount(a: Omit<Account, 'id' | 'createdAt'> & { id?: number }): Promise<number> {
  if (a.id) {
    await db().execute({ sql: `UPDATE accounts SET name=?, contact_name=?, contact_email=?, contact_phone=?, status=?, cpc_cents=?, budget_cents=?, reach_miles=?, tagline=?, notes=? WHERE id=?`,
      args: [a.name, a.contactName, a.contactEmail, a.contactPhone, a.status, a.cpcCents, a.budgetCents, a.reachMiles, a.tagline, a.notes, a.id] });
    return a.id;
  }
  const r = await db().execute({ sql: `INSERT INTO accounts (name, contact_name, contact_email, contact_phone, status, cpc_cents, budget_cents, reach_miles, tagline, notes) VALUES (?,?,?,?,?,?,?,?,?,?)`,
    args: [a.name, a.contactName, a.contactEmail, a.contactPhone, a.status, a.cpcCents, a.budgetCents, a.reachMiles, a.tagline, a.notes] });
  return Number(r.lastInsertRowid);
}
export async function updateAccountSelf(id: number, patch: { status?: 'active' | 'paused'; tagline?: string | null; budgetCents?: number }) {
  const a = await getAccount(id); if (!a) return;
  if (a.status === 'suspended' && patch.status) delete patch.status; // only the admin can lift a suspension
  await db().execute({ sql: `UPDATE accounts SET status = ?, tagline = ?, budget_cents = ? WHERE id = ?`,
    args: [patch.status ?? a.status, patch.tagline !== undefined ? patch.tagline : a.tagline, patch.budgetCents ?? a.budgetCents, id] });
}
export async function deleteAccount(id: number) {
  await db().batch([
    { sql: 'DELETE FROM sessions WHERE user_id IN (SELECT id FROM users WHERE account_id = ?)', args: [id] },
    { sql: 'DELETE FROM users WHERE account_id = ?', args: [id] },
    { sql: 'DELETE FROM account_practices WHERE account_id = ?', args: [id] },
    { sql: 'DELETE FROM accounts WHERE id = ?', args: [id] }
  ], 'write');
}

export async function accountPractices(id: number): Promise<{ id: string; name: string; addr: string; status: string }[]> {
  const r = await db().execute({ sql: `SELECT p.id, p.name, p.addr, p.status FROM account_practices ap JOIN practices p ON p.id = ap.practice_id WHERE ap.account_id = ? ORDER BY p.name`, args: [id] });
  return r.rows.map(x => ({ id: String(x.id), name: String(x.name), addr: String(x.addr ?? ''), status: String(x.status) }));
}
export async function linkPractice(accountId: number, practiceId: string): Promise<string | null> {
  const taken = await db().execute({ sql: `SELECT a.name FROM account_practices ap JOIN accounts a ON a.id = ap.account_id WHERE ap.practice_id = ?`, args: [practiceId] });
  if (taken.rows.length) return `That listing is already sponsored by ${taken.rows[0].name}.`;
  await db().execute({ sql: `INSERT INTO account_practices (account_id, practice_id) VALUES (?, ?)`, args: [accountId, practiceId] });
  return null;
}
export async function unlinkPractice(accountId: number, practiceId: string) {
  await db().execute({ sql: `DELETE FROM account_practices WHERE account_id = ? AND practice_id = ?`, args: [accountId, practiceId] });
}
export async function searchPractices(q: string) {
  const like = `%${q.replace(/[%_]/g, '')}%`;
  const r = await db().execute({ sql: `SELECT p.id, p.name, p.addr, p.status, (SELECT a.name FROM account_practices ap JOIN accounts a ON a.id = ap.account_id WHERE ap.practice_id = p.id) AS sponsor
    FROM practices p WHERE p.name LIKE ? OR p.id = ? OR p.addr LIKE ? ORDER BY p.name LIMIT 15`, args: [like, q, like] });
  return r.rows.map(x => ({ id: String(x.id), name: String(x.name), addr: String(x.addr ?? ''), status: String(x.status), sponsor: (x.sponsor as string) ?? null }));
}

/* ---------- stats ---------- */
const emptyStats = (): MonthStats => ({ impressions: 0, clicks: 0, spendCents: 0, calls: 0, websites: 0, directions: 0, leads: 0 });
const STAT_SQL = `SUM(type='impression') AS impressions, SUM(type='click' AND billable=1) AS clicks, SUM(cost_cents) AS spend,
  SUM(type='call') AS calls, SUM(type='website') AS websites, SUM(type='directions') AS directions, SUM(type='lead') AS leads`;
const toStats = (x: Record<string, unknown>): MonthStats => ({ impressions: Number(x.impressions ?? 0), clicks: Number(x.clicks ?? 0), spendCents: Number(x.spend ?? 0), calls: Number(x.calls ?? 0), websites: Number(x.websites ?? 0), directions: Number(x.directions ?? 0), leads: Number(x.leads ?? 0) });

async function monthStatsAll(from: string) {
  const r = await db().execute({ sql: `SELECT account_id, ${STAT_SQL} FROM events WHERE created_at >= ? GROUP BY account_id`, args: [from] });
  return new Map(r.rows.map(x => [Number(x.account_id), toStats(x)]));
}
export async function statsBetween(accountId: number, from: string, to: string): Promise<MonthStats> {
  const r = await db().execute({ sql: `SELECT ${STAT_SQL} FROM events WHERE account_id = ? AND created_at >= ? AND created_at < ?`, args: [accountId, from, to] });
  return r.rows[0] ? toStats(r.rows[0]) : emptyStats();
}
export async function monthStats(accountId: number, month = thisMonth()) {
  const [y, m] = month.split('-').map(Number);
  const next = m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`;
  return statsBetween(accountId, `${month}-01 00:00:00`, `${next}-01 00:00:00`);
}
/** Last `days` days, oldest first: date, impressions, billable clicks, lead actions. */
export async function dailySeries(accountId: number, days = 30) {
  const r = await db().execute({ sql: `SELECT substr(created_at, 1, 10) AS d, SUM(type='impression') AS i, SUM(type='click' AND billable=1) AS c, SUM(type IN ('call','website','directions','lead')) AS l
      FROM events WHERE account_id = ? AND created_at >= datetime('now', ?) GROUP BY d`, args: [accountId, `-${days - 1} days`] });
  const by = new Map(r.rows.map(x => [String(x.d), { i: Number(x.i), c: Number(x.c), l: Number(x.l) }]));
  const out: { d: string; i: number; c: number; l: number }[] = [];
  for (let k = days - 1; k >= 0; k--) {
    const d = new Date(Date.now() - k * 864e5).toISOString().slice(0, 10);
    out.push({ d, ...(by.get(d) ?? { i: 0, c: 0, l: 0 }) });
  }
  return out;
}

/** Removes the charge for clicks you decide not to bill (e.g. suspected click fraud) in a date range. */
export async function voidClicks(accountId: number, from: string, to: string) {
  const r = await db().execute({ sql: `UPDATE events SET billable = 0, cost_cents = 0 WHERE account_id = ? AND type = 'click' AND billable = 1 AND created_at >= ? AND created_at < ?`, args: [accountId, from, to] });
  return r.rowsAffected;
}

/* ---------- requests to be featured ---------- */
export type ListingMatch = { id: string; name: string; addr: string; status: string; sponsor: string | null };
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
      (SELECT a.name FROM account_practices ap JOIN accounts a ON a.id = ap.account_id WHERE ap.practice_id = p.id) AS sponsor
    FROM practices p WHERE ${ors.join(' OR ')} ORDER BY p.status = 'closed', p.name LIMIT 5`, args });
  return r.rows.map(x => ({ id: String(x.id), name: String(x.name), addr: String(x.addr ?? ''), status: String(x.status), sponsor: (x.sponsor as string) ?? null }));
}

export async function pendingFeatureRequests() {
  const r = await db().execute(`SELECT * FROM submissions WHERE kind = 'feature' AND status = 'pending' ORDER BY created_at ASC LIMIT 100`);
  return r.rows.map(x => {
    let data: Record<string, string> = {};
    try { data = JSON.parse(String(x.data)); } catch { /* keep empty */ }
    return { id: Number(x.id), practiceId: (x.practice_id as string) ?? null, data, contact: (x.contact as string) ?? null, createdAt: String(x.created_at) };
  });
}
