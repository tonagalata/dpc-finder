'use server';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { acceptInvite, currentClinic, passwordProblem, signIn, signOut } from '@/lib/clinic';
import { clinicSignInBlocked, logAdmin } from '@/lib/auth';
import { setLeadStatus } from '@/lib/leads';
import { ownsPractice, saveListingExtras, setNotify } from '@/lib/partners';
import { isKey, STATUSES, videoEmbed } from '@/lib/screening';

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
  if (isKey(STATUSES, st)) await setLeadStatus(account.id, Number(f.get('id')), st);
  revalidatePath('/clinic', 'layout');
}

export async function toggleAlerts(f: FormData) {
  const { account } = await me();
  await setNotify(account.id, f.get('on') === '1');
  redirect('/clinic/listing?msg=' + encodeURIComponent(f.get('on') === '1' ? 'You’ll get an email for each new request.' : 'Request emails are off. New requests still show in your dashboard.'));
}

const httpsUrl = (v: string) => { try { const u = new URL(v); return u.protocol === 'https:' ? u.toString() : null; } catch { return null; } };
const lines = (v: FormDataEntryValue | null, max: number, len: number) => String(v ?? '').split(/\r?\n/).map(x => x.trim()).filter(Boolean).slice(0, max).map(x => x.slice(0, len));

/** A partner's own changes to its listing. They go live straight away: the listing is verified as theirs. */
export async function saveListing(f: FormData) {
  const { account } = await me();
  const id = String(f.get('practice_id') || '');
  const back = (msg: string) => redirect(`/clinic/listing?msg=${encodeURIComponent(msg)}#p-${encodeURIComponent(id)}`);
  if (!(await ownsPractice(account.id, id))) back('That listing isn’t linked to your account.');

  const photoLines = lines(f.get('photos'), 8, 500);
  const photos = photoLines.map(httpsUrl).filter((x): x is string => !!x);
  if (photos.length < photoLines.length) back('Each photo needs to be a full link starting with https://.');
  const videoRaw = String(f.get('video') || '').trim();
  if (videoRaw && !videoEmbed(videoRaw)) back('Use a YouTube or Vimeo link for the video.');
  const bookingRaw = String(f.get('booking') || '').trim();
  const booking = bookingRaw ? httpsUrl(bookingRaw) : null;
  if (bookingRaw && !booking) back('The booking link needs to start with https://.');
  const prices: [string, string][] = [];
  for (const l of lines(f.get('prices'), 40, 120)) {
    const m = /^(.+?)\s*[:–—-]\s*(.+)$/.exec(l);
    if (!m) back(`Write each price as “Item: price”. This line didn’t match: “${l}”.`);
    prices.push([m![1].trim(), m![2].trim()]);
  }
  const acc = f.get('acc') === 'yes' ? true : f.get('acc') === 'no' ? false : null;

  await saveListingExtras(id, {
    acc, note: String(f.get('note') || '').trim().slice(0, 800) || null, photos, video: videoRaw || null,
    services: lines(f.get('services'), 30, 100), prices, booking
  });
  await logAdmin('listing_self_edit', `${account.name} edited ${id}`);
  revalidatePath(`/practice/${id}`);
  back('Saved. Your listing shows the changes now (search results within a minute).');
}
