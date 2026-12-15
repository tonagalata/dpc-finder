'use server';
import { redirect } from 'next/navigation';
import { logAdmin, requireAdmin } from '@/lib/auth';
import { forwardLead, sendEmployerRequest, setBillable, setEmployerStatus } from '@/lib/leads';

const safeBack = (v: FormDataEntryValue | null) => { const s = String(v || ''); return s.startsWith('/admin/') ? s : '/admin/leads'; };
const go = (back: string, msg: string, hash = '') => redirect(`${back}${back.includes('?') ? '&' : '?'}msg=${encodeURIComponent(msg)}${hash}`);

/** Passes a request for an unclaimed listing on to the practice by email. */
export async function forward(f: FormData) {
  await requireAdmin();
  const id = Number(f.get('id')), to = String(f.get('to') || '').trim(), text = String(f.get('text') || '').trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) go('/admin/leads', 'Add the practice’s email address.', `#lead-${id}`);
  if (!text) go('/admin/leads', 'The message can’t be empty.', `#lead-${id}`);
  const err = await forwardLead(id, to, text);
  if (!err) await logAdmin('lead_forwarded', `#${id} to ${to}`);
  go('/admin/leads', err ?? `Sent request #${id} to ${to}. Replies land in your inbox.`);
}

export async function billable(f: FormData) {
  await requireAdmin();
  const id = Number(f.get('id')), on = f.get('on') === '1';
  await setBillable(id, on);
  await logAdmin('lead_billing', `#${id}: ${on ? 'billed' : 'not billed'}`);
  go(safeBack(f.get('back')), on ? `Request #${id} will be billed.` : `Request #${id} won’t be billed. Refresh any draft invoice for its month.`);
}

export async function sendEmployer(f: FormData) {
  await requireAdmin();
  const id = Number(f.get('id'));
  const ids = f.getAll('practice_id').map(String).filter(Boolean);
  if (!ids.length) go('/admin/leads', 'Tick at least one practice.', '#employers');
  const res = await sendEmployerRequest(id, ids);
  await logAdmin('employer_sent', `#${id}: ${res}`);
  go('/admin/leads', res, '#employers');
}

export async function employerStatus(f: FormData) {
  await requireAdmin();
  const id = Number(f.get('id')), st = String(f.get('status'));
  if (st === 'new' || st === 'sent' || st === 'closed') await setEmployerStatus(id, st);
  go('/admin/leads', `Employer request #${id} ${st === 'closed' ? 'closed' : 'reopened'}.`, '#employers');
}
