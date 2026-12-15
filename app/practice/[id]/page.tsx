import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { cityPracticeCount, getPractice } from '@/lib/db';
import { CITY_MIN, cityPath, niceCity, stateName, statePath } from '@/lib/places';
import { breadcrumbLd } from '@/components/Places';
import { directionsUrl, money, notPosted, telHref, tierLabel } from '@/lib/format';
import { Icon } from '@/components/Icon';
import { SiteFooter, SiteHeader } from '@/components/Site';
import { LeadButtons, TrackedLink, ViewBeacon } from '@/components/Lead';
import Extras from '@/components/Extras';
import GoogleReviews from '@/components/GoogleReviews';

export const revalidate = 3600;

type Params = { params: Promise<{ id: string }> };

function priceLine(tiers: [number, number, number][] | null) {
  if (!tiers) return null;
  const lo = Math.min(...tiers.map(t => t[2])), hi = Math.max(...tiers.map(t => t[2]));
  return lo === hi ? `$${lo} a month` : `$${lo}–$${hi} a month depending on age`;
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const p = await getPractice((await params).id);
  if (!p) return { title: 'Practice not found' };
  const price = priceLine(p.tiers);
  const where = p.mode === 'virtual' ? 'virtual care' : `${p.addr.split(',').slice(-2, -1)[0]?.trim() || p.city}, ${p.state}`;
  return {
    title: `${p.name}: direct primary care in ${where}`,
    description: `${p.name} is a direct primary care practice${p.mode === 'virtual' ? ' offering virtual care' : ` in ${where}`}.${price ? ` Membership: ${price}.` : ''} See prices, hours and how to join.`,
    alternates: { canonical: `/practice/${p.id}` },
    robots: p.status === 'closed' ? { index: false } : undefined
  };
}

