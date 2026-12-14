import Link from 'next/link';
import type { PostMeta } from '@/lib/blog';
import { Note } from './ui';

export const meta: PostMeta = {
  slug: 'what-is-direct-primary-care',
  title: 'What is direct primary care? A plain-English guide',
  description: 'Direct primary care (DPC) means paying your doctor a flat monthly fee instead of billing insurance. Here’s what you get, what you don’t, and who it suits.',
  published: '2026-12-14',
  audience: 'Patients',
  minutes: 7
};

export default function Body() {
  return (
    <>
      <p>
        Direct primary care, usually shortened to DPC, is a way of paying for your regular doctor. Instead of a copay at each
        visit and a claim sent to your insurance company, you pay the practice a flat monthly membership. That fee covers
        your primary care: office visits, check-ups, sick visits and staying in touch with your doctor between visits.
      </p>
      <p>
        There’s no insurance company in the middle for that part of your care, so there are no claims, no prior
        authorizations and no surprise bill for a visit. For most adults the membership costs about as much as a phone
        plan. At age 45 the typical posted price is <strong>$89 a month</strong>.
      </p>

      <h2>What the monthly fee usually covers</h2>
      <p>Every practice sets its own terms, but most memberships include:</p>
      <ul>
        <li><strong>Unlimited office visits</strong> with no per-visit charge. Of the practices on DPC Finder that list a visit fee, nearly 9 in 10 charge $0.</li>
        <li><strong>Longer appointments.</strong> Thirty to sixty minutes is common, compared with the 15-minute slots many insurance-based clinics run on.</li>
        <li><strong>Same-day or next-day appointments</strong> when you’re sick.</li>
        <li><strong>Direct contact with your doctor</strong> by text, phone or video. More than 9 in 10 practices that say how you can reach them offer texting.</li>
        <li><strong>Lab tests and medications at near-wholesale prices.</strong> A cholesterol panel that might be billed at well over $100 through insurance often costs a few dollars.</li>
        <li><strong>Basic in-office procedures</strong> such as stitches, skin biopsies or joint injections, often included or at a set price.</li>
      </ul>

      <h2>What it doesn’t cover</h2>
      <p>
        This is the part people most often get wrong. DPC is not health insurance. A membership doesn’t pay for:
      </p>
      <ul>
        <li>emergency room visits or ambulance rides</li>
        <li>hospital stays and surgery</li>
        <li>specialists such as cardiologists or orthopedic surgeons</li>
        <li>MRIs, CT scans and most other imaging (though many practices get you a cash price)</li>
      </ul>
      <p>
        That’s why most members keep an insurance plan for the big things and use DPC for everyday care. Our guide to{' '}
        <Link href="/blog/direct-primary-care-and-health-insurance">DPC and health insurance</Link> covers how people pair
        the two.
      </p>

      <h2>Why doctors run practices this way</h2>
      <p>
        A typical insurance-based family doctor looks after 2,000 or more patients, and a large share of the practice’s
        time goes to billing. A DPC doctor usually caps their practice at a few hundred patients, often 600 to 800. With
        fewer patients and no billing department, they can afford to spend more time with each person and keep the fee
        predictable.
      </p>
      <p>
        The model has grown quickly. About half the practices listed on DPC Finder that give an opening year opened in
        2022 or later.
      </p>

      <h2>Who DPC tends to suit</h2>
      <ul>
        <li><strong>People with high-deductible insurance</strong>, who would otherwise pay full price for visits and labs until they hit the deductible.</li>
        <li><strong>People with ongoing conditions</strong> like diabetes, high blood pressure or thyroid problems, who see a doctor often and need regular labs.</li>
        <li><strong>The self-employed and small business owners</strong>, who are often buying their own insurance.</li>
        <li><strong>Families with young kids</strong>, since children’s memberships are cheap (the typical posted price for a 5-year-old is $49 a month) and you can text the doctor at 9pm.</li>
        <li><strong>Anyone tired of waiting weeks</strong> for an appointment or getting a different clinician every time.</li>
      </ul>
      <p>
        It suits you less well if you rarely see a doctor and have insurance that already covers primary care with low
        copays, or if you need a lot of specialist care that the membership won’t touch.
      </p>

      <h2>How to try it</h2>
      <ol>
        <li><Link href="/find">Search by ZIP code</Link> and enter your age, so you see the price you’d actually pay.</li>
        <li>Shortlist two or three practices and compare the joining fee and first-year cost, not just the monthly price.</li>
        <li>Call or book a free meet-and-greet. Most DPC doctors will do one, and it’s the best way to know if you click.</li>
      </ol>
      <Note title="Questions to ask before you join">
        <ul>
          <li>Are you taking new patients, and how soon could I be seen?</li>
          <li>Is there a joining fee or a minimum commitment?</li>
          <li>What does a basic lab panel cost me? What about common medications?</li>
          <li>How fast do you reply to texts, and who answers after hours?</li>
          <li>What isn’t included, and what do those things cost?</li>
          <li>Do you also bill insurance? (Some “hybrid” practices do.)</li>
        </ul>
      </Note>
    </>
  );
}
