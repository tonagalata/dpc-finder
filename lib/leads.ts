import 'server-only';
import { createHash } from 'node:crypto';
import { db, getPractice } from './db';
import { miles as distance, tierFor } from './format';
import { zipLookup } from './geo';
import { notify, notifyAdminOf, sendEmail } from './email';
import { monthRange, partnerOf, prevMonth, recipients, getAccount, accountPractices, type Account } from './partners';
import { COVERED, EMP_BUDGET, EMP_CURRENT, EMP_TIMING, EMPLOYEES, KINDS, STATUSES, summary, type LeadKind, type LeadStatus } from './screening';

export const SITE = process.env.SITE_URL || 'https://dpcfinder.org';
const monthName = (m: string) => new Date(m + '-01T00:00:00Z').toLocaleString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' });

/* ---------- visitors ---------- */
const BOT = /bot|crawl|spider|slurp|headless|lighthouse|preview|facebookexternalhit|curl|wget|python|httpclient|axios|node-fetch|monitor/i;
/** A hash that identifies a visitor for one day, to count people rather than clicks. No IP address is stored. */
export function visitorOf(req: Request): { visitor: string; bot: boolean } {
  const ip = (req.headers.get('x-nf-client-connection-ip') || req.headers.get('x-forwarded-for') || '').split(',')[0].trim();
  const ua = req.headers.get('user-agent') || '';
  const day = new Date().toISOString().slice(0, 10);
  const visitor = createHash('sha256').update(`${ip}|${ua}|${day}|${process.env.ADMIN_PASSWORD || 'dpc'}`).digest('hex').slice(0, 24);
  return { visitor, bot: !ua || BOT.test(ua) };
}

/* ---------- listing activity ---------- */
export type EventType = 'view' | 'call' | 'website' | 'directions' | 'booking';
export const EVENT_TYPES: EventType[] = ['view', 'call', 'website', 'directions', 'booking'];

/** Counts what visitors do on a listing: each person once a day per listing and action. Bots aren't counted. */
export async function recordEvents(events: { type: EventType; practiceId: string }[], visitor: string, bot: boolean) {
  if (bot || !events.length) return;
  const uniq = [...new Map(events.map(e => [`${e.type}|${e.practiceId}`, e])).values()].slice(0, 20);
  await db().batch(uniq.map(e => ({
    sql: `INSERT INTO events (practice_id, type, visitor) SELECT ?, ?, ?
          WHERE EXISTS (SELECT 1 FROM practices WHERE id = ?)
            AND NOT EXISTS (SELECT 1 FROM events WHERE practice_id = ? AND visitor = ? AND type = ? AND created_at > datetime('now', '-1 day'))`,
    args: [e.practiceId, e.type, visitor, e.practiceId, e.practiceId, visitor, e.type]
  })), 'write');
}

/* ---------- patient requests ---------- */
export type Lead = {
  id: number; practiceId: string; practiceName: string | null; accountId: number | null; kind: LeadKind; name: string; email: string | null; phone: string | null;
  zip: string | null; household: string | null; people: number | null; age: number | null; budget: string | null; coverage: string | null; timing: string | null;
  times: string | null; miles: number | null; quoted: number | null; message: string | null; employerId: number | null; company: string | null;
  status: LeadStatus; priceCents: number; billable: boolean; forwardedTo: string | null; forwardedAt: string | null; createdAt: string;
};
const S = (v: unknown) => (v == null || v === '' ? null : String(v));
const N = (v: unknown) => (v == null || v === '' ? null : Number(v));
const rowToLead = (x: Record<string, unknown>): Lead => ({
  id: Number(x.id), practiceId: String(x.practice_id), practiceName: S(x.practice_name), accountId: N(x.account_id), kind: (String(x.kind) in KINDS ? x.kind : 'info') as LeadKind,
  name: String(x.name), email: S(x.email), phone: S(x.phone), zip: S(x.zip), household: S(x.household), people: N(x.people), age: N(x.age), budget: S(x.budget),
  coverage: S(x.coverage), timing: S(x.timing), times: S(x.times), miles: N(x.miles), quoted: N(x.quoted), message: S(x.message), employerId: N(x.employer_id),
  company: S(x.company), status: (String(x.status) in STATUSES ? x.status : 'new') as LeadStatus, priceCents: Number(x.price_cents ?? 0), billable: Number(x.billable) === 1,
  forwardedTo: S(x.forwarded_to), forwardedAt: S(x.forwarded_at), createdAt: String(x.created_at)
});
const LEAD_SELECT = `SELECT l.*, p.name AS practice_name, er.company AS company FROM leads l LEFT JOIN practices p ON p.id = l.practice_id LEFT JOIN employer_requests er ON er.id = l.employer_id`;

