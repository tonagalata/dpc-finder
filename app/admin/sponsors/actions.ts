'use server';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { isAdmin } from '@/lib/auth';
import { inviteUser, removeUser } from '@/lib/clinic';
import {
  createInvoice, deleteAccount, getAccount, linkPractice, listAccounts, saveAccount, setInvoiceStatus, unlinkPractice, voidClicks, type Account
} from '@/lib/sponsors';

async function guard() { if (!(await isAdmin())) redirect('/admin/login'); }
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
  if (!a.name) redirect('/admin/sponsors/new?msg=' + encodeURIComponent('Add the clinic name.'));
  const id = await saveAccount(a);
  go(id, `Created ${a.name}. Next, link their listing and invite them.`);
}

export async function updateSponsor(f: FormData) {
  await guard();
  const id = Number(f.get('id'));
  const a = readAccount(f);
  if (!a.name) go(id, 'The clinic name can’t be empty.');
  await saveAccount({ ...a, id });
  go(id, 'Saved.');
}

export async function removeSponsor(f: FormData) {
  await guard();
  const id = Number(f.get('id'));
  if (f.get('confirm') !== 'yes') go(id, 'Tick the box to confirm deleting this sponsor.');
  const a = await getAccount(id);
  await deleteAccount(id);
  redirect('/admin/sponsors?msg=' + encodeURIComponent(`Deleted ${a?.name ?? 'sponsor'}. Its click history and invoices are kept.`));
}

export async function link(f: FormData) {
  await guard();
  const id = Number(f.get('id')), pid = String(f.get('practice_id'));
  const err = await linkPractice(id, pid);
  revalidatePath(`/practice/${pid}`);
  go(id, err ?? 'Listing linked. It now shows as sponsored while the account is active and within budget.');
}
export async function unlink(f: FormData) {
  await guard();
  const id = Number(f.get('id')), pid = String(f.get('practice_id'));
  await unlinkPractice(id, pid);
  revalidatePath(`/practice/${pid}`);
  go(id, 'Listing unlinked.');
}

export async function invite(f: FormData) {
  await guard();
  const id = Number(f.get('id'));
  const r = await inviteUser(id, String(f.get('email') || ''), txt(f.get('user_name')));
  if ('error' in r) go(id, r.error);
  const h = await headers();
  const origin = `${h.get('x-forwarded-proto') || 'https'}://${h.get('x-forwarded-host') || h.get('host')}`;
  const url = `${origin}/clinic/invite/${(r as { token: string }).token}`;
  go(id, 'Invite created. Send this link to them; it works once and expires in 14 days.', `&invite=${encodeURIComponent(url)}`);
}
export async function dropUser(f: FormData) {
  await guard();
  const id = Number(f.get('id'));
  await removeUser(id, Number(f.get('user_id')));
  go(id, 'Removed that person’s access.');
}

export async function makeInvoice(f: FormData) {
  await guard();
  const id = Number(f.get('id')), month = String(f.get('month'));
  if (!/^\d{4}-\d{2}$/.test(month)) go(id, 'Pick a month.');
  go(id, await createInvoice(id, month));
}
export async function invoiceStatus(f: FormData) {
  await guard();
  await setInvoiceStatus(Number(f.get('invoice_id')), String(f.get('status')) as 'open' | 'sent' | 'paid' | 'void');
  const back = String(f.get('back') || '/admin/invoices');
  redirect(back.startsWith('/admin') ? back : '/admin/invoices');
}
export async function invoiceAll(f: FormData) {
  await guard();
  const month = String(f.get('month'));
  if (!/^\d{4}-\d{2}$/.test(month)) redirect('/admin/invoices?msg=' + encodeURIComponent('Pick a month.'));
  const accounts = await listAccounts();
  const out: string[] = [];
  for (const a of accounts) out.push(`${a.name}: ${await createInvoice(a.id, month)}`);
  redirect('/admin/invoices?msg=' + encodeURIComponent(out.length ? `Created or refreshed ${out.length} invoices for ${month}.` : 'No sponsors yet.'));
}
export async function voidRange(f: FormData) {
  await guard();
  const id = Number(f.get('id'));
  const from = String(f.get('from')), to = String(f.get('to'));
  if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to)) go(id, 'Pick both dates.');
  const n = await voidClicks(id, `${from} 00:00:00`, `${to} 23:59:59`);
  go(id, `Removed the charge for ${n} clicks. Refresh any open invoice for that month.`);
}
