'use server';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { logAdmin, requireAdmin } from '@/lib/auth';
import { inviteUser, removeUser } from '@/lib/clinic';
import { getSubmission, setSubmissionStatus } from '@/lib/db';
import { applyWithId } from '@/lib/apply';
import {
  deleteAccount, getAccount, linkPractice, listAccounts, saveAccount, unlinkPractice, voidClicks, type Account
} from '@/lib/sponsors';
import { monthlyInvoice } from '@/lib/invoices';

async function guard() { await requireAdmin(); }
const go = (id: number | string, msg: string, extra = '') => redirect(`/admin/sponsors/${id}?msg=${encodeURIComponent(msg)}${extra}`);
const cents = (v: FormDataEntryValue | null) => Math.max(0, Math.round(parseFloat(String(v ?? '').replace(/[^\d.]/g, '')) * 100) || 0);
const txt = (v: FormDataEntryValue | null) => { const s = String(v ?? '').trim(); return s || null; };

function readAccount(f: FormData): Omit<Account, 'id' | 'createdAt'> {
  return {
    name: String(f.get('name') || '').trim(), contactName: txt(f.get('contact_name')), contactEmail: txt(f.get('contact_email')),
    contactPhone: txt(f.get('contact_phone')), status: (['active', 'paused', 'suspended'].includes(String(f.get('status'))) ? f.get('status') : 'active') as Account['status'],
    cpcCents: cents(f.get('cpc')), budgetCents: cents(f.get('budget')), reachMiles: Math.min(100, Math.max(1, parseInt(String(f.get('reach')), 10) || 25)),
    tagline: txt(f.get('tagline'))?.slice(0, 90) ?? null, notes: txt(f.get('notes'))
  };
}

