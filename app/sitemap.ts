import type { MetadataRoute } from 'next';
import { cityCounts, practiceIds, stateCounts } from '@/lib/db';
import { posts } from '@/lib/blog';
import { CITY_MIN, cityPath, statePath, STATES } from '@/lib/places';

// Built on request so deploys don't need the database.
export const dynamic = 'force-dynamic';

const SITE = 'https://dpcfinder.org';

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [ids, states, cities] = await Promise.all([practiceIds(), stateCounts(), cityCounts(CITY_MIN)]);
  return [
    { url: `${SITE}/`, changeFrequency: 'daily', priority: 1 },
    { url: `${SITE}/find`, changeFrequency: 'daily', priority: 0.9 },
    { url: `${SITE}/direct-primary-care`, changeFrequency: 'weekly', priority: 0.9 },
    ...states.filter(s => STATES[s.state]).map(s => ({ url: SITE + statePath(s.state), changeFrequency: 'weekly' as const, priority: 0.85 })),
    ...cities.filter(c => STATES[c.state]).map(c => ({ url: SITE + cityPath(c.state, c.city), changeFrequency: 'weekly' as const, priority: 0.8 })),
    { url: `${SITE}/employers`, changeFrequency: 'monthly', priority: 0.8 },
    { url: `${SITE}/blog`, changeFrequency: 'weekly', priority: 0.8 },
    ...posts().map(p => ({ url: `${SITE}/blog/${p.slug}`, lastModified: new Date(p.updated ?? p.published), changeFrequency: 'monthly' as const, priority: 0.8 })),
    ...ids.map(({ id, updated }) => ({ url: `${SITE}/practice/${id}`, lastModified: new Date(updated.replace(' ', 'T') + 'Z'), changeFrequency: 'monthly' as const, priority: 0.7 })),
    { url: `${SITE}/terms`, changeFrequency: 'yearly', priority: 0.2 }
  ];
}
