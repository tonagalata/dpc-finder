// Turns a US ZIP code into map coordinates using OpenStreetMap Nominatim (cached for 30 days).
export async function GET(_req: Request, { params }: { params: Promise<{ zip: string }> }) {
  const { zip } = await params;
  if (!/^\d{5}$/.test(zip)) return Response.json({ error: 'Enter a 5-digit ZIP code.' }, { status: 400 });
  try {
    const r = await fetch(`https://nominatim.openstreetmap.org/search?format=json&limit=1&country=us&postalcode=${zip}`, {
      headers: { 'User-Agent': 'DPCFinder/2.0 (+https://dpcfinder.org)', 'Accept-Language': 'en' },
      next: { revalidate: 60 * 60 * 24 * 30 }
    });
    const j = await r.json();
    if (!Array.isArray(j) || !j.length) return Response.json({ error: `We couldn’t find ZIP ${zip}.` }, { status: 404 });
    return Response.json({ lat: +j[0].lat, lng: +j[0].lon }, { headers: { 'Cache-Control': 'public, s-maxage=2592000' } });
  } catch {
    return Response.json({ error: 'ZIP lookup is unavailable right now. Try “Use my location”.' }, { status: 502 });
  }
}
