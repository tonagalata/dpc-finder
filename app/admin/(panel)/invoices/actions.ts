'use server';
import { redirect } from 'next/navigation';
import { logAdmin, requireAdmin } from '@/lib/auth';
import {
  createInvoice, dateLabel, defaultInvoiceMessage, deleteDraft, getInvoice, markEmailed, setInvoiceStatus, totalCents, updateInvoice,
  type InvoiceDraft, type InvoiceItem, type InvoiceStatus
} from '@/lib/invoices';
import { emailsForInvoice, esc, sendEmail, textToHtml, validAddresses, wrapHtml } from '@/lib/email';
import { dollars } from '@/lib/sponsors';
import { siteOrigin } from '@/lib/site';

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const txt = (v: FormDataEntryValue | null, max = 2000) => { const s = String(v ?? '').trim(); return s ? s.slice(0, max) : null; };
const to = (id: number, msg: string) => redirect(`/admin/invoices/${id}?msg=${encodeURIComponent(msg)}`);

function readDraft(f: FormData): InvoiceDraft | string {
  const desc = f.getAll('item_desc').map(String), qty = f.getAll('item_qty').map(String), unit = f.getAll('item_unit').map(String);
  const items: InvoiceItem[] = [];
  for (let i = 0; i < desc.length; i++) {
    const d = desc[i].trim(), q = parseFloat(qty[i]), u = parseFloat(String(unit[i]).replace(/[^\d.-]/g, ''));
    if (!d && !unit[i]?.trim()) continue; // an empty row
    if (!d) return `Line ${i + 1} needs a description.`;
    if (!Number.isFinite(q) || q <= 0 || q > 1e6) return `Line ${i + 1}: the quantity should be more than 0.`;
    if (!Number.isFinite(u) || Math.abs(u) > 1e6) return `Line ${i + 1}: check the price.`;
    items.push({ description: d.slice(0, 300), qty: Math.round(q * 100) / 100, unitCents: Math.round(u * 100) });
  }
  if (!items.length) return 'Add at least one line.';
  const billName = txt(f.get('bill_name'), 200);
  if (!billName) return 'Add who the invoice is for.';
  const billEmail = txt(f.get('bill_email'), 300);
  if (billEmail && !validAddresses(billEmail)) return 'Check the billing email.';
  const issuedOn = String(f.get('issued_on') || ''), dueOn = String(f.get('due_on') || '');
  if (!DATE.test(issuedOn) || !DATE.test(dueOn)) return 'Pick the issue and due dates.';
  if (dueOn < issuedOn) return 'The due date is before the issue date.';
  if (totalCents(items) < 0) return 'The total can’t be negative.';
  const acct = Number(f.get('account_id'));
  return { accountId: acct > 0 ? acct : null, billName, billEmail, billAddress: txt(f.get('bill_address'), 500), issuedOn, dueOn, notes: txt(f.get('notes')), payNote: txt(f.get('pay_note')), items };
}

/** Saves a new or edited invoice. Returns an error for the form, or redirects to the invoice. */
export async function saveInvoice(_: string | null, f: FormData): Promise<string | null> {
  await requireAdmin();
  const d = readDraft(f);
  if (typeof d === 'string') return d;
  const id = Number(f.get('id')) || 0;
  if (id) {
    const cur = await getInvoice(id);
    if (!cur) return 'That invoice no longer exists.';
    if (cur.status === 'paid' || cur.status === 'void') return `This invoice is ${cur.status}. Reopen it before editing.`;
    await updateInvoice(id, d);
    await logAdmin('invoice_edited', `${cur.number}: ${dollars(cur.amountCents)} → ${dollars(totalCents(d.items))}`);
    to(id, cur.sentAt ? 'Saved. This invoice was already sent, so send it again to give them the latest version.' : 'Saved.');
  }
  const inv = await createInvoice(d);
  await logAdmin('invoice_created', `${inv.number} for ${inv.billName}: ${dollars(inv.amountCents)}`);
  to(inv.id, `Created ${inv.number} as a draft. Review it, then send it.`);
  return null;
}