export type LeadInput = {
  practiceId: string; kind: 'info' | 'call' | 'waitlist'; name: string; email: string | null; phone: string | null; zip: string | null;
  household: string | null; people: number | null; age: number | null; budget: string | null; coverage: string | null; timing: string | null;
  times: string | null; message: string | null;
};

/**
 * Saves a patient's request. If a partner runs the listing it goes straight to them (priced only for partners billed
 * per request, and never for waitlist sign-ups); otherwise it waits in the admin's Leads page to be passed on.
 */
export async function addLead(input: LeadInput, visitor: string): Promise<{ error: string } | { booking: string | null; practice: string }> {
  const p = await getPractice(input.practiceId);
  if (!p || p.status === 'closed') return { error: 'This practice isn’t taking requests.' };
  const dup = await db().execute({ sql: `SELECT 1 FROM leads WHERE practice_id = ? AND visitor = ? AND created_at > datetime('now', '-1 day') LIMIT 1`, args: [p.id, visitor] });
  if (dup.rows.length) return { error: `You already sent ${p.name} a request today. They’ll be in touch.` };
  const tier = input.age != null ? tierFor(p, input.age) : undefined;
  let miles: number | null = null;
  if (input.zip && p.mode !== 'virtual' && p.lat != null && p.lng != null) {
    try { const z = await zipLookup(input.zip); if (z) miles = Math.round(distance([z.lat, z.lng], [p.lat, p.lng]) * 10) / 10; } catch { /* distance is a nice-to-have */ }
  }
  const partner = await partnerOf(p.id);
  const price = partner?.billing === 'request' && input.kind !== 'waitlist' ? partner.leadCents : 0;
  const r = await db().execute({
    sql: `INSERT INTO leads (practice_id, account_id, kind, name, email, phone, zip, household, people, age, budget, coverage, timing, times, miles, quoted, message, price_cents, billable, visitor)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    args: [p.id, partner?.id ?? null, input.kind, input.name, input.email, input.phone, input.zip, input.household, input.people, input.age, input.budget,
      input.coverage, input.timing, input.times, miles, tier ? tier[2] : null, input.message, price, price > 0 ? 1 : 0, visitor]
  });
  const lead = (await getLead(Number(r.lastInsertRowid)))!;
  // The request is saved either way; an alert that fails to send still leaves it in the dashboard.
  try {
    if (partner) { if (partner.notify) await alertPartner(partner, lead); }
    else {
      const a = alertText(lead, p.name);
      await notifyAdminOf(`Request for an unclaimed listing: ${p.name}`, `${a.text}\n\nPass it on from ${SITE}/admin/leads`);
    }
  } catch { /* see above */ }
  return { booking: input.kind === 'call' && partner ? p.booking : null, practice: p.name };
}

export async function getLead(id: number): Promise<Lead | null> {
  const r = await db().execute({ sql: `${LEAD_SELECT} WHERE l.id = ?`, args: [id] });
  return r.rows[0] ? rowToLead(r.rows[0]) : null;
}
export async function recentLeadsFrom(visitor: string) {
  const r = await db().execute({ sql: `SELECT COUNT(*) AS c FROM leads WHERE visitor = ? AND created_at > datetime('now', '-1 hour')`, args: [visitor] });
  return Number(r.rows[0]?.c ?? 0);
}

export type LeadQuery = { accountId?: number; unclaimed?: boolean; kind?: string; status?: string; month?: string; limit?: number };
export async function listLeads(q: LeadQuery): Promise<Lead[]> {
  const where: string[] = [], args: (string | number)[] = [];
  if (q.accountId) { where.push('l.account_id = ?'); args.push(q.accountId); }
  if (q.unclaimed) where.push(`l.account_id IS NULL`);
  if (q.kind && q.kind in KINDS) { where.push('l.kind = ?'); args.push(q.kind); }
  if (q.status && q.status in STATUSES) { where.push('l.status = ?'); args.push(q.status); }
  if (q.month && /^\d{4}-\d{2}$/.test(q.month)) { const [a, b] = monthRange(q.month); where.push('l.created_at >= ? AND l.created_at < ?'); args.push(a, b); }
  const r = await db().execute({ sql: `${LEAD_SELECT} ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY l.created_at DESC, l.id DESC LIMIT ?`, args: [...args, q.limit ?? 300] });
  return r.rows.map(rowToLead);
}
export async function setLeadStatus(accountId: number, leadId: number, status: LeadStatus) {
  await db().execute({ sql: `UPDATE leads SET status = ?, updated_at = datetime('now') WHERE id = ? AND account_id = ?`, args: [status, leadId, accountId] });
}
/** Admin: bill a request or not (a duplicate, or one the practice showed was fake). */
export async function setBillable(leadId: number, on: boolean) {
  await db().execute({ sql: `UPDATE leads SET billable = ?, updated_at = datetime('now') WHERE id = ? AND account_id IS NOT NULL AND price_cents > 0`, args: [on ? 1 : 0, leadId] });
}

/* ---------- alerts ---------- */
function contactBlock(l: Lead) {
  return [`Name: ${l.name}`, l.email && `Email: ${l.email}`, l.phone && `Phone: ${l.phone}`, l.times && `Best times to call: ${l.times}`, l.message && `\nMessage:\n${l.message}`].filter(Boolean).join('\n');
}
export function alertText(l: Lead, practiceName: string) {
  const what = l.kind === 'call' ? 'a free intro call' : l.kind === 'waitlist' ? 'a spot on your waitlist' : l.kind === 'employer' ? 'a DPC benefit for their staff' : 'more information';
  const facts = l.kind === 'employer' ? [] : summary(l);
  const subject = `${KINDS[l.kind]}${l.kind === 'employer' && l.company ? ` from ${l.company}` : ''}${facts.length ? `: ${facts.slice(0, 2).join(', ')}` : ''}`;
  const text = `${l.kind === 'employer' ? l.company ?? l.name : l.name} asked ${practiceName} for ${what} through DPC Finder.\n\n${facts.map(f => `• ${f}`).join('\n')}${facts.length ? '\n\n' : ''}${contactBlock(l)}`;
  return { subject, text };
}
async function alertPartner(a: Account, l: Lead) {
  const to = await recipients(a.id);
  if (!to.length) return;
  const { subject, text } = alertText(l, l.practiceName ?? a.name);
  await notify({ to, subject, tag: 'lead', replyTo: l.email,
    text: `${text}\n\n${l.email ? 'Reply to this email to answer them directly. ' : ''}See all your requests, and mark this one “Intro call booked” or “Joined” so it shows in your monthly report: ${SITE}/clinic/requests\n\nMost people contact two or three practices. The first to call back usually gets the patient.` });
}

/** Admin: the email that passes an unclaimed listing's request on to the practice. */
export function forwardDraft(l: Lead, practiceName: string) {
  const { text } = alertText(l, practiceName);
  return `Hi,\n\n${text}\n\nThey found you on DPC Finder (${SITE}), a directory of direct primary care practices. Would you like requests like this sent straight to you, with a monthly report of how many people viewed and contacted your practice? Just reply to this email.\n\nThanks,\nDPC Finder`;
}
export async function forwardLead(leadId: number, to: string, text: string): Promise<string | null> {
  const l = await getLead(leadId);
  if (!l) return 'That request no longer exists.';
  const sent = await sendEmail({ mailbox: 'hello', to, subject: `${l.kind === 'call' ? 'Intro call request' : 'A patient asked about'} ${l.practiceName ?? 'your practice'}`, text });
  if (sent.error) return sent.error;
  await db().execute({ sql: `UPDATE leads SET forwarded_to = ?, forwarded_at = datetime('now'), status = CASE WHEN status = 'new' THEN 'contacted' ELSE status END WHERE id = ?`, args: [to, leadId] });
  return null;
}

/* ---------- monthly reports ---------- */
export type Report = {
  views: number; calls: number; websites: number; directions: number; bookings: number;
  requests: number; intro: number; info: number; waitlist: number; employer: number; booked: number; joined: number; billed: number; billedCents: number;
};
const emptyReport = (): Report => ({ views: 0, calls: 0, websites: 0, directions: 0, bookings: 0, requests: 0, intro: 0, info: 0, waitlist: 0, employer: 0, booked: 0, joined: 0, billed: 0, billedCents: 0 });

/** Activity on some listings between two times. Billing counts only requests delivered to `accountId`. */
export async function reportFor(practiceIds: string[], accountId: number | null, from: string, to: string): Promise<Report> {
  const out = emptyReport();
  if (!practiceIds.length) return out;
  const ids = practiceIds.map(() => '?').join(',');
  const [ev, ld, bill] = await db().batch([
    { sql: `SELECT type, COUNT(*) AS n FROM events WHERE practice_id IN (${ids}) AND created_at >= ? AND created_at < ? GROUP BY type`, args: [...practiceIds, from, to] },
    { sql: `SELECT kind, status, COUNT(*) AS n FROM leads WHERE practice_id IN (${ids}) AND created_at >= ? AND created_at < ? AND status != 'invalid' GROUP BY kind, status`, args: [...practiceIds, from, to] },
    { sql: `SELECT COUNT(*) AS n, COALESCE(SUM(price_cents), 0) AS c FROM leads WHERE account_id = ? AND billable = 1 AND status != 'invalid' AND created_at >= ? AND created_at < ?`, args: [accountId ?? -1, from, to] }
  ], 'read');
  const T: Record<string, keyof Report> = { view: 'views', call: 'calls', website: 'websites', directions: 'directions', booking: 'bookings' };
  for (const x of ev.rows) { const k = T[String(x.type)]; if (k) out[k] += Number(x.n); }
  const K: Record<string, keyof Report> = { call: 'intro', info: 'info', waitlist: 'waitlist', employer: 'employer' };
  for (const x of ld.rows) {
    const n = Number(x.n), kind = String(x.kind), st = String(x.status);
    if (K[kind]) out[K[kind]] += n;
    if (kind !== 'waitlist') out.requests += n;
    if (st === 'booked' || st === 'joined') out.booked += n;
    if (st === 'joined') out.joined += n;
  }
  out.billed = Number(bill.rows[0]?.n ?? 0); out.billedCents = Number(bill.rows[0]?.c ?? 0);
  return out;
}

export async function accountReport(accountId: number, month: string) {
  const ids = (await accountPractices(accountId)).map(p => p.id);
  const [a, b] = monthRange(month), [pa, pb] = monthRange(prevMonth(month));
  const [now, prev] = await Promise.all([reportFor(ids, accountId, a, b), reportFor(ids, accountId, pa, pb)]);
  return { month, now, prev, practiceIds: ids };
}

/** Last `days` days, oldest first: listing views and requests per day. */
export async function dailySeries(practiceIds: string[], days = 30) {
  const out: { d: string; v: number; r: number }[] = [];
  const by = new Map<string, { v: number; r: number }>();
  if (practiceIds.length) {
    const ids = practiceIds.map(() => '?').join(',');
    const [ev, ld] = await db().batch([
      { sql: `SELECT substr(created_at, 1, 10) AS d, COUNT(*) AS n FROM events WHERE type = 'view' AND practice_id IN (${ids}) AND created_at >= datetime('now', ?) GROUP BY d`, args: [...practiceIds, `-${days - 1} days`] },
      { sql: `SELECT substr(created_at, 1, 10) AS d, COUNT(*) AS n FROM leads WHERE practice_id IN (${ids}) AND created_at >= datetime('now', ?) GROUP BY d`, args: [...practiceIds, `-${days - 1} days`] }
    ], 'read');
    for (const x of ev.rows) by.set(String(x.d), { v: Number(x.n), r: 0 });
    for (const x of ld.rows) { const e = by.get(String(x.d)) ?? { v: 0, r: 0 }; e.r = Number(x.n); by.set(String(x.d), e); }
  }
  for (let k = days - 1; k >= 0; k--) {
    const d = new Date(Date.now() - k * 864e5).toISOString().slice(0, 10);
    out.push({ d, ...(by.get(d) ?? { v: 0, r: 0 }) });
  }
  return out;
}

const change = (now: number, prev: number) => (!prev ? '' : now === prev ? ' (same as the month before)' : ` (${now > prev ? 'up' : 'down'} ${Math.round(Math.abs(now - prev) / prev * 100)}% on the month before)`);
const plural = (n: number, one: string, many: string) => `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`;

export function reportEmail(a: Account, month: string, now: Report, prev: Report, names: string[]) {
  const first = (a.contactName || '').split(/\s+/)[0];
  const lines = [
    `${plural(now.views, 'person', 'people')} viewed your listing${change(now.views, prev.views)}`,
    `${plural(now.requests, 'person', 'people')} asked to hear from you${now.requests ? `: ${[now.intro && plural(now.intro, 'intro call request', 'intro call requests'), now.info && plural(now.info, 'question', 'questions'), now.employer && plural(now.employer, 'employer', 'employers')].filter(Boolean).join(', ')}` : ''}`,
    now.booked ? `${plural(now.booked, 'person', 'people')} booked an intro call${now.joined ? `, and ${now.joined} joined` : ''} (as marked in your dashboard)` : null,
    now.waitlist ? `${plural(now.waitlist, 'person', 'people')} joined your waitlist` : null,
    now.calls + now.websites + now.directions ? `${plural(now.calls, 'tap', 'taps')} to call you, ${plural(now.websites, 'visit', 'visits')} to your website and ${plural(now.directions, 'request', 'requests')} for directions` : null
  ].filter(Boolean);
  const subject = `Your DPC Finder report for ${monthName(month)}: ${plural(now.views, 'view', 'views')}, ${plural(now.requests, 'request', 'requests')}`;
  const text = `Hi ${first || 'there'},\n\nHere’s how ${names.length ? names.join(' and ') : a.name} did on DPC Finder in ${monthName(month)}:\n\n${lines.map(l => `• ${l}`).join('\n')}\n\n` +
    `When you book an intro call with someone, or they join, mark the request in your dashboard. Your next report will then show exactly where your new members came from: ${SITE}/clinic\n\nThanks,\nDPC Finder`;
  return { subject, text };
}

/** Emails a partner its report for a finished month. Won't send the same month twice unless `again`. */
export async function sendReport(accountId: number, month: string, again = false): Promise<string> {
  const a = await getAccount(accountId);
  if (!a) return 'That partner no longer exists.';
  if (!again) {
    const done = await db().execute({ sql: `SELECT sent_at FROM reports WHERE account_id = ? AND month = ?`, args: [accountId, month] });
    if (done.rows[0]) return `${a.name}: already sent ${String(done.rows[0].sent_at).slice(0, 10)}.`;
  }
  const to = await recipients(accountId);
  if (!to.length) return `${a.name}: no email address on file.`;
  const listings = await accountPractices(accountId);
  if (!listings.length) return `${a.name}: no listing linked.`;
  const r = await accountReport(accountId, month);
  const { subject, text } = reportEmail(a, month, r.now, r.prev, listings.map(p => p.name));
  const err = await notify({ to, subject, text, tag: 'report' });
  if (err) return `${a.name}: ${err}`;
  await db().execute({ sql: `INSERT INTO reports (account_id, month, sent_to) VALUES (?, ?, ?) ON CONFLICT(account_id, month) DO UPDATE SET sent_to = excluded.sent_to, sent_at = datetime('now')`, args: [accountId, month, to.join(', ')] });
  return `${a.name}: sent to ${to.join(', ')}.`;
}
export async function reportSent(accountId: number, month: string): Promise<string | null> {
  const r = await db().execute({ sql: `SELECT sent_at FROM reports WHERE account_id = ? AND month = ?`, args: [accountId, month] });
  return r.rows[0] ? String(r.rows[0].sent_at) : null;
}

/** Admin sales list: listings without a partner that people asked about this month, most asked first. */
export async function topUnclaimed(limit = 15) {
  const [from] = monthRange(new Date().toISOString().slice(0, 7));
  const r = await db().execute({ sql: `SELECT p.id, p.name, p.city, p.state, p.phone, p.web, COUNT(l.id) AS n,
      (SELECT COUNT(*) FROM events e WHERE e.practice_id = p.id AND e.type = 'view' AND e.created_at >= ?) AS views
    FROM leads l JOIN practices p ON p.id = l.practice_id WHERE l.account_id IS NULL AND l.kind != 'employer' AND l.created_at >= ?
    GROUP BY p.id ORDER BY n DESC, views DESC LIMIT ?`, args: [from, from, limit] });
  return r.rows.map(x => ({ id: String(x.id), name: String(x.name), place: [x.city, x.state].filter(Boolean).join(', '), phone: S(x.phone), web: S(x.web), requests: Number(x.n), views: Number(x.views) }));
}

/* ---------- employers ---------- */
export type EmployerRequest = {
  id: number; company: string; contactName: string; email: string; phone: string | null; zip: string; lat: number | null; lng: number | null; state: string | null;
  employees: number | null; covered: string | null; budget: string | null; timing: string | null; current: string | null; message: string | null;
  status: 'new' | 'sent' | 'closed'; createdAt: string; sentTo: number;
};
const rowToEmployer = (x: Record<string, unknown>): EmployerRequest => ({
  id: Number(x.id), company: String(x.company), contactName: String(x.contact_name), email: String(x.email), phone: S(x.phone), zip: String(x.zip),
  lat: N(x.lat), lng: N(x.lng), state: S(x.state), employees: N(x.employees), covered: S(x.covered), budget: S(x.budget), timing: S(x.timing),
  current: S(x.current), message: S(x.message), status: (['new', 'sent', 'closed'].includes(String(x.status)) ? x.status : 'new') as EmployerRequest['status'],
  createdAt: String(x.created_at), sentTo: Number(x.sent_to ?? 0)
});
export type EmployerInput = Omit<EmployerRequest, 'id' | 'lat' | 'lng' | 'state' | 'status' | 'createdAt' | 'sentTo'>;

export function employerFacts(e: Pick<EmployerRequest, 'employees' | 'covered' | 'budget' | 'timing' | 'current' | 'zip'>): string[] {
  const pick = <T extends Record<string, string>>(m: T, v: string | null) => (v && v in m ? m[v as keyof T] : null);
  return [
    e.employees != null ? `${pick(EMPLOYEES, String(e.employees)) ?? e.employees} employees` : null,
    pick(COVERED, e.covered), e.budget && e.budget !== 'unsure' ? pick(EMP_BUDGET, e.budget) : null,
    e.timing ? `Timing: ${pick(EMP_TIMING, e.timing)?.toLowerCase()}` : null, e.current ? `Today: ${pick(EMP_CURRENT, e.current)?.toLowerCase()}` : null, `ZIP ${e.zip}`
  ].filter((x): x is string => !!x);
}

export async function addEmployerRequest(e: EmployerInput, visitor: string): Promise<string | null> {
  const recent = await db().execute({ sql: `SELECT COUNT(*) AS n FROM employer_requests WHERE visitor = ? AND created_at > datetime('now', '-1 day')`, args: [visitor] });
  if (Number(recent.rows[0]?.n ?? 0) >= 3) return 'We already have your request. We’ll be in touch within two business days.';
  let at: { lat: number; lng: number; state: string | null } | null = null;
  try { at = await zipLookup(e.zip); } catch { /* placed later by hand if needed */ }
  await db().execute({ sql: `INSERT INTO employer_requests (company, contact_name, email, phone, zip, lat, lng, state, employees, covered, budget, timing, current, message, visitor)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    args: [e.company, e.contactName, e.email, e.phone, e.zip, at?.lat ?? null, at?.lng ?? null, at?.state ?? null, e.employees, e.covered, e.budget, e.timing, e.current, e.message, visitor] });
  await notifyAdminOf(`Employer request: ${e.company}`, `${e.company} (${e.contactName}, ${e.email}) is looking for a DPC benefit.\n\n${employerFacts(e).join('\n')}${e.message ? `\n\n${e.message}` : ''}\n\nSend it to practices nearby: ${SITE}/admin/leads#employers`);
  return null;
}

