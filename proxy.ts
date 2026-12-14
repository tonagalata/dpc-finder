import { NextResponse, type NextRequest } from 'next/server';
import { classify } from '@/lib/bots';
import { checkLimits, type Limit } from '@/lib/ratelimit';

// Runs before every page and API request (and before the CDN cache), so it can:
// 1. refuse AI crawlers, data brokers and scripting tools (robots.txt asks; this enforces),
// 2. let the data APIs answer only this site's own pages,
// 3. cap how fast one visitor can pull listings,
// 4. send signed-out visitors to the right sign-in page. That step only checks that a session cookie is present;
//    every admin and clinic page and server action verifies the session against the database itself.
const ADMIN_COOKIE = process.env.NODE_ENV === 'production' ? '__Host-dpc_admin' : 'dpc_admin';
const TERMS = 'https://dpcfinder.org/terms';

/** Always reachable, even for blocked agents: the rules themselves, and the inbound-email webhook. */
const OPEN = /^\/(robots\.txt|terms|sitemap\.xml|api\/email\/)/;
/** JSON the finder loads from its own pages. */
const DATA_API = /^\/api\/(practices|points|zip)(\/|$)/;
/** Pages that carry listing details. */
const LISTING = /^\/(practice|direct-primary-care)(\/|$)/;

const API_LIMITS: Limit[] = [{ bucket: 'api', max: 120, windowSec: 600 }];
const PAGE_LIMITS: Limit[] = [{ bucket: 'pg', max: 120, windowSec: 600 }, { bucket: 'pgd', max: 600, windowSec: 86400 }];
// Search engines crawl from many addresses and slow down on a 429; this only stops abuse of their name.
const SEARCH_LIMITS: Limit[] = [{ bucket: 'pgs', max: 3000, windowSec: 600 }];

function ipOf(req: NextRequest) {
  const h = req.headers;
  return h.get('x-nf-client-connection-ip') || h.get('x-forwarded-for')?.split(',')[0].trim() || h.get('x-real-ip') || 'local';
}

const refuse = (msg: string) =>
  new NextResponse(`${msg}\nAutomated access to DPC Finder is not permitted. See ${TERMS}\n`, { status: 403, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' } });

/** Fetches the finder makes from its own pages: a same-origin fetch, or (older browsers) a same-site Referer. */
function fromOurPages(req: NextRequest) {
  const site = req.headers.get('sec-fetch-site');
  if (site) return site === 'same-origin';
  const ref = req.headers.get('referer');
  try { return !!ref && new URL(ref).host === req.nextUrl.host; } catch { return false; }
}

function tooMany(retryAfter: number, html: boolean) {
  const mins = Math.ceil(retryAfter / 60);
  const body = html
    ? `<!doctype html><meta charset="utf-8"><meta name="robots" content="noindex"><title>Slow down</title><body style="font:17px/1.5 system-ui;max-width:34rem;margin:15vh auto;padding:0 20px;color:#171A3A"><h1>Too many pages too quickly</h1><p>To protect the directory from scraping, each visitor can open a limited number of listings at a time. Please try again in about ${mins} minute${mins === 1 ? '' : 's'}.</p><p><a href="/find">Search by ZIP code</a> · <a href="/terms">Terms of use</a></p>`
    : JSON.stringify({ error: `Too many requests. Try again in about ${mins} minute${mins === 1 ? '' : 's'}.` });
  return new NextResponse(body, { status: 429, headers: { 'Retry-After': String(retryAfter), 'Cache-Control': 'no-store', 'Content-Type': html ? 'text/html; charset=utf-8' : 'application/json' } });
}

export async function proxy(req: NextRequest) {
  const path = req.nextUrl.pathname;

  if (!OPEN.test(path)) {
    const who = classify(req.headers.get('user-agent'));
    if (who === 'blocked') return refuse('This client is blocked.');

    if (DATA_API.test(path)) {
      if (!fromOurPages(req)) return refuse('This API serves dpcfinder.org pages only.');
      const r = await checkLimits(ipOf(req), API_LIMITS);
      if (!r.ok) return tooMany(r.retryAfter, false);
    } else if (LISTING.test(path) && req.method === 'GET') {
      const r = await checkLimits(ipOf(req), who === 'search' ? SEARCH_LIMITS : PAGE_LIMITS);
      if (!r.ok) return tooMany(r.retryAfter, true);
    }
  }

  if (path === '/clinic' || path.startsWith('/clinic/')) {
    if (path === '/clinic/login' || path.startsWith('/clinic/invite/')) return NextResponse.next();
    if (!req.cookies.get('dpc_clinic')?.value) return NextResponse.redirect(new URL('/clinic/login', req.url));
    return NextResponse.next();
  }
  if (path === '/admin' || path.startsWith('/admin/')) {
    if (path === '/admin/login') return NextResponse.next();
    if (!req.cookies.get(ADMIN_COOKIE)?.value) return NextResponse.redirect(new URL('/admin/login', req.url));
  }
  return NextResponse.next();
}

// Everything except build assets and static files.
export const config = {
  matcher: ['/((?!_next/static|_next/image|.*\\.(?:png|jpg|jpeg|gif|webp|svg|ico|woff2?|css|js|map|txt|xml|webmanifest)$).*)']
};
