import type { Metadata } from 'next';
import Link from 'next/link';
import { SiteFooter, SiteHeader, ZipSearch } from '@/components/Site';
import { breadcrumbLd, ld } from '@/components/Places';
import { cityCounts, stateCounts } from '@/lib/db';
import { CITY_MIN, cityPath, statePath, STATES } from '@/lib/places';

export const revalidate = 3600;

export const metadata: Metadata = {
  title: 'Direct primary care by state and city',
  description: 'Browse direct primary care practices in every state. See how many practices are near you, what membership costs at your age, and who is taking new patients.',
  alternates: { canonical: '/direct-primary-care' }
};

export default async function StatesIndex() {
  const [states, cities] = await Promise.all([stateCounts(), cityCounts(CITY_MIN)]);
  const listed = states.filter(s => STATES[s.state]);
  const total = listed.reduce((a, s) => a + s.n, 0);
  const big = [...cities].sort((a, b) => b.n - a.n).slice(0, 24);
  return (
    <div className="page site">
      <script type="application/ld+json" dangerouslySetInnerHTML={ld(breadcrumbLd([['Direct primary care', '/direct-primary-care']]))} />
      <SiteHeader />
      <main className="pmain wide loc">
        <h1>Direct primary care by state</h1>
        <p className="dek">{total.toLocaleString('en-US')} practices in {listed.length} states and DC. Pick a state to see its practices, what membership costs and which cities have the most choice.</p>
        <ZipSearch id="idx" />
        <h2 className="kicker">States</h2>
        <ul className="statelist">
          {listed.map(s => <li key={s.state}><Link href={statePath(s.state)}><span>{STATES[s.state]}</span><small>{s.n}</small></Link></li>)}
        </ul>
        <h2 className="kicker">Cities with the most practices</h2>
        <ul className="placechips">
          {big.map(c => <li key={c.state + c.city}><Link href={cityPath(c.state, c.city)}>{c.city}, {c.state} <small>{c.n}</small></Link></li>)}
        </ul>
      </main>
      <SiteFooter />
    </div>
  );
}
