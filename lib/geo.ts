import 'server-only';

const UA = { 'User-Agent': 'DPCFinder/2.0 (+https://dpcfinder.org)', 'Accept-Language': 'en' };
const NOM = 'https://nominatim.openstreetmap.org';

/** Two-letter state code from a Nominatim address ("US-MD" -> "MD"). */
const code = (a: Record<string, string> | undefined) => {
  const m = /^US-([A-Z]{2})$/.exec(a?.['ISO3166-2-lvl4'] || '');
  return m ? m[1] : null;
};

/** ZIP -> coordinates and state (OpenStreetMap Nominatim, cached 30 days). */
export async function zipLookup(zip: string): Promise<{ lat: number; lng: number; state: string | null } | null> {
  const r = await fetch(`${NOM}/search?format=json&limit=1&country=us&addressdetails=1&postalcode=${zip}`, {
    headers: UA, next: { revalidate: 60 * 60 * 24 * 30 }
  });
  const j = await r.json();
  if (!Array.isArray(j) || !j.length) return null;
  return { lat: +j[0].lat, lng: +j[0].lon, state: code(j[0].address) };
}

/** The US state a point is in, or null if unknown (cached 30 days per ~1 km cell). */
export async function stateAt(lat: number, lng: number): Promise<string | null> {
  try {
    const r = await fetch(`${NOM}/reverse?format=json&zoom=5&addressdetails=1&lat=${lat.toFixed(2)}&lon=${lng.toFixed(2)}`, {
      headers: UA, next: { revalidate: 60 * 60 * 24 * 30 }
    });
    const j = await r.json();
    return code(j?.address);
  } catch {
    return null;
  }
}
