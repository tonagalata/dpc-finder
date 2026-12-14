'use server';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { ADMIN_COOKIE, adminToken, isAdmin, safeEqual } from '@/lib/auth';
import { applySubmission } from '@/lib/apply';
import { getSubmission, listSubmissions, setSubmissionStatus } from '@/lib/db';
import type { SubmissionData } from '@/lib/types';

export async function login(_: string | null, form: FormData): Promise<string | null> {
  const pw = process.env.ADMIN_PASSWORD;
  if (!pw) return 'Set ADMIN_PASSWORD in your Netlify environment variables first.';
  await new Promise(r => setTimeout(r, 400)); // slow down guessing
  if (!safeEqual(String(form.get('password') || ''), pw)) return 'That password isn’t right.';
  (await cookies()).set(ADMIN_COOKIE, adminToken()!, { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', path: '/', maxAge: 60 * 60 * 24 * 30 });
  redirect('/admin');
}

export async function logout() {
  (await cookies()).delete(ADMIN_COOKIE);
  redirect('/admin/login');
}

const back = (msg: string, status = 'pending') => redirect(`/admin?status=${status}&msg=${encodeURIComponent(msg)}`);

export async function approve(form: FormData) {
  if (!(await isAdmin())) redirect('/admin/login');
  const id = Number(form.get('id'));
  const sub = await getSubmission(id);
  if (!sub || sub.status !== 'pending') back('That submission was already handled.');
  const edited = String(form.get('data') || '').trim();
  if (edited) {
    try { sub!.data = JSON.parse(edited) as SubmissionData; } catch { back(`#${id}: the edited details aren’t valid JSON.`); }
  }
  let result: string;
  try { result = await applySubmission(sub!); } catch (e) { back(`#${id} not published: ${(e as Error).message}`); return; }
  await setSubmissionStatus(id, 'approved', result);
  if (sub!.practiceId) revalidatePath(`/practice/${sub!.practiceId}`);
  back(`#${id}: ${result}`);
}

/** Publishes every pending automated-research update that found prices. Reports ("not DPC") and results without prices stay for one-by-one review. */
export async function approveResearch(form: FormData) {
  if (!(await isAdmin())) redirect('/admin/login');
  if (form.get('confirm') !== 'yes') back('Tick the box to confirm publishing the researched prices.');
  const subs = (await listSubmissions('pending', 1000)).filter(s => s.data.role?.includes('research') && s.kind === 'update' && s.data.fees);
  let ok = 0; const failed: string[] = [];
  for (const s of subs) {
    try { const r = await applySubmission(s); await setSubmissionStatus(s.id, 'approved', r); ok++; }
    catch (e) { failed.push(`#${s.id} ${s.data.name}: ${(e as Error).message}`); }
  }
  back(`Published ${ok} researched listings.${failed.length ? ` ${failed.length} need a look: ${failed.slice(0, 3).join('; ')}` : ''}`);
}

export async function reject(form: FormData) {
  if (!(await isAdmin())) redirect('/admin/login');
  const id = Number(form.get('id'));
  await setSubmissionStatus(id, 'rejected', String(form.get('why') || 'Rejected'));
  back(`#${id} rejected.`);
}
