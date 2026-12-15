import { getPractice } from '@/lib/db';
import { fetchReviews, googleReady } from '@/lib/google';
import { visitorOf } from '@/lib/leads';

// A practice's Google rating and reviews, fetched live from Google for each visitor who opens them.
// Google's terms don't allow storing or caching them, so nothing here is kept, and the response says not to cache it.
// Bots get nothing, so crawlers don't run up Places API charges. proxy.ts rate-limits /api/* per visitor.
const NO_STORE = { 'Cache-Control': 'private, no-store' };

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { bot } = visitorOf(req);
  if (bot || !googleReady()) return new Response(null, { status: 204, headers: NO_STORE });
  const p = await getPractice((await params).id);
  if (!p?.gplace) return new Response(null, { status: 204, headers: NO_STORE });
  try {
    const reviews = await fetchReviews(p.id, p.gplace);
    if (!reviews) return new Response(null, { status: 204, headers: NO_STORE });
    return Response.json(reviews, { headers: NO_STORE });
  } catch {
    return Response.json({ error: 'Google reviews aren’t available right now.' }, { status: 502, headers: NO_STORE });
  }
}
