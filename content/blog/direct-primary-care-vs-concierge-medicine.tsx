import Link from 'next/link';
import type { PostMeta } from '@/lib/blog';

export const meta: PostMeta = {
  slug: 'direct-primary-care-vs-concierge-medicine',
  title: 'Direct primary care vs. concierge medicine: what’s the difference?',
  description: 'Both charge a membership fee for better access to a doctor, but they work differently. How DPC and concierge medicine compare on price, insurance and what’s included.',
  published: '2026-12-14',
  audience: 'Patients',
  minutes: 5
};

export default function Body() {
  return (
    <>
      <p>
        People use the two terms interchangeably, and some practices blur the line themselves. Both involve paying a
        membership fee to a primary care practice in exchange for more time and easier access. The difference is in who
        else gets paid.
      </p>

      <h2>The core difference: insurance</h2>
      <p>
        <strong>Direct primary care</strong> replaces insurance billing for primary care. Your membership is the
        practice’s income for your care. It doesn’t send claims to your insurer for office visits.
      </p>
      <p>
        <strong>Concierge medicine</strong> usually adds a membership fee on top of insurance. The practice still bills
        your insurer (or Medicare) for visits, and the fee pays for the extras: a smaller patient list, longer visits,
        the doctor’s cell number.
      </p>

      <div className="tablewrap">
        <table>
          <thead><tr><th></th><th>Direct primary care</th><th>Concierge medicine</th></tr></thead>
          <tbody>
            <tr><th>Bills insurance for visits</th><td>No</td><td>Usually yes</td></tr>
            <tr><th>Typical fee</th><td>$50–$120 a month</td><td>Often $150–$500 a month, sometimes far more</td></tr>
            <tr><th>How it’s billed</th><td>Monthly</td><td>Often yearly, in advance</td></tr>
            <tr><th>Copays for visits</th><td>Rarely</td><td>Often, through your insurance</td></tr>
            <tr><th>Labs and medications</th><td>Often at near-wholesale cash prices</td><td>Usually billed through insurance</td></tr>
            <tr><th>Who it’s built for</th><td>Broad: families, self-employed, high-deductible plans</td><td>People who want premium access and can pay for it</td></tr>
          </tbody>
        </table>
      </div>
      <p>
        On DPC Finder, the typical membership at age 45 is $89 a month, and most adult prices fall between $75 and $119.
        See <Link href="/blog/direct-primary-care-cost">real DPC prices by age</Link> for the full breakdown.
      </p>

      <h2>Where it gets blurry</h2>
      <p>
        Some practices call themselves concierge but don’t bill insurance and charge DPC-level prices. Others call
        themselves DPC but bill insurance for some services. These are often called hybrid practices, and a few hundred
        of the practices on DPC Finder work this way. Neither label tells you everything. What matters is the answer to
        three questions:
      </p>
      <ol>
        <li>Does the practice bill my insurance for anything? If so, what?</li>
        <li>What’s the total I’ll pay in a year, including joining fees and any annual charges?</li>
        <li>What’s included, and what costs extra?</li>
      </ol>

      <h2>Which is right for you?</h2>
      <p>
        If you want a doctor who knows you, same-day appointments and transparent prices, and you’d rather not run every
        visit through insurance, DPC is usually the better value. If you have generous insurance you want used for
        everything, and you’re willing to pay a premium for extra access, a concierge practice may fit.
      </p>
      <p>
        Either way, compare actual numbers. <Link href="/find">Search practices near you</Link> with your age entered and
        you’ll see the monthly fee, joining fee and first-year cost side by side.
      </p>
    </>
  );
}
