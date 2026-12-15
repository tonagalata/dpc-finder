import 'server-only';
import { randomBytes } from 'node:crypto';
import { db } from './db';
import { dollars, getAccount, type Account } from './partners';
import { billedLeads } from './leads';

export type InvoiceStatus = 'open' | 'sent' | 'paid' | 'void';
export type InvoiceItem = { description: string; qty: number; unitCents: number };
export type Invoice = {
  id: number; number: string; accountId: number | null; accountName: string | null; month: string | null;
  billName: string; billEmail: string | null; billAddress: string | null; issuedOn: string; dueOn: string;
  clicks: number; amountCents: number; status: InvoiceStatus; notes: string | null; payNote: string | null; paidNote: string | null;
  token: string; createdAt: string; updatedAt: string; sentAt: string | null; paidAt: string | null;
};
export type InvoiceFull = Invoice & { items: InvoiceItem[] };
export type InvoiceDraft = {
  accountId: number | null; billName: string; billEmail: string | null; billAddress: string | null;
  issuedOn: string; dueOn: string; notes: string | null; payNote: string | null; items: InvoiceItem[];
};

export const STATUS_LABEL: Record<InvoiceStatus, string> = { open: 'Draft', sent: 'Sent', paid: 'Paid', void: 'Void' };
export const DEFAULT_PAY_NOTE = 'Reply to this email for payment options. Please include the invoice number with your payment.';
export const NET_DAYS = 15;

