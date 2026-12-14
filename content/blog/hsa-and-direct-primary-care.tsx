import Link from 'next/link';
import type { PostMeta } from '@/lib/blog';
import { Note } from './ui';

export const meta: PostMeta = {
  slug: 'hsa-and-direct-primary-care',
  title: 'Can you use an HSA for direct primary care? Yes, since 2026',
  description: 'A 2025 federal law lets people with health savings accounts pay direct primary care fees tax-free, up to a monthly limit. What changed and what to check.',
  published: '2026-12-14',
  audience: 'Patients',
  minutes: 5
};

export default function Body() {
  return (
    <>
      <p>
        For years, people with a health savings account (HSA) faced an awkward problem: the IRS treated a direct primary
        care membership as a kind of health plan, which could make you ineligible to contribute to your HSA at all. Many
        people paid for DPC with after-tax money or skipped it.
      </p>
      <p>
        That changed with the federal tax law passed in July 2025. Starting January 1, 2026, a qualifying DPC membership
        no longer disqualifies you from an HSA, and you can pay the fees from your HSA tax-free.
      </p>

      <h2>The rules in brief</h2>
      <ul>
        <li><strong>You can keep contributing to your HSA</strong> while you’re a member of a qualifying DPC practice, as long as you have an HSA-eligible insurance plan.</li>
        <li><strong>DPC fees count as qualified medical expenses</strong>, so you can pay them from your HSA without tax.</li>
        <li><strong>There’s a monthly cap:</strong> $150 for one person and $300 for a family in 2026, adjusted for inflation in later years.</li>
        <li><strong>The membership has to be primary care.</strong> It can’t include procedures that need general anesthesia, prescription drugs other than vaccines, or lab work beyond what a primary care office normally does.</li>
      </ul>

      <h2>Will your practice fit under the cap?</h2>
      <p>
        Most will. Among practices on DPC Finder that post prices, 91% charge a 45-year-old $150 a month or less, and
        about 90% stay at or under $150 even for patients over 65. Family plans vary more, so check the total against the
        $300 family limit.
      </p>
      <p>
        If a membership costs more than the cap, ask the practice how it’s structured. Some split the fee so the primary
        care portion stays under the limit. Don’t assume; the details matter for your tax return.
      </p>

      <h2>Bronze and catastrophic plans now count too</h2>
      <p>
        The same law made bronze and catastrophic plans bought on the health insurance marketplace eligible for an HSA
        starting in 2026. That makes a common pairing simpler: a lower-premium bronze plan for the big risks, an HSA, and
        a DPC membership paid from the HSA for everyday care. Our guide to{' '}
        <Link href="/blog/direct-primary-care-and-health-insurance">DPC and health insurance</Link> explains why that
        combination works.
      </p>

      <h2>How to pay</h2>
      <ol>
        <li>Ask the practice whether it can charge your HSA debit card each month. Most can.</li>
        <li>If not, pay with your own card and reimburse yourself from the HSA. Keep the receipts.</li>
        <li>Lab tests and medications you buy through the practice are usually qualified medical expenses on their own, separate from the membership.</li>
      </ol>

      <Note title="On Medicare?">
        Once you enroll in Medicare you can no longer add money to an HSA, but you can still spend what’s already in it on
        qualified medical expenses. See <Link href="/blog/medicare-and-direct-primary-care">Medicare and direct primary care</Link>.
      </Note>
      <p className="fineprint">
        This is general information, not tax advice. Rules about flexible spending accounts (FSAs) and health
        reimbursement arrangements (HRAs) are different. If your situation is complicated, ask a tax professional or your
        HSA provider.
      </p>
    </>
  );
}
