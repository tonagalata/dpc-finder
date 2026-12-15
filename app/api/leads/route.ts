import { addLead, recentLeadsFrom, visitorOf } from '@/lib/leads';
import { BUDGET, COVERAGE, HOUSEHOLD, TIMES, TIMING, isKey } from '@/lib/screening';

// A patient's request to one practice: a question, an intro call or the waitlist, with a few screening answers.
export async function POST(req: Request) {
  let b: Record<string, unknown>;
  try { b = await req.json(); } catch { return Response.json({ error: 'Send the form as JSON.' }, { status: 400 }); }
  if (b.company_site) return Response.json({ ok: true }); // spam trap
  const str = (k: string, max = 200) => (typeof b[k] === 'string' ? (b[k] as string).trim().slice(0, max) : '');
  const int = (k: string, lo: number, hi: number) => { const n = parseInt(str(k, 4), 10); return Number.isFinite(n) && n >= lo && n <= hi ? n : null; };
  const one = <T extends Record<string, string>>(m: T, k: string) => { const v = str(k, 20); return isKey(m, v) ? v : null; };

  const practiceId = str('practice_id', 120), name = str('name', 120), email = str('email'), phone = str('phone', 40), message = str('message', 1500);
  const kind = (['info', 'call', 'waitlist'] as const).find(k => k === b.kind) ?? 'info';
  const zip = str('zip', 5);
  if (!name) return Response.json({ error: 'Add your name.' }, { status: 400 });
  if (!email && !phone) return Response.json({ error: 'Add an email or phone number so the practice can reach you.' }, { status: 400 });
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return Response.json({ error: 'Check your email address.' }, { status: 400 });
  if (phone && phone.replace(/\D/g, '').length < 10) return Response.json({ error: 'Check your phone number.' }, { status: 400 });
  if (zip && !/^\d{5}$/.test(zip)) return Response.json({ error: 'Check your ZIP code.' }, { status: 400 });
  const household = one(HOUSEHOLD, 'household');
  const times = Array.isArray(b.times) ? b.times.filter((t): t is string => (TIMES as readonly string[]).includes(t as string)).join(', ') : '';

  const { visitor } = visitorOf(req);
  if (await recentLeadsFrom(visitor) >= 5) return Response.json({ error: 'Too many requests. Try again in an hour, or call the practice.' }, { status: 429 });
  const r = await addLead({
    practiceId, kind, name, email: email || null, phone: phone || null, zip: zip || null, household,
    people: household === 'family' ? int('people', 2, 15) : household === 'couple' ? 2 : household === 'me' ? 1 : null,
    age: int('age', 0, 110), budget: one(BUDGET, 'budget'), coverage: one(COVERAGE, 'coverage'), timing: one(TIMING, 'timing'),
    times: kind === 'call' && times ? times : null, message: message || null
  }, visitor);
  if ('error' in r) return Response.json({ error: r.error }, { status: 400 });
  return Response.json({ ok: true, booking: r.booking });
}
