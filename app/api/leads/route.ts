import { addLead, recentLeadsFrom, sponsorOf, visitorOf } from '@/lib/sponsors';

// "Request info" form on sponsored listings. Saved for the clinic's dashboard.
export async function POST(req: Request) {
  let b: Record<string, unknown>;
  try { b = await req.json(); } catch { return Response.json({ error: 'Send the form as JSON.' }, { status: 400 }); }
  if (b.company_site) return Response.json({ ok: true }); // spam trap
  const str = (k: string, max = 200) => (typeof b[k] === 'string' ? (b[k] as string).trim().slice(0, max) : '');
  const practiceId = str('practice_id'), name = str('name'), email = str('email'), phone = str('phone', 40), message = str('message', 1500);
  if (!name) return Response.json({ error: 'Add your name.' }, { status: 400 });
  if (!email && !phone) return Response.json({ error: 'Add an email or phone number so the practice can reach you.' }, { status: 400 });
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return Response.json({ error: 'Check your email address.' }, { status: 400 });
  if (phone && phone.replace(/\D/g, '').length < 10) return Response.json({ error: 'Check your phone number.' }, { status: 400 });
  const accountId = await sponsorOf(practiceId);
  if (!accountId) return Response.json({ error: 'This practice isn’t taking requests through DPC Finder.' }, { status: 400 });
  const { visitor } = visitorOf(req);
  if (await recentLeadsFrom(visitor) >= 5) return Response.json({ error: 'Too many requests. Try again in an hour, or call the practice.' }, { status: 429 });
  await addLead(accountId, practiceId, { name, email: email || null, phone: phone || null, message: message || null }, visitor);
  return Response.json({ ok: true });
}