export default async function PracticePage({ params }: Params) {
  const p = await getPractice((await params).id);
  if (!p) notFound();
  const st = stateName(p.state);
  const cityN = st && p.mode !== 'virtual' && p.city ? await cityPracticeCount(p.state!, p.city) : 0;
  const open = p.status !== 'closed';
  const hasCity = !!st && cityN >= CITY_MIN;
  const crumbs: [string, string][] = [['Direct primary care', '/direct-primary-care'],
    ...(st ? [[st, statePath(p.state!)] as [string, string]] : []),
    ...(hasCity ? [[niceCity([p.city]), cityPath(p.state!, p.city)] as [string, string]] : []),
    [p.name, `/practice/${p.id}`]];
  const price = priceLine(p.tiers);
  const facts = ([
    ['Hours', p.hours], ['Reach your doctor', p.talk], ['Discounted for members', p.disc], ['Doctor', p.doc],
    ['Ages seen', p.ages], ['Joining fee', p.start == null ? 'Not posted' : p.start ? money(p.start) : 'None'],
    ['Other fees', p.other], ['Family pricing', p.family]
  ] as [string, string][]).filter(([, v]) => !notPosted(v));
  const jsonLd = {
    '@context': 'https://schema.org', '@type': 'MedicalClinic', name: p.name, url: `https://dpcfinder.org/practice/${p.id}`,
    ...(p.web ? { sameAs: [p.web] } : {}), ...(p.phone ? { telephone: p.phone } : {}),
    ...(p.mode !== 'virtual' ? { address: { '@type': 'PostalAddress', streetAddress: p.addr.split(',').slice(0, -2).join(',').trim(), addressLocality: p.addr.split(',').slice(-2, -1)[0]?.trim(), addressRegion: p.state, postalCode: p.zip, addressCountry: 'US' } } : {}),
    ...(p.lat != null ? { geo: { '@type': 'GeoCoordinates', latitude: p.lat, longitude: p.lng } } : {}),
    medicalSpecialty: 'PrimaryCare',
    ...(p.acc != null ? { isAcceptingNewPatients: p.acc } : {}),
    ...(p.tiers?.length ? { priceRange: price ?? undefined } : {})
  };

  return (
    <div className="page">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify([jsonLd, breadcrumbLd(crumbs)]).replace(/</g, '\\u003c') }} />
      <SiteHeader />
      <main className="pmain">
        <nav className="crumb" aria-label="Breadcrumb">
          {st ? <Link href={statePath(p.state!)}>{st}</Link> : <Link href="/direct-primary-care">All states</Link>}
          {hasCity && <Link href={cityPath(p.state!, p.city)}>{niceCity([p.city])}</Link>}
        </nav>
        <ViewBeacon practiceId={p.id} />
        <h1>{p.name}</h1>
        {p.verified && <p className="tags"><span className="tag ver" title="The practice confirmed it runs this listing and keeps it up to date"><Icon name="check" size="sm" />Verified by the practice</span></p>}
        <p className="where">{p.mode === 'virtual' ? 'Virtual direct primary care' : p.addr}</p>
        {p.status === 'closed' && <div className="alert"><b>This practice has closed.</b> {p.statusNote} <Link href="/find">Find another practice nearby.</Link></div>}
        {p.status === 'unverified' && !p.verified && <div className="alert"><b>{p.listing === 'basic' ? 'New listing.' : 'Check it’s still open.'}</b> {p.listing === 'basic' ? 'We found this practice in public records and haven’t checked its prices or details yet. Call to confirm it offers direct primary care.' : p.statusNote}</div>}
        <div className="hero">
          {price ? <div className="big"><b>{price.split(' ')[0]}</b><span>{price.split(' ').slice(1).join(' ')}</span></div>
            : <div className="big"><b style={{ fontSize: 28 }}>Call for price</b></div>}
          {p.acc != null && <p>{p.acc ? 'Taking new patients.' : 'Not taking new patients right now. Join the waitlist to hear when a spot opens.'}</p>}
        </div>
        <div className="actions">
          {open && <LeadButtons practice={{ id: p.id, name: p.name, acc: p.acc, booking: p.booking }} />}
          {p.phone && <TrackedLink practiceId={p.id} type="call" className="btn" href={telHref(p.phone)}><Icon name="phone" />Call {p.phone}</TrackedLink>}
          {p.web && <TrackedLink practiceId={p.id} type="website" className="btn" href={p.web} target="_blank" rel="noopener"><Icon name="web" />Website</TrackedLink>}
          {p.lat != null && <TrackedLink practiceId={p.id} type="directions" className="btn" href={directionsUrl(p)} target="_blank" rel="noopener"><Icon name="dir" />Directions</TrackedLink>}
          <Link className="btn dark" href={`/find?p=${p.id}`}><Icon name="map" />See it on the map with your price</Link>
        </div>
        {open && <p className="reqnote">Your request goes only to this practice. It’s free, and you don’t have to join.</p>}
        {p.tiers && <section className="sec"><h2>Monthly fee by age</h2><div className="tiers">{p.tiers.map(t => <div key={t.join()} className="tier"><span>{tierLabel(t)}</span><span>${t[2]}/mo</span></div>)}</div></section>}
        <Extras p={p} H="h2" />
        {p.gplace && <GoogleReviews practiceId={p.id} name={p.name} placeId={p.gplace} H="h2" />}
        {facts.length > 0 && <section className="sec"><h2>Good to know</h2><dl className="facts2">{facts.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl></section>}
        {p.note && <section className="sec"><h2>From the practice</h2><p>{p.note}</p></section>}
        <section className="sec"><h2>What direct primary care covers</h2>
          <p>A DPC membership covers primary care from your own doctor for a flat monthly fee, with no insurance billing. It doesn’t cover the ER, hospital stays, surgery, specialists or imaging, and it doesn’t count as health insurance, so most members pair it with an insurance plan.</p></section>
        <p className="more-guides">New to direct primary care? Read <Link href="/blog/what-is-direct-primary-care">what DPC covers</Link> and <Link href="/blog/direct-primary-care-cost">what it costs by age</Link>.</p>
        <p className="src">Details from {p.src}{p.checked ? `, checked ${p.checked}` : ''}.{p.status === 'open' && p.statusChecked ? ` Confirmed open ${p.statusChecked}.` : ''}{p.verified ? ` Verified by the practice ${p.verified.slice(0, 7)}.` : <> Run this practice? <Link href={`/find?p=${p.id}`}>Update the listing</Link>.</>}</p>
      </main>
      <SiteFooter />
    </div>
  );
}
