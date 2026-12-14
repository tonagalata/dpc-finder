import { practicesNear } from '@/lib/db';
import { stateAt } from '@/lib/geo';
import { liveSponsors } from '@/lib/sponsors';

export async function GET(req: Request) {
  const u = new URL(req.url);
  const lat = Number(u.searchParams.get('lat')), lng = Number(u.searchParams.get('lng'));
  const rad = Math.min(100, Math.max(1, Number(u.searchParams.get('rad')) || 100));
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
    return Response.json({ error: 'Pass lat and lng.' }, { status: 400 });
  }
  // Virtual practices can only treat patients in states where they're licensed, so match the searcher's state.
  const given = (u.searchParams.get('st') || '').toUpperCase();
  const state = /^[A-Z]{2}$/.test(given) ? given : await stateAt(lat, lng);
  const practices = await practicesNear(lat, lng, rad, state);
  const sponsors = await liveSponsors(practices.filter(p => p.status !== 'closed').map(p => p.id));
  for (const p of practices) {
    const s = sponsors.get(p.id);
    if (s) p.sponsor = { tagline: s.tagline, reach: s.reach };
  }
  // Short cache so paused or out-of-budget sponsors drop out quickly.
  return Response.json({ practices, state }, { headers: { 'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=300' } });
}
