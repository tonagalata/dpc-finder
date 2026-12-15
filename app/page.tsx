import type { Metadata } from 'next';
import Link from 'next/link';
import { permanentRedirect } from 'next/navigation';
import { Icon } from '@/components/Icon';
import { SiteFooter, SiteHeader, ZipSearch } from '@/components/Site';
import { posts } from '@/lib/blog';
import { priceSnapshot, stats } from '@/lib/db';

// Reads live counts and prices from the database on each request.
export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: { absolute: 'DPC Finder: find direct primary care near you and see your price' },
  description: 'Search direct primary care practices by ZIP code. See the monthly fee at your age, what’s included, and whether they’re taking new patients.',
  alternates: { canonical: '/' }
};

const FAQ: [string, string][] = [
  ['What is direct primary care?', 'A way of paying your regular doctor a flat monthly membership instead of billing insurance for each visit. It usually covers unlimited visits, longer appointments and texting or calling your doctor directly.'],
  ['How much does it cost?', 'It depends on your age and the practice. Among practices that post prices, the typical adult membership at 45 is $89 a month, and children’s memberships are often around $50.'],
  ['Do I still need insurance?', 'Almost everyone should keep insurance. DPC covers everyday primary care, not emergencies, hospital stays, surgery or specialists. Many members pair it with a lower-cost, high-deductible plan.'],
  ['Can I pay with an HSA?', 'Yes. Since January 2026, people with a health savings account can pay qualifying DPC fees from it, up to $150 a month for one person or $300 for a family.'],
  ['Does it cost anything to use DPC Finder?', 'No. Searching is free and you don’t need an account. Practices list for free too. Some pay DPC Finder when patients send them a request, but no practice can pay to be shown first.']
];

