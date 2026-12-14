import { AI_BOTS, DATA_BOTS, PREVIEW_BOTS, SEARCH_ENGINES } from '@/lib/bots';

// robots.txt as an allowlist: named search engines and link previews may crawl public pages; every other
// crawler, and every AI or data-collection bot by name, is asked to stay out. proxy.ts enforces the blocks.
const PRIVATE = ['/admin', '/clinic', '/api/', '/invoice/', '/find?'];

export function GET() {
  const lines = [
    '# DPC Finder: https://dpcfinder.org',
    '# Automated collection, scraping and AI training are not permitted. See https://dpcfinder.org/terms',
    '# For data access or partnerships, email hello@dpcfinder.org',
    '',
    ...SEARCH_ENGINES.map(b => `User-agent: ${b}`),
    'Allow: /',
    ...PRIVATE.map(p => `Disallow: ${p}`),
    '',
    ...PREVIEW_BOTS.map(b => `User-agent: ${b}`),
    'Allow: /',
    ...PRIVATE.map(p => `Disallow: ${p}`),
    '',
    ...[...AI_BOTS, ...DATA_BOTS].map(b => `User-agent: ${b}`),
    'Disallow: /',
    '',
    'User-agent: *',
    'Disallow: /',
    '',
    'Sitemap: https://dpcfinder.org/sitemap.xml',
    ''
  ];
  return new Response(lines.join('\n'), { headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'public, max-age=3600' } });
}
