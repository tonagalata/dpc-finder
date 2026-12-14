import { NextResponse, type NextRequest } from 'next/server';
import { createHmac, timingSafeEqual } from 'node:crypto';

// Sends signed-out visitors to the right sign-in page. Each page and action also checks the session itself.
export function proxy(req: NextRequest) {
  const path = req.nextUrl.pathname;

  if (path.startsWith('/clinic')) {
    if (path === '/clinic/login' || path.startsWith('/clinic/invite/')) return NextResponse.next();
    if (!req.cookies.get('dpc_clinic')?.value) return NextResponse.redirect(new URL('/clinic/login', req.url));
    return NextResponse.next();
  }

  if (path === '/admin/login') return NextResponse.next();
  const pw = process.env.ADMIN_PASSWORD;
  const want = pw ? createHmac('sha256', pw).update('dpc-finder-admin-v1').digest('hex') : null;
  const got = req.cookies.get('dpc_admin')?.value;
  const ok = !!want && !!got && got.length === want.length && timingSafeEqual(Buffer.from(got), Buffer.from(want));
  if (!ok) return NextResponse.redirect(new URL('/admin/login', req.url));
  return NextResponse.next();
}

export const config = { matcher: ['/admin', '/admin/:path*', '/clinic', '/clinic/:path*'] };
