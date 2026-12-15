import type { Practice, Tier } from './types';

export const money = (n: number) => '$' + Number(n).toLocaleString('en-US');

export function miles(a: [number, number], b: [number, number]): number {
  const r = (x: number) => x * Math.PI / 180, dl = r(b[0] - a[0]), dg = r(b[1] - a[1]);
  const h = Math.sin(dl / 2) ** 2 + Math.cos(r(a[0])) * Math.cos(r(b[0])) * Math.sin(dg / 2) ** 2;
  return 3958.8 * 2 * Math.asin(Math.sqrt(h));
}

/** undefined = no prices posted; null = posted, but not for this age */
export function tierFor(p: Pick<Practice, 'tiers'>, age: number): Tier | null | undefined {
  if (!p.tiers) return undefined;
  return p.tiers.find(t => age >= t[0] && age <= t[1]) ?? null;
}

export const tierLabel = (t: Tier) => (t[0] === 0 && t[1] >= 99) ? 'Any age' : t[1] >= 99 ? `Ages ${t[0]}+` : `Ages ${t[0]}–${t[1]}`;

export const notPosted = (v: string | null | undefined) => !v || v === 'Not posted';

/** A place on Google Maps by its place ID (Maps URLs: free, no API key). */
export const mapsLink = (name: string, placeId: string) =>
  `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(name)}&query_place_id=${encodeURIComponent(placeId)}`;

export function directionsUrl(p: Pick<Practice, 'name' | 'addr'>) {
  return 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(`${p.name} ${p.addr}`);
}

export const telHref = (phone: string) => 'tel:' + phone.replace(/\D/g, '');

export type Enriched = Practice & { f: number | 'na' | null; d: number | null; yr: number | null };

export function enrich(p: Practice, age: number, origin: [number, number] | null): Enriched {
  const t = tierFor(p, age);
  const f = t === undefined ? null : t ? t[2] : 'na';
  return {
    ...p, f,
    d: p.lat == null || p.lng == null || !origin ? null : miles(origin, [p.lat, p.lng]),
    yr: typeof f === 'number' ? f * 12 + (p.start || 0) : null
  };
}
