import type { MetadataRoute } from 'next';
import { practiceIds } from '@/lib/db';

// Built on request so deploys don't need the database.
export const dynamic = 'force-dynamic';

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const ids = await practiceIds();
  return [
    { url: 'https://dpcfinder.org/', changeFrequency: 'daily', priority: 1 },
    ...ids.map(({ id, updated }) => ({ url: `https://dpcfinder.org/practice/${id}`, lastModified: new Date(updated.replace(' ', 'T') + 'Z'), changeFrequency: 'monthly' as const, priority: 0.7 }))
  ];
}
