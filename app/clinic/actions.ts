'use server';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { acceptInvite, currentClinic, passwordProblem, signIn, signOut } from '@/lib/clinic';
import { clinicSignInBlocked, logAdmin } from '@/lib/auth';
import { setLeadStatus, updateAccountSelf } from '@/lib/sponsors';

export async function clinicLogin(_: string | null, f: FormData): Promise<string | null> {
  await new Promise(r => setTimeout(r, 250 + Math.random() * 250));
  const email = String(f.get('email') || '').trim().toLowerCase().slice(0, 200);
  if (await clinicSignInBlocked(email)) {
    await logAdmin('clinic_login_blocked', email);
    return 'Too many attempts. Try again in 15 minutes, or ask DPC Finder for a new invite link.';
  }
  const err = await signIn(email, String(f.get('password') || ''));
  if (err) { await logAdmin('clinic_login_failed', email); return err; }
  redirect('/clinic');
}

export async function clinicLogout() {
  await signOut();
  redirect('/clinic/login');
}

export async function setPassword(_: string | null, f: FormData): Promise<string | null> {
  const pw = String(f.get('password') || ''), again = String(f.get('again') || '');
  const problem = passwordProblem(pw); if (problem) return problem;
  if (pw !== again) return 'The two passwords don’t match.';
  const err = await acceptInvite(String(f.get('token') || ''), pw);
  if (err) return err;
  redirect('/clinic?welcome=1');
}

async function me() { const c = await currentClinic(); if (!c) redirect('/clinic/login'); return c!; }

export async function leadStatus(f: FormData) {
  const { account } = await me();
  const st = String(f.get('status'));
  if (['new', 'contacted', 'closed'].includes(st)) await setLeadStatus(account.id, Number(f.get('id')), st as 'new' | 'contacted' | 'closed');
  revalidatePath('/clinic');
}

export async function updateSponsorship(f: FormData) {
  const { account } = await me();
  const budget = Math.round(parseFloat(String(f.get('budget') || '').replace(/[^\d.]/g, '')) * 100);
  if (!Number.isFinite(budget) || budget < account.cpcCents) redirect('/clinic/settings?msg=' + encodeURIComponent(`Set a monthly budget of at least ${(account.cpcCents / 100).toFixed(2)} dollars (one click).`));
  const tagline = String(f.get('tagline') || '').trim().slice(0, 90) || null;
  await updateAccountSelf(account.id, { tagline, budgetCents: budget });
  redirect('/clinic/settings?msg=' + encodeURIComponent('Saved. Changes show on DPC Finder within a minute.'));
}

export async function toggleSponsorship(f: FormData) {
  const { account } = await me();
  if (account.status === 'suspended') redirect('/clinic/settings?msg=' + encodeURIComponent('Your sponsorship is on hold. Contact DPC Finder to restart it.'));
  const status = f.get('to') === 'paused' ? 'paused' : 'active';
  await updateAccountSelf(account.id, { status });
  redirect('/clinic/settings?msg=' + encodeURIComponent(status === 'paused' ? 'Sponsorship paused. You won’t be charged while it’s paused.' : 'Sponsorship is live again.'));
}
