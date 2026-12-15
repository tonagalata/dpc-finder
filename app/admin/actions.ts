'use server';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { adminSignIn, adminSignOut, logAdmin, requireAdmin, revokeAdminSession, revokeOtherAdminSessions } from '@/lib/auth';
import { applySubmission } from '@/lib/apply';
import { getPractice, getSubmission, setPracticeStatus, setSubmissionStatus } from '@/lib/db';
import { queuePosition } from '@/lib/admin';
import type { SubmissionData } from '@/lib/types';
import { parsePlaceId, setPlaceId } from '@/lib/google';

/* ---------- signing in and out ---------- */
export async function login(_: string | null, form: FormData): Promise<string | null> {
  const err = await adminSignIn(String(form.get('password') || ''), String(form.get('code') || ''));
  if (err) return err;
  redirect('/admin');
}

export async function logout() {
  await adminSignOut();
  redirect('/admin/login');
}

/* ---------- submissions ---------- */
const back = (msg: string, status = 'pending') => redirect(`/admin/submissions?status=${status}&msg=${encodeURIComponent(msg)}`);
export async function approve(form: FormData) {
  await requireAdmin();
  const id = Number(form.get('id'));
  const goNext = form.get('next') === '1';
  const sub = await getSubmission(id);
  if (!sub || sub.status !== 'pending') back('That submission was already handled.');
  if (sub!.kind === 'feature') redirect(`/admin/partners/new?request=${id}`);
  const edited = String(form.get('data') || '').trim();
  if (edited) {
    try { sub!.data = JSON.parse(edited) as SubmissionData; } catch { redirect(`/admin/submissions/${id}?msg=${encodeURIComponent('The edited details aren’t valid JSON.')}`); }
  }
  let result: string;
  try { result = await applySubmission(sub!, { replace: form.get('replace') === '1' }); } catch (e) { redirect(`/admin/submissions/${id}?msg=${encodeURIComponent(`Not published: ${(e as Error).message}`)}`); }
  const q = goNext ? await queuePosition(id) : null;
  await setSubmissionStatus(id, 'approved', result!);
  await logAdmin('submission_approved', `#${id} ${sub!.kind} ${sub!.data.name ?? sub!.practiceId ?? ''}${edited ? ' (edited)' : ''}: ${result!}`);
  if (sub!.practiceId) revalidatePath(`/practice/${sub!.practiceId}`);
  if (q?.next) redirect(`/admin/submissions/${q.next}?msg=${encodeURIComponent(`#${id}: ${result!}`)}`);
  back(`#${id}: ${result!}`);
}

export async function reject(form: FormData) {
  await requireAdmin();
  const id = Number(form.get('id'));
  const why = String(form.get('why') || '').trim().slice(0, 300) || 'Rejected';
  const goNext = form.get('next') === '1';
  const q = goNext ? await queuePosition(id) : null;
  await setSubmissionStatus(id, 'rejected', why);
  await logAdmin('submission_rejected', `#${id}: ${why}`);
  if (q?.next) redirect(`/admin/submissions/${q.next}?msg=${encodeURIComponent(`#${id} rejected.`)}`);
  back(`#${id} rejected.`);
}

/** Publishes or rejects every ticked submission. */
export async function bulkReview(form: FormData) {
  await requireAdmin();
  const op = String(form.get('op'));
  const ids = [...new Set(form.getAll('ids').map(Number).filter(n => n > 0))].slice(0, 500);
  const ret = String(form.get('back') || '');
  const go = (msg: string) => redirect(`${ret.startsWith('/admin/submissions') ? ret.replace(/[?&]msg=[^&]*/, '') : '/admin/submissions'}${ret.includes('?') ? '&' : '?'}msg=${encodeURIComponent(msg)}`);
  if (!ids.length) go('Tick at least one submission first.');
  if (op === 'reject') {
    const why = String(form.get('why') || '').trim().slice(0, 300) || 'Rejected';
    let n = 0;
    for (const id of ids) { const s = await getSubmission(id); if (s?.status === 'pending' && s.kind !== 'feature') { await setSubmissionStatus(id, 'rejected', why); n++; } }
    await logAdmin('submissions_bulk_rejected', `${n} rejected: ${why}`);
    go(`Rejected ${n} ${n === 1 ? 'submission' : 'submissions'}.`);
  }
  if (op !== 'approve') go('Pick publish or reject.');
  let ok = 0; const failed: string[] = [];
  for (const id of ids) {
    const s = await getSubmission(id);
    if (!s || s.status !== 'pending' || s.kind === 'feature') continue;
    try { const r = await applySubmission(s); await setSubmissionStatus(id, 'approved', r); ok++; if (s.practiceId) revalidatePath(`/practice/${s.practiceId}`); }
    catch (e) { failed.push(`#${id} ${s.data.name ?? ''}: ${(e as Error).message}`); }
  }
  await logAdmin('submissions_bulk_approved', `${ok} published, ${failed.length} failed`);
  go(`Published ${ok} ${ok === 1 ? 'submission' : 'submissions'}.${failed.length ? ` ${failed.length} couldn’t be published and are still waiting: ${failed.slice(0, 3).join('; ')}` : ''}`);
}

/* ---------- practices ---------- */
const NOTES: Record<string, string | null> = {
  open: null,
  closed: 'Marked closed by DPC Finder.',
  unverified: 'Details haven’t been checked recently. Call before you go.'
};
export async function practiceStatus(form: FormData) {
  await requireAdmin();
  const id = String(form.get('id') || '');
  const status = String(form.get('status'));
  const ret = String(form.get('back') || '/admin/practices');
  const to = ret.startsWith('/admin/practices') ? ret : '/admin/practices';
  if (!['open', 'closed', 'unverified'].includes(status)) redirect(to);
  const p = await getPractice(id);
  if (!p) redirect(`${to}${to.includes('?') ? '&' : '?'}msg=${encodeURIComponent('That practice no longer exists.')}`);
  await setPracticeStatus(id, status as 'open' | 'closed' | 'unverified', 'Admin review', NOTES[status]);
  await logAdmin('practice_status', `${id} (${p!.name}): ${p!.status} → ${status}`);
  revalidatePath(`/practice/${id}`);
  redirect(`${to}${to.includes('?') ? '&' : '?'}msg=${encodeURIComponent(`${p!.name} is now ${status}.`)}`);
}

/** Sets (or clears, when empty) the Google place ID behind a practice's Google reviews. */
export async function practicePlace(form: FormData) {
  await requireAdmin();
  const id = String(form.get('id') || '');
  const ret = String(form.get('back') || '/admin/practices');
  const to = ret.startsWith('/admin/practices') ? ret : '/admin/practices';
  const back = (msg: string) => redirect(`${to}${to.includes('?') ? '&' : '?'}msg=${encodeURIComponent(msg)}`);
  const p = await getPractice(id);
  if (!p) back('That practice no longer exists.');
  const raw = String(form.get('place') || '').trim();
  const place = raw ? parsePlaceId(raw) : null;
  if (raw && !place) back('That isn’t a Google place ID. It looks like ChIJ… (or paste a link with query_place_id=…).');
  await setPlaceId(id, place);
  await logAdmin('practice_google', `${id} (${p!.name}): ${place ?? 'no Google listing'}`);
  revalidatePath(`/practice/${id}`);
  back(place ? `${p!.name} is linked to its Google listing.` : `${p!.name} has no Google listing now.`);
}

/* ---------- security ---------- */
export async function revokeSession(form: FormData) {
  const me = await requireAdmin();
  const id = Number(form.get('id'));
  await revokeAdminSession(id);
  await logAdmin('session_revoked', `session ${id}`);
  if (id === me) redirect('/admin/login');
  redirect('/admin/security?msg=' + encodeURIComponent('Signed that session out.'));
}
export async function revokeOthers() {
  await requireAdmin();
  const n = await revokeOtherAdminSessions();
  await logAdmin('sessions_revoked', `${n} other sessions`);
  redirect('/admin/security?msg=' + encodeURIComponent(n ? `Signed out ${n} other ${n === 1 ? 'session' : 'sessions'}.` : 'No other sessions were signed in.'));
}
