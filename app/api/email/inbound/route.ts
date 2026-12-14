import { safeEqual } from '@/lib/auth';
import { receiveEmail } from '@/lib/email';

// Postmark posts every message sent to an @dpcfinder.org address here.
// Set the inbound webhook URL in Postmark to https://postmark:<INBOUND_WEBHOOK_SECRET>@dpcfinder.org/api/email/inbound
export async function POST(req: Request) {
  const secret = process.env.INBOUND_WEBHOOK_SECRET;
  if (!secret || secret.length < 24) return new Response('Inbound email isn’t set up.', { status: 503 });
  const auth = req.headers.get('authorization') || '';
  const basic = auth.startsWith('Basic ') ? Buffer.from(auth.slice(6), 'base64').toString('utf8') : '';
  const given = basic.includes(':') ? basic.slice(basic.indexOf(':') + 1) : new URL(req.url).searchParams.get('key') || '';
  if (!safeEqual(given, secret)) return new Response('Unauthorized', { status: 401, headers: { 'WWW-Authenticate': 'Basic realm="inbound"' } });

  let body: Parameters<typeof receiveEmail>[0];
  try { body = await req.json(); } catch { return new Response('Expected JSON.', { status: 400 }); }
  try {
    const threadId = await receiveEmail(body);
    return Response.json({ ok: true, threadId });
  } catch (e) {
    // A 5xx makes Postmark retry later, so a brief database hiccup doesn't lose mail.
    console.error('inbound email failed', e);
    return new Response('Couldn’t store the message.', { status: 500 });
  }
}
