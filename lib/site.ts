import 'server-only';
import { headers } from 'next/headers';

/** The site's own address, for links in emails. SITE_URL wins; otherwise the address this request came in on. */
export async function siteOrigin() {
  if (process.env.SITE_URL) return process.env.SITE_URL.replace(/\/$/, '');
  const h = await headers();
  return `${h.get('x-forwarded-proto') || 'https'}://${h.get('x-forwarded-host') || h.get('host')}`;
}
