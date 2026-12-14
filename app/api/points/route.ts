import { allPoints } from '@/lib/db';

// All practice locations for the nationwide map: [id, lat, lng, name, city].
export async function GET() {
  const points = await allPoints();
  return Response.json({ points }, { headers: { 'Cache-Control': 'public, s-maxage=3600, stale-while-revalidate=86400' } });
}
