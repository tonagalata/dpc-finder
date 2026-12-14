import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, permanentRedirect } from 'next/navigation';
import { SiteFooter, SiteHeader, ZipSearch } from '@/components/Site';
import { breadcrumbLd, itemListLd, ld, PracticeList, priceSentence, priceStats, REF_AGE } from '@/components/Places';
import { practicesInState } from '@/lib/db';
import { CITY_MIN, cityPath, niceCity, slugify, stateFromSlug, statePath, STATES } from '@/lib/places';

export const revalidate = 3600;

type Params = { params: Promise<{ state: string; city: string }> };

async function load(stateSlug: string, citySlug: string) {
  const code = stateFromSlug(stateSlug);
  if (!code) return null;
  const all = await practicesInState(code);
  const local = all.filter(p => p.mode !== 'virtual');
  const here = local.filter(p => slugify(p.city || '') === citySlug);
  // Other cities in the state that have their own page, biggest first.
  const counts = new Map<string, string[]>();
  for (const p of local) {
    const k = slugify(p.city || ''); if (!k || k === citySlug) continue;
    counts.set(k, [...(counts.get(k) ?? []), p.city]);
  }
  const nearby = [...counts.values()].filter(v => v.length >= CITY_MIN).map(v => ({ city: niceCity(v), n: v.length })).sort((a, b) => b.n - a.n).slice(0, 12);
  const virtual = all.filter(p => p.mode === 'virtual');
  return { code, state: STATES[code], city: niceCity(here.map(p => p.city)), here, nearby, virtual };
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { state, city } = await params;
  const d = await load(state, city);
  if (!d || d.here.length < CITY_MIN) return { title: 'City not found' };
  const s = priceStats(d.here);
  return {
    title: `Direct primary care in ${d.city}, ${d.code}: ${d.here.length} practices and prices`,
    description: `Compare ${d.here.length} direct primary care practices in ${d.city}, ${d.state}.${s.median ? ` A ${REF_AGE}-year-old typically pays $${s.median} a month.` : ''} See monthly fees by age and who is taking new patients.`,
    alternates: { canonical: `/direct-primary-care/${state}/${city}` }
  };
}

export default async function CityPage({ params }: Params) {
  const { state, city } = await params;
  const d = await load(state, city);
  if (!d) notFound();
  // Too few practices for a page of its own: the state page lists them.
  if (d.here.length < CITY_MIN) {
    if (d.here.length) permanentRedirect(statePath(d.code));
    notFound();
  }
  const zips = new Map<string, number>();
  for (const p of d.here) if (p.zip) zips.set(p.zip, (zips.get(p.zip) ?? 0) + 1);
  const zip = [...zips.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
  const accepting = d.here.filter(p => p.acc === true).length;
  const crumbs: [string, string][] = [['Direct primary care', '/direct-primary-care'], [d.state, statePath(d.code)], [d.city, cityPath(d.code, d.city)]];

  return (
    <div className="page site">
      <script type="application/ld+json" dangerouslySetInnerHTML={ld([breadcrumbLd(crumbs), itemListLd(`Direct primary care practices in ${d.city}, ${d.code}`, d.here)])} />
      <SiteHeader />
      <main className="pmain wide loc">
        <nav className="crumb" aria-label="Breadcrumb"><Link href="/direct-primary-care">All states</Link><Link href={statePath(d.code)}>{d.state}</Link></nav>
        <h1>Direct primary care in {d.city}, {d.code}</h1>
        <p className="dek">{d.here.length} practices in {d.city}{accepting ? `, ${accepting} taking new patients` : ''}. {priceSentence(d.here, d.city)}</p>
        <div className="locacts">
          {zip && <Link className="btn primary" href={`/find?zip=${zip}`}>See them on the map</Link>}
          <Link className="btn" href={statePath(d.code)}>All of {d.state}</Link>
        </div>

        <h2 className="kicker">Practices in {d.city}</h2>
        <PracticeList list={d.here} showCity={false} />

        {d.virtual.length > 0 && <p className="where">Also: <Link href={`${statePath(d.code)}#virtual`}>{d.virtual.length} virtual practices</Link> are licensed to see patients in {d.state}.</p>}

        {d.nearby.length > 0 && <>
          <h2 className="kicker">Other cities in {d.state}</h2>
          <ul className="placechips">{d.nearby.map(c => <li key={c.city}><Link href={cityPath(d.code, c.city)}>{c.city} <small>{c.n}</small></Link></li>)}</ul>
        </>}

        <h2 className="kicker">Search by ZIP code</h2>
        <ZipSearch id="city" />
        <p className="fine">Prices come from each practice’s website and change over time. Confirm with the practice before you join.</p>
      </main>
      <SiteFooter />
    </div>
  );
}
