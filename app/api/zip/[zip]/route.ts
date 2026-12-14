import { zipLookup } from '@/lib/geo';

// Turns a US ZIP code into map coordinates and a state using OpenStreetMap Nominatim (cached for 30 days).
export async function GET(_req: Request, { params }: { params: Promise<{ zip: string }> }) {
  const { zip } = await params;
  if (!/^\d{5}$/.test(zip)) return Response.json({ error: 'Enter a 5-digit ZIP code.' }, { status: 400 });
  try {
    const hit = await zipLookup(zip);
    if (!hit) return Response.json({ error: `We couldn’t find ZIP ${zip}.` }, { status: 404 });
    return Response.json(hit, { headers: { 'Cache-Control': 'public, s-maxage=2592000' } });
  } catch {
    return Response.json({ error: 'ZIP lookup is unavailable right now. Try “Use my location”.' }, { status: 502 });
  }
}
