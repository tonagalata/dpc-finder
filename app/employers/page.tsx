import type { Metadata } from 'next';
import Link from 'next/link';
import { Icon } from '@/components/Icon';
import { SiteFooter, SiteHeader } from '@/components/Site';
import EmployerForm from '@/components/EmployerForm';

export const metadata: Metadata = {
  title: 'Direct primary care for your employees',
  description: 'Offer your team a doctor they can text, with unlimited visits for one flat monthly fee. Tell us about your company and we’ll introduce you to direct primary care practices nearby.',
  alternates: { canonical: '/employers' }
};

const FAQ: [string, string][] = [
  ['What does it cost?', 'Practices set their own employer prices, usually a flat amount per employee each month, sometimes less for larger groups. The introduction from DPC Finder is free for employers.'],
  ['Does it replace our health insurance?', 'No. DPC covers everyday primary care, not hospital stays, surgery, specialists or the ER. Many employers pair it with a high-deductible plan, or offer it on its own when they can’t offer insurance yet.'],
  ['Can employees use an HSA alongside it?', 'Yes. Since January 2026, a DPC membership no longer stops someone from contributing to a health savings account, and qualifying fees can be paid from one, up to $150 a month for one person or $300 for a family.'],
  ['What happens after I send the form?', 'Within two business days we introduce you to practices near your team that take employer clients. They contact you directly with their pricing. You decide whether to go ahead.']
];

export default function Employers() {
  const faqLd = { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: FAQ.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) };
  return (
    <div className="page site emp">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqLd).replace(/</g, '\\u003c') }} />
      <SiteHeader current="employers" />
      <main>
        <section className="hhero">
          <div className="hhero-copy">
            <h1>A doctor your team can text, for one flat monthly fee.</h1>
            <p className="lede">
              Direct primary care gives employees unlimited visits, same-week appointments and a doctor who answers
              their messages, without copays or claims. Tell us about your team and we’ll introduce you to practices nearby
              that work with employers.
            </p>
            <ul className="emp-points">
              <li><Icon name="check" size="sm" />One predictable cost per employee each month</li>
              <li><Icon name="check" size="sm" />Works alongside a high-deductible plan, an ICHRA, or on its own</li>
              <li><Icon name="check" size="sm" />Free introductions, no obligation</li>
            </ul>
          </div>
          <div id="start"><h2 className="vh">Tell us about your team</h2><EmployerForm /></div>
        </section>

        <section className="hsec steps" aria-labelledby="how-h">
          <h2 id="how-h">How it works</h2>
          <ol>
            <li><b>Tell us about your team</b><p>How many people, where they work, and when you’d like to start. It takes two minutes.</p></li>
            <li><b>Meet practices nearby</b><p>We introduce you to direct primary care practices close to your staff that take employer clients.</p></li>
            <li><b>Choose a plan with them</b><p>Practices send you their employer pricing directly. You sign up with the one that fits.</p></li>
          </ol>
        </section>

        <section className="hsec faq" aria-labelledby="faq-h">
          <h2 id="faq-h">Common questions</h2>
          {FAQ.map(([q, a]) => <details key={q}><summary>{q}</summary><p>{a}</p></details>)}
          <p className="more-guides">New to DPC? Read <Link href="/blog/what-is-direct-primary-care">what it covers</Link> and <Link href="/blog/direct-primary-care-and-health-insurance">how it fits with insurance</Link>.</p>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