export async function createSponsor(f: FormData) {
  await guard();
  const a = readAccount(f);
  const reqId = Number(f.get('request')) || null;
  let pid = txt(f.get('practice_id'));
  const again = `/admin/sponsors/new?${reqId ? `request=${reqId}&` : ''}msg=`;
  if (!a.name) redirect(again + encodeURIComponent('Add the clinic name.'));
  const req = reqId ? await getSubmission(reqId) : null;
  if (reqId && (!req || req.kind !== 'feature' || req.status !== 'pending')) redirect('/admin/sponsors?msg=' + encodeURIComponent('That request was already handled.'));
  if (req && pid === 'new') {
    // Put the practice on the map from the request's address, as if it had used "Add your practice".
    const d = req.data;
    try {
      const made = await applyWithId({ ...req, kind: 'add', practiceId: null, data: { name: d.name, street: d.street, city: d.city, state: d.state, zip: d.zip, phone: d.phone, website: d.website, care_type: d.care_type } });
      pid = made.id;
      await logAdmin('practice_added', `${pid} from feature request #${req.id}`);
    } catch (e) { redirect(again + encodeURIComponent(`Couldn’t add the listing: ${(e as Error).message}`)); }
  }
  const id = await saveAccount(a);
  let linked: string | null = null;
  if (pid) { linked = await linkPractice(id, pid); if (!linked) revalidatePath(`/practice/${pid}`); }
  if (req) await setSubmissionStatus(req.id, 'approved', `Sponsor account #${id} created${pid && !linked ? `, listing ${pid} linked` : ''}.`);
  await logAdmin('sponsor_created', `${id} ${a.name}${req ? ` from request #${req.id}` : ''}${pid && !linked ? `, linked ${pid}` : ''}`);
  const next = pid && !linked ? `Created ${a.name} and linked its listing. It shows as sponsored while live and within budget. Next, invite them to their dashboard.`
    : `Created ${a.name}. ${linked ?? 'Next, link their listing (search below) and invite them.'}`;
  go(id, next, pid && !linked ? '' : `&q=${encodeURIComponent(req?.data.name || a.name)}`);
}

export async function updateSponsor(f: FormData) {
  await guard();
  const id = Number(f.get('id'));
  const a = readAccount(f);
  if (!a.name) go(id, 'The clinic name can’t be empty.');
  await saveAccount({ ...a, id });
  await logAdmin('sponsor_updated', `${id} ${a.name}: ${a.status}, ${a.cpcCents}¢/click, ${a.budgetCents}¢ budget`);
  go(id, 'Saved.');
}

export async function removeSponsor(f: FormData) {
  await guard();
  const id = Number(f.get('id'));
  if (f.get('confirm') !== 'yes') go(id, 'Tick the box to confirm deleting this sponsor.');
  const a = await getAccount(id);
  await deleteAccount(id);
  await logAdmin('sponsor_deleted', `${id} ${a?.name ?? ''}`);
  redirect('/admin/sponsors?msg=' + encodeURIComponent(`Deleted ${a?.name ?? 'sponsor'}. Its click history and invoices are kept.`));
}

export async function link(f: FormData) {
  await guard();
  const id = Number(f.get('id')), pid = String(f.get('practice_id'));
  const err = await linkPractice(id, pid);
  if (!err) await logAdmin('sponsor_linked', `${id} ↔ ${pid}`);
  revalidatePath(`/practice/${pid}`);
  go(id, err ?? 'Listing linked. It now shows as sponsored while the account is active and within budget.');
}
export async function unlink(f: FormData) {
  await guard();
  const id = Number(f.get('id')), pid = String(f.get('practice_id'));
  await unlinkPractice(id, pid);
  await logAdmin('sponsor_unlinked', `${id} ↔ ${pid}`);
  revalidatePath(`/practice/${pid}`);
  go(id, 'Listing unlinked.');
}

export async function invite(f: FormData) {
  await guard();
  const id = Number(f.get('id'));
  const r = await inviteUser(id, String(f.get('email') || ''), txt(f.get('user_name')));
  if ('error' in r) go(id, r.error);
  await logAdmin('clinic_invited', `${id}: ${String(f.get('email') || '')}`);
  const h = await headers();
  const origin = `${h.get('x-forwarded-proto') || 'https'}://${h.get('x-forwarded-host') || h.get('host')}`;
  const url = `${origin}/clinic/invite/${(r as { token: string }).token}`;
  go(id, 'Invite created. Send this link to them; it works once and expires in 14 days.', `&invite=${encodeURIComponent(url)}`);
}
export async function dropUser(f: FormData) {
  await guard();
  const id = Number(f.get('id'));
  await removeUser(id, Number(f.get('user_id')));
  await logAdmin('clinic_user_removed', `${id}: user ${f.get('user_id')}`);
  go(id, 'Removed that person’s access.');
}

export async function makeInvoice(f: FormData) {
  await guard();
  const id = Number(f.get('id')), month = String(f.get('month'));
  if (!/^\d{4}-\d{2}$/.test(month)) go(id, 'Pick a month.');
  const res = await monthlyInvoice(id, month);
  await logAdmin('invoice_created', `${id} ${month}: ${res}`);
  go(id, res);
}
export async function invoiceAll(f: FormData) {
  await guard();
  const month = String(f.get('month'));
  if (!/^\d{4}-\d{2}$/.test(month)) redirect('/admin/invoices?msg=' + encodeURIComponent('Pick a month.'));
  const accounts = await listAccounts();
  const out: string[] = [];
  for (const a of accounts) out.push(`${a.name}: ${await monthlyInvoice(a.id, month)}`);
  await logAdmin('invoices_created', `${month}: ${out.length} accounts`);
  redirect('/admin/invoices?msg=' + encodeURIComponent(out.length ? `Created or refreshed ${out.length} invoices for ${month}.` : 'No sponsors yet.'));
}
export async function voidRange(f: FormData) {
  await guard();
  const id = Number(f.get('id'));
  const from = String(f.get('from')), to = String(f.get('to'));
  if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to)) go(id, 'Pick both dates.');
  const n = await voidClicks(id, `${from} 00:00:00`, `${to} 23:59:59`);
  await logAdmin('clicks_voided', `${id}: ${n} clicks ${from}…${to}`);
  go(id, `Removed the charge for ${n} clicks. Refresh any open invoice for that month.`);
}

export async function dismissRequest(f: FormData) {
  await guard();
  const id = Number(f.get('request'));
  const why = (txt(f.get('why')) ?? 'Dismissed').slice(0, 300);
  const req = await getSubmission(id);
  if (req?.kind === 'feature' && req.status === 'pending') {
    await setSubmissionStatus(id, 'rejected', why);
    await logAdmin('submission_rejected', `#${id} feature request: ${why}`);
  }
  redirect('/admin/sponsors?msg=' + encodeURIComponent(`Request #${id} dismissed.`));
}