export const today = () => new Date().toISOString().slice(0, 10);
export const addDays = (d: string, n: number) => new Date(Date.parse(d + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
export const lineCents = (i: InvoiceItem) => Math.round(i.qty * i.unitCents);
export const totalCents = (items: InvoiceItem[]) => items.reduce((t, i) => t + lineCents(i), 0);
export const monthLabel = (m: string) => new Date(m + '-01T00:00:00Z').toLocaleString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' });
export const dateLabel = (d: string) => new Date(d.slice(0, 10) + 'T00:00:00Z').toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
export const isOverdue = (i: Pick<Invoice, 'status' | 'dueOn'>) => i.status === 'sent' && i.dueOn < today();
/** True when the invoice was edited after it was last emailed. */
export const changedSinceSent = (i: Pick<Invoice, 'sentAt' | 'updatedAt'>) => !!i.sentAt && i.updatedAt > i.sentAt;

const S = (v: unknown) => (v == null ? null : String(v));
const rowTo = (x: Record<string, unknown>): Invoice => ({
  id: Number(x.id), number: String(x.number), accountId: x.account_id == null ? null : Number(x.account_id), accountName: S(x.account_name),
  month: S(x.month), billName: String(x.bill_name), billEmail: S(x.bill_email), billAddress: S(x.bill_address),
  issuedOn: String(x.issued_on), dueOn: String(x.due_on), clicks: Number(x.clicks ?? 0), amountCents: Number(x.amount_cents ?? 0),
  status: String(x.status) as InvoiceStatus, notes: S(x.notes), payNote: S(x.pay_note), paidNote: S(x.paid_note), token: String(x.token),
  createdAt: String(x.created_at), updatedAt: String(x.updated_at), sentAt: S(x.sent_at), paidAt: S(x.paid_at)
});
const SELECT = `SELECT i.*, a.name AS account_name FROM invoices i LEFT JOIN accounts a ON a.id = i.account_id`;

export async function listInvoices(opts: { accountId?: number; status?: string } = {}): Promise<Invoice[]> {
  const where: string[] = [], args: (string | number)[] = [];
  if (opts.accountId) { where.push('i.account_id = ?'); args.push(opts.accountId); }
  if (opts.status === 'overdue') { where.push(`i.status = 'sent' AND i.due_on < ?`); args.push(today()); }
  else if (opts.status) { where.push('i.status = ?'); args.push(opts.status); }
  const r = await db().execute({ sql: `${SELECT} ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY i.issued_on DESC, i.id DESC LIMIT 500`, args });
  return r.rows.map(rowTo);
}

async function items(id: number): Promise<InvoiceItem[]> {
  const r = await db().execute({ sql: `SELECT description, qty, unit_cents FROM invoice_items WHERE invoice_id = ? ORDER BY position, id`, args: [id] });
  return r.rows.map(x => ({ description: String(x.description), qty: Number(x.qty), unitCents: Number(x.unit_cents) }));
}
export async function getInvoice(id: number): Promise<InvoiceFull | null> {
  const r = await db().execute({ sql: `${SELECT} WHERE i.id = ?`, args: [id] });
  return r.rows[0] ? { ...rowTo(r.rows[0]), items: await items(id) } : null;
}
export async function invoiceByToken(token: string): Promise<InvoiceFull | null> {
  if (!/^[A-Za-z0-9_-]{20,64}$/.test(token)) return null;
  const r = await db().execute({ sql: `${SELECT} WHERE i.token = ?`, args: [token] });
  return r.rows[0] ? { ...rowTo(r.rows[0]), items: await items(Number(r.rows[0].id)) } : null;
}

/** Next number in the issue year: DPC-2026-0001, DPC-2026-0002… */
async function nextNumber(issuedOn: string) {
  const year = issuedOn.slice(0, 4);
  const r = await db().execute({ sql: `SELECT number FROM invoices WHERE number LIKE ? ORDER BY number DESC LIMIT 1`, args: [`DPC-${year}-%`] });
  const last = r.rows[0] ? Number(String(r.rows[0].number).split('-')[2]) || 0 : 0;
  return `DPC-${year}-${String(last + 1).padStart(4, '0')}`;
}
/** The payment instructions used last time, so you only write them once. */
export async function lastPayNote(): Promise<string> {
  const r = await db().execute(`SELECT pay_note FROM invoices WHERE pay_note IS NOT NULL AND pay_note != '' ORDER BY id DESC LIMIT 1`);
  return r.rows[0] ? String(r.rows[0].pay_note) : DEFAULT_PAY_NOTE;
}

function itemStatements(id: number, list: InvoiceItem[]) {
  return [
    { sql: `DELETE FROM invoice_items WHERE invoice_id = ?`, args: [id] },
    ...list.map((it, n) => ({ sql: `INSERT INTO invoice_items (invoice_id, position, description, qty, unit_cents) VALUES (?, ?, ?, ?, ?)`, args: [id, n, it.description, it.qty, it.unitCents] }))
  ];
}

export async function createInvoice(d: InvoiceDraft, extra: { month?: string; clicks?: number } = {}): Promise<InvoiceFull> {
  for (let attempt = 0; ; attempt++) {
    const number = await nextNumber(d.issuedOn);
    try {
      const r = await db().execute({
        sql: `INSERT INTO invoices (number, account_id, month, bill_name, bill_email, bill_address, issued_on, due_on, clicks, amount_cents, notes, pay_note, token)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        args: [number, d.accountId, extra.month ?? null, d.billName, d.billEmail, d.billAddress, d.issuedOn, d.dueOn, extra.clicks ?? 0, totalCents(d.items), d.notes, d.payNote, randomBytes(24).toString('base64url')]
      });
      const id = Number(r.lastInsertRowid);
      await db().batch(itemStatements(id, d.items), 'write');
      return (await getInvoice(id))!;
    } catch (e) {
      // Two invoices created at the same moment can race for a number; try the next one.
      if (attempt < 3 && /UNIQUE/i.test(String(e)) && /number/i.test(String(e))) continue;
      throw e;
    }
  }
}

export async function updateInvoice(id: number, d: InvoiceDraft): Promise<void> {
  await db().batch([
    { sql: `UPDATE invoices SET account_id = ?, bill_name = ?, bill_email = ?, bill_address = ?, issued_on = ?, due_on = ?, amount_cents = ?, notes = ?, pay_note = ?, updated_at = datetime('now') WHERE id = ?`,
      args: [d.accountId, d.billName, d.billEmail, d.billAddress, d.issuedOn, d.dueOn, totalCents(d.items), d.notes, d.payNote, id] },
    ...itemStatements(id, d.items)
  ], 'write');
}

export async function setInvoiceStatus(id: number, status: InvoiceStatus, paidNote?: string | null) {
  const col = status === 'sent' ? `, sent_at = COALESCE(sent_at, datetime('now'))` : status === 'paid' ? `, paid_at = datetime('now'), paid_note = ?` : status === 'open' ? ', paid_at = NULL' : '';
  await db().execute({ sql: `UPDATE invoices SET status = ?${col} WHERE id = ?`, args: status === 'paid' ? [status, paidNote ?? null, id] : [status, id] });
}
export async function markEmailed(id: number) {
  await db().execute({ sql: `UPDATE invoices SET status = CASE WHEN status = 'open' THEN 'sent' ELSE status END, sent_at = datetime('now'), updated_at = datetime('now') WHERE id = ?`, args: [id] });
}
export async function deleteDraft(id: number): Promise<boolean> {
  const r = await db().execute({ sql: `DELETE FROM invoices WHERE id = ? AND status = 'open' AND sent_at IS NULL`, args: [id] });
  if (r.rowsAffected) await db().execute({ sql: `DELETE FROM invoice_items WHERE invoice_id = ?`, args: [id] });
  return r.rowsAffected > 0;
}

/** A partner's bill for a month: the agreed fee, plus billable requests if they're billed per request. */
async function monthLines(a: Account, month: string): Promise<{ lines: InvoiceItem[]; count: number }> {
  const label = monthLabel(month), planCents = a.planCents;
  const groups = a.billing === 'request' ? await billedLeads(a.id, month) : [];
  // One line, whatever the agreement: the partner sees the month's total, not a price per request.
  const total = planCents + groups.reduce((t, g) => t + g.n * g.priceCents, 0);
  return { lines: total > 0 ? [{ description: `DPC Finder partnership, ${label}`, qty: 1, unitCents: total }] : [], count: groups.reduce((t, g) => t + g.n, 0) };
}
/** Marks the lines this code writes, so a refresh replaces them and keeps any you added by hand. */
const isMonthLine = (i: InvoiceItem, month: string) => i.description.endsWith(`, ${monthLabel(month)}`) && /^(DPC Finder partnership|Partner listing|Patient requests delivered|Employer requests delivered|Sponsored listing)/.test(i.description);

/** Creates (or, while still a draft, refreshes) a partner's invoice for a finished month. */
export async function monthlyInvoice(accountId: number, month: string): Promise<string> {
  const a = await getAccount(accountId);
  if (!a) return 'That partner no longer exists.';
  const { lines, count } = await monthLines(a, month);
  const ex = await db().execute({ sql: `SELECT id, status, number FROM invoices WHERE account_id = ? AND month = ?`, args: [accountId, month] });
  const label = monthLabel(month);
  const what = a.billing === 'request' ? `${count} billed ${count === 1 ? 'request' : 'requests'}${a.planCents ? ' plus the base fee' : ''}` : 'monthly fee';
  if (ex.rows[0]) {
    const e = ex.rows[0];
    if (e.status !== 'open') return `${e.number} for ${label} is already ${e.status}.`;
    const cur = (await getInvoice(Number(e.id)))!;
    await updateInvoice(cur.id, { ...cur, items: [...lines, ...cur.items.filter(i => !isMonthLine(i, month))] });
    await db().execute({ sql: `UPDATE invoices SET clicks = ? WHERE id = ?`, args: [count, cur.id] });
    return `Refreshed ${cur.number}: ${what}.`;
  }
  if (!lines.length) return `Nothing to bill for ${label}.`;
  const issued = today();
  const inv = await createInvoice({
    accountId, billName: a.name, billEmail: a.contactEmail, billAddress: a.contactName ? `Attn: ${a.contactName}` : null,
    issuedOn: issued, dueOn: addDays(issued, NET_DAYS), notes: null, payNote: await lastPayNote(), items: lines
  }, { month, clicks: count });
  return `Created ${inv.number}: ${what}.`;
}

export function defaultInvoiceMessage(inv: { billName: string; number: string; amountCents: number; dueOn: string; status?: string }) {
  const first = inv.billName.replace(/^attn:?\s*/i, '').split(/\s+/)[0];
  if (inv.status === 'paid') return `Hi ${first},\n\nThanks for your payment. Here’s your receipt for invoice ${inv.number} (${dollars(inv.amountCents)}).\n\nThanks,\nDPC Finder`;
  return `Hi ${first},\n\nHere’s invoice ${inv.number} for ${dollars(inv.amountCents)}, due ${dateLabel(inv.dueOn)}.\n\nQuestions about it? Just reply to this email.\n\nThanks,\nDPC Finder`;
}