export async function invoiceStatus(f: FormData) {
  await requireAdmin();
  const id = Number(f.get('id')), status = String(f.get('status')) as InvoiceStatus;
  if (!['open', 'sent', 'paid', 'void'].includes(status)) to(id, 'Unknown status.');
  const inv = await getInvoice(id);
  if (!inv) redirect('/admin/invoices');
  await setInvoiceStatus(id, status, txt(f.get('paid_note'), 300));
  await logAdmin('invoice_status', `${inv!.number}: ${inv!.status} → ${status}`);
  const back = String(f.get('back') || '');
  if (back.startsWith('/admin/')) redirect(back);
  to(id, status === 'paid' ? `${inv!.number} marked paid.` : status === 'void' ? `${inv!.number} voided. The clinic sees it as cancelled.` : status === 'open' ? `${inv!.number} reopened as a draft.` : `${inv!.number} marked sent.`);
}

export async function removeDraft(f: FormData) {
  await requireAdmin();
  const id = Number(f.get('id'));
  const inv = await getInvoice(id);
  if (!inv || !(await deleteDraft(id))) to(id, 'Only drafts that were never sent can be deleted. Void it instead.');
  await logAdmin('invoice_deleted', inv!.number);
  redirect('/admin/invoices?msg=' + encodeURIComponent(`Deleted draft ${inv!.number}.`));
}

/** Emails the invoice from billing@ with a link to view, print or save it as a PDF. */
export async function sendInvoice(f: FormData) {
  await requireAdmin();
  const id = Number(f.get('id'));
  const inv = await getInvoice(id);
  if (!inv) redirect('/admin/invoices');
  if (inv!.status === 'void') to(id, 'This invoice is void. Reopen it before sending.');
  const toAddr = String(f.get('to') || '').trim(), cc = txt(f.get('cc'), 500);
  if (!toAddr || !validAddresses(toAddr) || (cc && !validAddresses(cc))) to(id, 'Check the email addresses.');
  const message = txt(f.get('message'), 5000) || defaultInvoiceMessage(inv!);
  const link = `${await siteOrigin()}/invoice/${inv!.token}`;
  const paid = inv!.status === 'paid';
  const subject = paid ? `Receipt for invoice ${inv!.number} from DPC Finder` : `Invoice ${inv!.number} from DPC Finder: ${dollars(inv!.amountCents)} due ${dateLabel(inv!.dueOn)}`;
  const text = `${message}\n\nView, print or save it as a PDF:\n${link}\n\nInvoice ${inv!.number}\nAmount: ${dollars(inv!.amountCents)}\n${paid ? 'Status: Paid' : `Due: ${dateLabel(inv!.dueOn)}`}${inv!.payNote && !paid ? `\n\nHow to pay: ${inv!.payNote}` : ''}`;
  const row = (k: string, v: string) => `<tr><td style="padding:6px 0;color:#5c5f7a">${k}</td><td style="padding:6px 0;text-align:right;font-weight:600">${esc(v)}</td></tr>`;
  const html = wrapHtml(`${textToHtml(message)}
    <table style="width:100%;border-collapse:collapse;margin:18px 0;border-top:1px solid #e6e6ee;border-bottom:1px solid #e6e6ee">
      ${row('Invoice', inv!.number)}${row('Amount', dollars(inv!.amountCents))}${row(paid ? 'Status' : 'Due', paid ? 'Paid' : dateLabel(inv!.dueOn))}
    </table>
    <p style="margin:0 0 16px"><a href="${esc(link)}" style="display:inline-block;background:#1b1d3a;color:#fff;text-decoration:none;padding:12px 20px;border-radius:10px;font-weight:600">View invoice</a></p>
    ${inv!.payNote && !paid ? `<p style="margin:0;font-size:14px;color:#5c5f7a"><b>How to pay:</b> ${esc(inv!.payNote)}</p>` : ''}`);
  const earlier = await emailsForInvoice(id);
  const r = await sendEmail({ mailbox: 'billing', to: toAddr, cc, subject, text, html, invoiceId: id, accountId: inv!.accountId, threadId: earlier[0]?.threadId ?? null, toName: inv!.billName });
  await logAdmin('invoice_emailed', `${inv!.number} to ${toAddr}${r.error ? ` (failed: ${r.error})` : ''}`);
  if (r.error) to(id, `Not sent: ${r.error}`);
  if (!paid) await markEmailed(id);
  to(id, `Sent ${inv!.number} to ${toAddr}.`);
}
