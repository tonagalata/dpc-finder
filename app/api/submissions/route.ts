import { createHash } from 'node:crypto';
import { addSubmission, getPractice, recentSubmissionsFrom } from '@/lib/db';
import type { SubmissionData, SubmissionKind } from '@/lib/types';

const FIELDS = ['name', 'street', 'city', 'state', 'zip', 'phone', 'website', 'fees', 'joining_fee', 'accepting', 'care_type', 'hours', 'family', 'doctor', 'details', 'role', 'reason'] as const;
const KINDS: SubmissionKind[] = ['add', 'update', 'report', 'feature'];

export async function POST(req: Request) {
  let body: Record<string, unknown>;
  try { body = await req.json(); } catch { return Response.json({ error: 'Send the form as JSON.' }, { status: 400 }); }

  // Spam trap: real people never see or fill this field.
  if (body.company_site) return Response.json({ ok: true });

  const kind = body.kind as SubmissionKind;
  if (!KINDS.includes(kind)) return Response.json({ error: 'Unknown request type.' }, { status: 400 });

  const data: SubmissionData = {};
  for (const f of FIELDS) {
    const v = body[f];
    if (typeof v === 'string' && v.trim()) data[f] = v.trim().slice(0, f === 'details' || f === 'fees' ? 1500 : 200);
  }
  const practiceId = typeof body.practice_id === 'string' && body.practice_id ? body.practice_id : null;
  if (kind === 'update' || kind === 'report') {
    if (!practiceId || !(await getPractice(practiceId))) return Response.json({ error: 'That listing wasn’t found.' }, { status: 400 });
  }
  if (kind !== 'report' && !data.name) return Response.json({ error: 'Add the practice name.' }, { status: 400 });
  if (kind === 'add' && !/virtual/i.test(data.care_type || '') && (!data.street || !data.city || !data.state || !/^\d{5}/.test(data.zip || ''))) {
    return Response.json({ error: 'Add the full street address, city, state and ZIP so we can put the practice on the map.' }, { status: 400 });
  }
  const contact = typeof body.contact === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.contact.trim()) ? body.contact.trim().slice(0, 200) : null;

  if (kind === 'feature' && !contact) return Response.json({ error: 'Add your email so we can reach you.' }, { status: 400 });
  if (kind === 'feature' && !practiceId && (!data.street || !data.city || !data.state || !/^\d{5}/.test(data.zip || ''))) {
    return Response.json({ error: 'Add the practice’s street address, city, state and ZIP so patients nearby see it.' }, { status: 400 });
  }

  const ip = (req.headers.get('x-nf-client-connection-ip') || req.headers.get('x-forwarded-for') || '').split(',')[0].trim();
  const ipHash = createHash('sha256').update(ip + (process.env.ADMIN_PASSWORD || 'dpc')).digest('hex').slice(0, 32);
  if (await recentSubmissionsFrom(ipHash) >= 10) return Response.json({ error: 'Too many submissions from your connection. Try again in an hour.' }, { status: 429 });

  await addSubmission(kind, practiceId, data, contact, ipHash);
  return Response.json({ ok: true });
}
