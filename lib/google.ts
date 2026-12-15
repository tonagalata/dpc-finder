import 'server-only';
import { db } from './db';

/**
 * Google reviews for a practice page. Google's terms let us keep a place ID but not its rating or reviews, so
 * those are fetched from the Places API (New) each time someone opens the reviews, and never stored or cached.
 * Needs GOOGLE_MAPS_API_KEY. Place IDs come from `npm run google:match`, or by hand in /admin → Practices.
 */

export const googleReady = () => !!process.env.GOOGLE_MAPS_API_KEY;

export { mapsLink } from './format';

/** Accepts a bare place ID or a Google Maps link that carries one. */
export function parsePlaceId(input: string): string | null {
  const s = input.trim();
  const m = s.match(/(?:query_place_id=|place_id[:=])([A-Za-z0-9_-]{10,})/) ?? s.match(/^([A-Za-z0-9_-]{10,})$/);
  return m ? m[1] : null;
}

export type GoogleReview = { author: string; authorUrl: string | null; photo: string | null; rating: number; when: string; text: string; url: string | null };
export type GoogleReviews = { rating: number | null; count: number; url: string | null; reviews: GoogleReview[] };

type Raw = {
  rating?: number; userRatingCount?: number; googleMapsUri?: string;
  reviews?: { rating?: number; relativePublishTimeDescription?: string; googleMapsUri?: string; text?: { text?: string }; originalText?: { text?: string };
    authorAttribution?: { displayName?: string; uri?: string; photoUri?: string } }[];
};

/** Live rating and up to 5 reviews. Returns null when Google has nothing for the ID (and forgets the ID, so it's matched again). */
export async function fetchReviews(practiceId: string, placeId: string): Promise<GoogleReviews | null> {
  const key = process.env.GOOGLE_MAPS_API_KEY;
  if (!key) return null;
  const r = await fetch(`https://places.googleapis.com/v1/places/${encodeURIComponent(placeId)}?languageCode=en`, {
    headers: { 'X-Goog-Api-Key': key, 'X-Goog-FieldMask': 'rating,userRatingCount,googleMapsUri,reviews' },
    cache: 'no-store', signal: AbortSignal.timeout(6000)
  });
  if (r.status === 404) {
    // Place IDs can expire. Clear it so the next `npm run google:match` looks the practice up again.
    await db().execute({ sql: `UPDATE practices SET gplace = NULL, gplace_at = NULL WHERE id = ? AND gplace = ?`, args: [practiceId, placeId] });
    return null;
  }
  if (!r.ok) throw new Error(`Places API ${r.status}`);
  const j = await r.json() as Raw;
  return {
    rating: typeof j.rating === 'number' ? j.rating : null, count: j.userRatingCount ?? 0, url: j.googleMapsUri ?? null,
    reviews: (j.reviews ?? []).map(v => ({
      author: v.authorAttribution?.displayName || 'A Google user', authorUrl: v.authorAttribution?.uri ?? null, photo: v.authorAttribution?.photoUri ?? null,
      rating: v.rating ?? 0, when: v.relativePublishTimeDescription ?? '', text: v.text?.text ?? v.originalText?.text ?? '', url: v.googleMapsUri ?? null
    })).filter(v => v.text || v.rating)
  };
}

export async function setPlaceId(practiceId: string, placeId: string | null) {
  await db().execute({ sql: `UPDATE practices SET gplace = ?, gplace_at = datetime('now') WHERE id = ?`, args: [placeId ?? '', practiceId] });
}
