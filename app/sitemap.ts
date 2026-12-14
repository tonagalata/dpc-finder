import type { MetadataRoute } from 'next';
import { practiceIds } from '@/lib/db';
import { posts } from '@/lib/blog';

// Built on request so deploys don't need the database.
export const dynamic = 'force-dynamic';

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const ids = await practiceIds();
  return [
    { url: 'https://dpcfinder.org/', changeFrequency: 'daily', priority: 1 },
    { url: 'https://dpcfinder.org/find', changeFrequency: 'daily', priority: 0.9 },
    { url: 'https://dpcfinder.org/blog', changeFrequency: 'weekly', priority: 0.8 },
    ...posts().map(p => ({ url: `https://dpcfinder.org/blog/${p.slug}`, lastModified: new Date(p.updated ?? p.published), changeFrequency: 'monthly' as const, priority: 0.8 })),
    ...ids.map(({ id, updated }) => ({ url: `https://dpcfinder.org/practice/${id}`, lastModified: new Date(updated.replace(' ', 'T') + 'Z'), changeFrequency: 'monthly' as const, priority: 0.7 }))
  ];
}