export default async function Home({ searchParams }: { searchParams: Promise<{ p?: string }> }) {
  // Shared practice links used to be /?p=id; the finder now lives at /find.
  const { p } = await searchParams;
  if (p) permanentRedirect(`/find?p=${encodeURIComponent(p)}`);

  const [s, snap] = await Promise.all([stats(), priceSnapshot(45)]);
  const top = Math.max(1, ...snap.bins.map(b => b[1]));
  const guides = posts();
  const faqLd = {
    '@context': 'https://schema.org', '@type': 'FAQPage',
    mainEntity: FAQ.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } }))
  };
  const siteLd = {
    '@context': 'https://schema.org', '@type': 'WebSite', name: 'DPC Finder', url: 'https://dpcfinder.org/',
    potentialAction: { '@type': 'SearchAction', target: 'https://dpcfinder.org/find?zip={zip}', 'query-input': 'required name=zip' }
  };

  return (
    <div className="page site home">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify([siteLd, faqLd]).replace(/</g, '\\u003c') }} />
      <SiteHeader />

      <main>
        <section className="hhero">
          <div className="hhero-copy">
            <h1>A doctor who knows you, for one flat monthly fee.</h1>
            <p className="lede">
              Direct primary care practices skip insurance billing for everyday care. You pay the practice directly and get
              longer visits, same-week appointments and a doctor you can text.
            </p>
            <ZipSearch id="hero" big />
            <p className="hfine">
              {s.total.toLocaleString('en-US')} practices in {s.states} states. Free to search, no account needed.
            </p>
          </div>

          <figure className="pricecard" aria-labelledby="pc-h">
            <figcaption>
              <h2 id="pc-h">What a 45-year-old pays</h2>
              <p>Monthly membership at {snap.n.toLocaleString('en-US')} practices that post prices</p>
            </figcaption>
            <div className="pc-big"><b>${snap.median}</b><span>typical, per month</span></div>
            <div className="pc-hist" role="img" aria-label={`Most practices charge between $${snap.p25} and $${snap.p75} a month at age 45.`}>
              {snap.bins.map(([from, n]) => (
                <i key={from} className={from >= snap.p25 - 9 && from <= snap.p75 ? 'mid' : ''} style={{ height: `${6 + (n / top) * 94}%` }} />
              ))}
            </div>
            <div className="pc-axis"><span>$20</span><span>$200+</span></div>
            <p className="pc-note">Half of practices charge between <b>${snap.p25}</b> and <b>${snap.p75}</b>. Kids are usually much less.</p>
          </figure>
        </section>

        <section className="hsec covers" aria-labelledby="cov-h">
          <h2 id="cov-h">What the monthly fee covers, and what it doesn’t</h2>
          <p className="sub">DPC isn’t insurance. Knowing where the line falls is the most useful thing before you join.</p>
          <div className="cols">
            <div className="col yes">
              <h3>Usually included</h3>
              <ul>
                <li><Icon name="check" size="sm" />Unlimited office visits, most with no visit fee</li>
                <li><Icon name="check" size="sm" />Appointments of 30 minutes or more</li>
                <li><Icon name="check" size="sm" />Text, call or video your own doctor</li>
                <li><Icon name="check" size="sm" />Check-ups, sick visits and chronic care</li>
                <li><Icon name="check" size="sm" />Labs and medications at near-wholesale prices</li>
              </ul>
            </div>
            <div className="col no">
              <h3>Keep insurance for</h3>
              <ul>
                <li><Icon name="x" size="sm" />Emergency room and ambulance</li>
                <li><Icon name="x" size="sm" />Hospital stays and surgery</li>
                <li><Icon name="x" size="sm" />Specialists</li>
                <li><Icon name="x" size="sm" />MRIs, CT scans and most imaging</li>
              </ul>
              <Link className="more-link" href="/blog/direct-primary-care-and-health-insurance">How people pair DPC with insurance</Link>
            </div>
          </div>
        </section>

        <section className="hsec steps" aria-labelledby="how-h">
          <h2 id="how-h">Picking a practice takes about ten minutes</h2>
          <ol>
            <li>
              <b>Search with your age</b>
              <p>Prices depend on age, so every price you see is the one you’d actually pay. Practices that don’t see patients your age are left out.</p>
            </li>
            <li>
              <b>Compare the first year</b>
              <p>Line up two or three practices side by side: monthly fee, joining fee, hours, and how you reach the doctor.</p>
            </li>
            <li>
              <b>Call and meet them</b>
              <p>Most DPC doctors offer a free meet-and-greet. Ask if they’re taking new patients and what labs cost.</p>
            </li>
          </ol>
          <Link className="btn dark" href="/find">Start a search</Link>
        </section>

        <section className="hsec employers" aria-labelledby="emp-h">
          <div>
            <h2 id="emp-h">Looking for a health benefit for your team?</h2>
            <p>Small businesses offer direct primary care to give employees a doctor they can text, for one predictable cost per person. Tell us about your team and we’ll introduce you to practices nearby.</p>
          </div>
          <Link className="btn primary" href="/employers">DPC for employers</Link>
        </section>

        <section className="hsec forpractices" id="practices" aria-labelledby="pr-h">
          <div className="fp-copy">
            <h2 id="pr-h">Run a direct primary care practice?</h2>
            <p>
              Patients here are already sold on DPC. They compare prices at their age, then ask for an intro call.
              Partners get those requests screened (family size, distance, budget, HSA, start date) and a monthly report
              showing where their new members came from.
            </p>
            <div className="fp-acts">
              <Link className="btn primary" href="/find?for=practices">Add or update your listing</Link>
              <Link className="btn ghost" href="/blog/how-patients-choose-a-dpc-practice">How patients choose</Link>
            </div>
          </div>
          <dl className="fp-facts">
            <div><dt>Free</dt><dd>to list your practice and keep it up to date</dd></div>
            <div><dt>Your price</dt><dd>shown at each patient’s age, so nobody has to call to ask</dd></div>
            <div><dt>Pay per request</dt><dd>as a partner: screened patient and employer requests, a verified listing and a monthly report</dd></div>
          </dl>
        </section>

        <section className="hsec guides" aria-labelledby="g-h">
          <div className="g-head">
            <h2 id="g-h">Guides</h2>
            <Link href="/blog">All guides</Link>
          </div>
          <ul className="postlist grid">
            {guides.filter(g => g.audience === 'Patients').slice(0, 4).map(g => (
              <li key={g.slug}><Link href={`/blog/${g.slug}`}><h3>{g.title}</h3><p>{g.description}</p><span>{g.minutes} min read</span></Link></li>
            ))}
          </ul>
        </section>

        <section className="hsec faq" aria-labelledby="faq-h">
          <h2 id="faq-h">Common questions</h2>
          {FAQ.map(([q, a]) => <details key={q}><summary>{q}</summary><p>{a}</p></details>)}
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
