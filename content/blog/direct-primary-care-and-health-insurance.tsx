import Link from 'next/link';
import type { PostMeta } from '@/lib/blog';
import { Note } from './ui';

export const meta: PostMeta = {
  slug: 'direct-primary-care-and-health-insurance',
  title: 'Do you still need health insurance with direct primary care?',
  description: 'DPC covers everyday care, not emergencies or hospital stays. How members pair a DPC membership with insurance, and which kinds of plans fit best.',
  published: '2026-12-14',
  audience: 'Patients',
  minutes: 6
};

export default function Body() {
  return (
    <>
      <p>
        Short answer: yes, for almost everyone. A direct primary care membership pays for your regular doctor. It
        doesn’t pay for a broken leg in the emergency room, an appendectomy or a week in the hospital. Those are the
        events that cause real financial damage, and insurance is what protects you from them.
      </p>
      <p>
        The good news is that DPC and insurance fit together well, and DPC can make a cheaper insurance plan workable.
      </p>

      <h2>Who pays for what</h2>
      <div className="tablewrap">
        <table>
          <thead><tr><th>Kind of care</th><th>Paid by</th></tr></thead>
          <tbody>
            <tr><th>Check-ups, sick visits, follow-ups</th><td>DPC membership</td></tr>
            <tr><th>Texts and calls with your doctor</th><td>DPC membership</td></tr>
            <tr><th>Routine labs</th><td>You, at the practice’s low cash price</td></tr>
            <tr><th>Generic medications</th><td>You, at the practice’s price, or your insurance at a pharmacy</td></tr>
            <tr><th>Specialists</th><td>Insurance</td></tr>
            <tr><th>MRI, CT and other imaging</th><td>Insurance, or a cash price your practice arranges</td></tr>
            <tr><th>Emergency room and ambulance</th><td>Insurance</td></tr>
            <tr><th>Hospital stays and surgery</th><td>Insurance</td></tr>
          </tbody>
        </table>
      </div>
      <p>
        Your DPC doctor still refers you to specialists and orders imaging. The specialist bills your insurance the usual
        way. A good DPC practice will also help you find the cheaper option, which sometimes means paying cash instead of
        running it through insurance.
      </p>

      <h2>Plans that pair well with DPC</h2>
      <h3>High-deductible plans</h3>
      <p>
        This is the most common pairing. Premiums are lower, and because your doctor visits are covered by the
        membership, you rarely touch the deductible for routine care. You keep the insurance for the big, unlikely
        bills. Since 2026 you can also pay DPC fees from a health savings account; see{' '}
        <Link href="/blog/hsa-and-direct-primary-care">HSAs and direct primary care</Link>.
      </p>
      <h3>Bronze and catastrophic marketplace plans</h3>
      <p>
        If you buy coverage on HealthCare.gov or a state exchange, a bronze or catastrophic plan plus a DPC membership is
        often cheaper than a silver plan on its own, and you get better access to your doctor. Starting in 2026, bronze
        and catastrophic marketplace plans also count as HSA-eligible.
      </p>
      <h3>Employer plans</h3>
      <p>
        Many people keep their employer insurance and add DPC for the access: same-day appointments and a doctor they can
        text. Some employers now offer DPC as a benefit, so ask HR.
      </p>
      <h3>Health care sharing ministries</h3>
      <p>
        Some families pair DPC with a sharing ministry. Be aware that sharing ministries aren’t insurance either, aren’t
        required to pay any particular bill and may exclude pre-existing conditions. Read the guidelines closely.
      </p>

      <h2>What about going without insurance?</h2>
      <p>
        Some people do, usually because insurance is unaffordable for them. DPC on its own is far better than no care at
        all, and the low cash prices for labs and medications help. But one serious accident or diagnosis can cost tens of
        thousands of dollars, and DPC won’t cover it.
      </p>
      <Note title="State coverage rules">
        There’s no federal penalty for going without insurance, but a few places, including California, Massachusetts,
        New Jersey, Rhode Island and Washington, D.C., charge a tax penalty if you don’t have qualifying coverage. A DPC
        membership alone doesn’t count. It also doesn’t qualify you for a special enrollment period if you lose other
        coverage.
      </Note>

      <h2>Hybrid practices</h2>
      <p>
        A few hundred practices on DPC Finder are “hybrid”: they charge a membership and also bill insurance for some
        services. That isn’t bad, but it changes the math, since you may owe copays or deductibles on top of the fee.
        Listings note when a practice bills insurance. Ask exactly what’s billed to insurance before you join.
      </p>

      <h2>Choosing a practice</h2>
      <p>
        Start with practices near home or work, since you’ll want to get there quickly when you’re sick.{' '}
        <Link href="/find">Search by ZIP code</Link> with your age entered so the prices you see are yours.
      </p>
    </>
  );
}
