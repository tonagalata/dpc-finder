import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { SiteFooter, SiteHeader, ZipSearch } from '@/components/Site';
import { breadcrumbLd, itemListLd, ld, PracticeList, priceSentence, priceStats, REF_AGE } from '@/components/Places';
import { practicesInState } from '@/lib/db';
import { CITY_MIN, cityPath, niceCity, slugify, stateFromSlug, STATES } from '@/lib/places';
import type { Practice } from '@/lib/types';

export const revalidate = 3600;

type Params = { params: Promise<{ state: string }> };

async function load(slug: string) {
  const code = stateFromSlug(slug);
  if (!code) return null;
  const all = await practicesInState(code);
  if (!all.length) return null;
  const local = all.filter(p => p.mode !== 'virtual'), virtual = all.filter(p => p.mode === 'virtual');
  const byCity = new Map<string, Practice[]>();
  for (const p of local) {
    const key = slugify(p.city || 'other');
    byCity.set(key, [...(byCity.get(key) ?? []), p]);
  }
  const cities = [...byCity.values()].map(list => ({ city: niceCity(list.map(p => p.city)) || 'Other', list }))
    .sort((a, b) => a.city.localeCompare(b.city));
  return { code, name: STATES[code], all, local, virtual, cities };
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const d = await load((await params).state);
  if (!d) return { title: 'State not found' };
  const s = priceStats(d.all);
  return {
    title: `Direct primary care in ${d.name}: ${d.all.length} practices and prices`,
    description: `Compare ${d.all.length} direct primary care practices in ${d.name}.${s.median ? ` A ${REF_AGE}-year-old typically pays $${s.median} a month.` : ''} See prices by age, who is taking new patients, and how to join.`,
    alternates: { canonical: `/direct-primary-care/${(await params).state}` }
  };
}

export default async function StatePage({ params }: Params) {
  const slug = (await params).state;
  const d = await load(slug);
  if (!d) notFound();
  const s = priceStats(d.all);
  const accepting = d.all.filter(p => p.acc === true).length;
  const hubs = d.cities.filter(c => c.list.length >= CITY_MIN).sort((a, b) => b.list.length - a.list.length);
  // Towns with one or two practices share one grid, each card naming its town.
  const towns = d.cities.filter(c => c.list.length < CITY_MIN).flatMap(c => c.list.map(p => ({ ...p, city: c.city })));
  const faq: [string, string][] = [
    [`How much does direct primary care cost in ${d.name}?`, s.median
      ? `Among the ${s.priced} ${d.name} practices that post prices, a ${REF_AGE}-year-old typically pays $${s.median} a month, and most charge between $${s.p25} and $${s.p75}. Children and young adults usually pay less; some practices also charge a one-time joining fee.`
      : `Most ${d.name} practices don’t post prices online yet. Nationally, adult memberships usually cost $50 to $150 a month.`],
    [`How many direct primary care practices are in ${d.name}?`, `DPC Finder lists ${d.all.length} practices for ${d.name}: ${d.local.length} with an office you can visit${d.virtual.length ? ` and ${d.virtual.length} virtual practices licensed to treat patients there` : ''}.${accepting ? ` ${accepting} say they are taking new patients.` : ''}`],
    ['Can I pay for direct primary care with an HSA?', 'Yes. Since January 2026, qualifying direct primary care fees can be paid from a health savings account, up to $150 a month for one person or $300 for a family.']
  ];
  const faqLd = { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: faq.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) };
  const crumbs: [string, string][] = [['Direct primary care', '/direct-primary-care'], [d.name, `/direct-primary-care/${slug}`]];

  return (
    <div className="page site">
      <script type="application/ld+json" dangerouslySetInnerHTML={ld([breadcrumbLd(crumbs), itemListLd(`Direct primary care practices in ${d.name}`, d.all), faqLd])} />
      <SiteHeader />
      <main className="pmain wide loc">
        <nav className="crumb" aria-label="Breadcrumb"><Link href="/direct-primary-care">All states</Link></nav>
        <h1>Direct primary care in {d.name}</h1>
        <p className="dek">{d.local.length} practices with an office in {d.name}{d.virtual.length ? `, plus ${d.virtual.length} virtual practices licensed here` : ''}. {priceSentence(d.all, d.name)}</p>
        <ZipSearch id="st" />

        {hubs.length > 0 && <>
          <h2 className="kicker">Cities</h2>
          <ul className="placechips">{hubs.map(c => <li key={c.city}><Link href={cityPath(d.code, c.city)}>{c.city} <small>{c.list.length}</small></Link></li>)}</ul>
        </>}

        <h2 className="kicker">Practices in {d.name}</h2>
        {hubs.map(c => (
          <section key={c.city} className="citygroup">
            <h3><Link href={cityPath(d.code, c.city)}>{c.city}</Link><small>{c.list.length} practices</small></h3>
            <PracticeList list={c.list} showCity={false} />
          </section>
        ))}
        {towns.length > 0 && (
          <section className="citygroup">
            <h3>{hubs.length ? 'Other towns' : `Across ${d.name}`}</h3>
            <PracticeList list={towns} />
          </section>
        )}

        {d.virtual.length > 0 && <>
          <h2 className="kicker" id="virtual">Virtual practices licensed in {d.name}</h2>
          <PracticeList list={d.virtual} />
        </>}

        <h2 className="kicker">Common questions</h2>
        <div className="faq">{faq.map(([q, a]) => <details key={q}><summary>{q}</summary><p>{a}</p></details>)}</div>
        <p className="fine">Prices come from each practice’s website and change over time. Confirm with the practice before you join.</p>
      </main>
      <SiteFooter />
    </div>
  );
}
