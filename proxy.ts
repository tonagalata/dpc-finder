import { NextResponse, type NextRequest } from 'next/server';

// Sends signed-out visitors to the right sign-in page. This only checks that a session cookie is present;
// every admin and clinic page and server action verifies the session against the database itself.
const ADMIN_COOKIE = process.env.NODE_ENV === 'production' ? '__Host-dpc_admin' : 'dpc_admin';

export function proxy(req: NextRequest) {
  const path = req.nextUrl.pathname;

  if (path.startsWith('/clinic')) {
    if (path === '/clinic/login' || path.startsWith('/clinic/invite/')) return NextResponse.next();
    if (!req.cookies.get('dpc_clinic')?.value) return NextResponse.redirect(new URL('/clinic/login', req.url));
    return NextResponse.next();
  }

  if (path === '/admin/login') return NextResponse.next();
  if (!req.cookies.get(ADMIN_COOKIE)?.value) return NextResponse.redirect(new URL('/admin/login', req.url));
  return NextResponse.next();
}

export const config = { matcher: ['/admin', '/admin/:path*', '/clinic', '/clinic/:path*'] };