export async function listEmployerRequests(status?: string): Promise<EmployerRequest[]> {
  const ok = status && ['new', 'sent', 'closed'].includes(status);
  const r = await db().execute({ sql: `SELECT er.*, (SELECT COUNT(*) FROM leads WHERE employer_id = er.id) AS sent_to FROM employer_requests er ${ok ? 'WHERE er.status = ?' : ''} ORDER BY er.created_at DESC LIMIT 200`, args: ok ? [status!] : [] });
  return r.rows.map(rowToEmployer);
}
export async function getEmployerRequest(id: number): Promise<EmployerRequest | null> {
  const r = await db().execute({ sql: `SELECT er.*, (SELECT COUNT(*) FROM leads WHERE employer_id = er.id) AS sent_to FROM employer_requests er WHERE er.id = ?`, args: [id] });
  return r.rows[0] ? rowToEmployer(r.rows[0]) : null;
}
export async function setEmployerStatus(id: number, status: EmployerRequest['status']) {
  await db().execute({ sql: `UPDATE employer_requests SET status = ? WHERE id = ?`, args: [status, id] });
}

export type NearbyPractice = { id: string; name: string; place: string; phone: string | null; miles: number; partner: { id: number; name: string; priceCents: number } | null; sent: boolean };
/** In-person practices near an employer, partners first, to choose who gets the request. */
export async function practicesForEmployer(e: EmployerRequest, within = 30): Promise<NearbyPractice[]> {
  if (e.lat == null || e.lng == null) return [];
  const dLat = within / 69, dLng = within / (69 * Math.max(0.2, Math.cos(e.lat * Math.PI / 180)));
  const r = await db().execute({ sql: `SELECT p.id, p.name, p.city, p.state, p.phone, p.lat, p.lng, a.id AS aid, a.name AS aname, CASE WHEN a.billing = 'request' THEN a.employer_lead_cents ELSE 0 END AS price,
      EXISTS (SELECT 1 FROM leads WHERE employer_id = ? AND practice_id = p.id) AS sent
    FROM practices p LEFT JOIN account_practices ap ON ap.practice_id = p.id LEFT JOIN accounts a ON a.id = ap.account_id AND a.status = 'active'
    WHERE p.status != 'closed' AND p.mode != 'virtual' AND p.lat BETWEEN ? AND ? AND p.lng BETWEEN ? AND ?`,
    args: [e.id, e.lat - dLat, e.lat + dLat, e.lng - dLng, e.lng + dLng] });
  return r.rows.map(x => ({
    id: String(x.id), name: String(x.name), place: [x.city, x.state].filter(Boolean).join(', '), phone: S(x.phone),
    miles: distance([e.lat!, e.lng!], [Number(x.lat), Number(x.lng)]), sent: Number(x.sent) === 1,
    partner: x.aid != null ? { id: Number(x.aid), name: String(x.aname), priceCents: Number(x.price ?? 0) } : null
  })).filter(x => x.miles <= within).sort((a, b) => Number(!!b.partner) - Number(!!a.partner) || a.miles - b.miles).slice(0, 25);
}

