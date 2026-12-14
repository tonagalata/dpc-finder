import type { Metadata, Viewport } from 'next';
import localFont from 'next/font/local';
import './globals.css';

// Hanken Grotesk, self-hosted (variable weight 100–900)
const hk = localFont({ src: '../node_modules/@fontsource-variable/hanken-grotesk/files/hanken-grotesk-latin-wght-normal.woff2', weight: '100 900', variable: '--font-hk', display: 'swap' });

export const metadata: Metadata = {
  metadataBase: new URL('https://dpcfinder.org'),
  title: { default: 'DPC Finder: direct primary care near you', template: '%s | DPC Finder' },
  description: 'Find direct primary care near you. See what you’d pay at your age, compare practices side by side, and call in one tap.',
  applicationName: 'DPC Finder',
  manifest: '/site.webmanifest',
  icons: { icon: [{ url: '/favicon.ico', sizes: '48x48' }, { url: '/favicon.svg', type: 'image/svg+xml' }], apple: '/apple-touch-icon.png' },
  openGraph: { type: 'website', siteName: 'DPC Finder', locale: 'en_US', images: [{ url: '/og.png', width: 1200, height: 630, alt: 'DPC Finder: find direct primary care near you, and see your price.' }] },
  twitter: { card: 'summary_large_image', images: ['/og.png'] },
  robots: { index: true, follow: true, googleBot: { index: true, follow: true, 'max-image-preview': 'large', 'max-snippet': -1 } },
  formatDetection: { telephone: false },
  category: 'health'
};

export const viewport: Viewport = { themeColor: '#171A3A', width: 'device-width', initialScale: 1, viewportFit: 'cover' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={hk.variable}>
      <body>{children}</body>
    </html>
  );
}
