import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // The libSQL client loads a native module for local files; keep it out of the bundle.
  serverExternalPackages: ['@libsql/client', 'libsql'],
  poweredByHeader: false,
  async headers() {
    // Signed-in areas: never framed by another site (clickjacking), never cached, never indexed.
    const privateArea = [
      { key: 'X-Frame-Options', value: 'DENY' },
      { key: 'Content-Security-Policy', value: "frame-ancestors 'none'; form-action 'self'; base-uri 'self'" },
      { key: 'Cache-Control', value: 'no-store, max-age=0' },
      { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
      { key: 'Referrer-Policy', value: 'no-referrer' }
    ];
    return [
      {
        source: '/(.*)',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(self)' },
          // Text-and-data-mining opt-out (W3C TDM Reservation Protocol): no mining or AI training without a licence.
          { key: 'tdm-reservation', value: '1' },
          ...(process.env.NODE_ENV === 'production' ? [{ key: 'Strict-Transport-Security', value: 'max-age=31536000' }] : [])
        ]
      },
      ...['/admin', '/admin/:path*', '/clinic', '/clinic/:path*', '/invoice/:path*'].map(source => ({ source, headers: privateArea }))
    ];
  }
};

export default nextConfig;