/** Sends an employer request to partner practices: each becomes a request in their dashboard (priced if they're billed per request). */
export async function sendEmployerRequest(id: number, practiceIds: string[]): Promise<string> {
  const e = await getEmployerRequest(id);
  if (!e) return 'That employer request no longer exists.';
  const sent: string[] = [], skipped: string[] = [];
  for (const pid of [...new Set(practiceIds)].slice(0, 10)) {
    const [p, partner] = await Promise.all([getPractice(pid), partnerOf(pid)]);
    if (!p || !partner) { skipped.push(p?.name ?? pid); continue; }
    const done = await db().execute({ sql: `SELECT 1 FROM leads WHERE employer_id = ? AND practice_id = ?`, args: [id, pid] });
    if (done.rows.length) { skipped.push(`${p.name} (already sent)`); continue; }
    const miles = p.lat != null && e.lat != null && e.lng != null ? Math.round(distance([e.lat, e.lng], [p.lat, p.lng!]) * 10) / 10 : null;
    const message = `${e.company} is looking for a direct primary care benefit for its staff.\n${employerFacts(e).join('\n')}${e.message ? `\n\n${e.message}` : ''}`;
    const price = partner.billing === 'request' ? partner.employerLeadCents : 0;
    const r = await db().execute({ sql: `INSERT INTO leads (practice_id, account_id, kind, name, email, phone, zip, people, miles, message, employer_id, price_cents, billable)
        VALUES (?, ?, 'employer', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      args: [pid, partner.id, e.contactName, e.email, e.phone, e.zip, e.employees, miles, message, id, price, price > 0 ? 1 : 0] });
    const lead = await getLead(Number(r.lastInsertRowid));
    if (lead && partner.notify) await alertPartner(partner, lead).catch(() => null);
    sent.push(p.name);
  }
  if (sent.length) await setEmployerStatus(id, 'sent');
  return [sent.length ? `Sent to ${sent.join(', ')}.` : 'Nothing sent.', skipped.length ? `Skipped ${skipped.join(', ')} (only partner practices can receive it).` : ''].filter(Boolean).join(' ');
}

/* ---------- billing ---------- */
/** A partner's billable requests in a month, grouped by kind and price, for the monthly invoice. */
export async function billedLeads(accountId: number, month: string): Promise<{ kind: LeadKind; priceCents: number; n: number }[]> {
  const [a, b] = monthRange(month);
  const r = await db().execute({ sql: `SELECT kind, price_cents, COUNT(*) AS n FROM leads WHERE account_id = ? AND billable = 1 AND status != 'invalid' AND created_at >= ? AND created_at < ?
    GROUP BY kind = 'employer', price_cents ORDER BY kind = 'employer', price_cents`, args: [accountId, a, b] });
  return r.rows.map(x => ({ kind: (x.kind === 'employer' ? 'employer' : 'call') as LeadKind, priceCents: Number(x.price_cents), n: Number(x.n) }));
}

