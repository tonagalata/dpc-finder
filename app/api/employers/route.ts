import { addEmployerRequest, visitorOf } from '@/lib/leads';
import { COVERED, EMP_BUDGET, EMP_CURRENT, EMP_TIMING, EMPLOYEES, isKey } from '@/lib/screening';

// A small business asking to be matched with direct primary care practices for its staff (/employers).
export async function POST(req: Request) {
  let b: Record<string, unknown>;
  try { b = await req.json(); } catch { return Response.json({ error: 'Send the form as JSON.' }, { status: 400 }); }
  if (b.company_site) return Response.json({ ok: true }); // spam trap
  const str = (k: string, max = 200) => (typeof b[k] === 'string' ? (b[k] as string).trim().slice(0, max) : '');
  const one = <T extends Record<string, string>>(m: T, k: string) => { const v = str(k, 20); return isKey(m, v) ? v : null; };

  const company = str('company', 160), contactName = str('contact_name', 120), email = str('email'), phone = str('phone', 40), zip = str('zip', 5);
  if (!company) return Response.json({ error: 'Add your company’s name.' }, { status: 400 });
  if (!contactName) return Response.json({ error: 'Add your name.' }, { status: 400 });
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return Response.json({ error: 'Add your work email so practices can reach you.' }, { status: 400 });
  if (phone && phone.replace(/\D/g, '').length < 10) return Response.json({ error: 'Check your phone number.' }, { status: 400 });
  if (!/^\d{5}$/.test(zip)) return Response.json({ error: 'Add the ZIP code where most of your staff work.' }, { status: 400 });
  const size = one(EMPLOYEES, 'employees');

  const { visitor } = visitorOf(req);
  const err = await addEmployerRequest({
    company, contactName, email, phone: phone || null, zip, employees: size ? Number(size) : null, covered: one(COVERED, 'covered'),
    budget: one(EMP_BUDGET, 'budget'), timing: one(EMP_TIMING, 'timing'), current: one(EMP_CURRENT, 'current'), message: str('message', 1500) || null
  }, visitor);
  if (err) return Response.json({ error: err }, { status: 429 });
  return Response.json({ ok: true });
}
