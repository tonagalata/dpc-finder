import Link from 'next/link';
import type { PostMeta } from '@/lib/blog';
import { Note } from './ui';

export const meta: PostMeta = {
  slug: 'medicare-and-direct-primary-care',
  title: 'Medicare and direct primary care: what to know at 65 and over',
  description: 'You can join a direct primary care practice on Medicare. How it works when your doctor has opted out of Medicare, what you’ll pay, and what Medicare still covers.',
  published: '2026-12-14',
  audience: 'Patients',
  minutes: 6
};

export default function Body() {
  return (
    <>
      <p>
        Yes, you can be on Medicare and belong to a direct primary care practice. Plenty of people do, and older patients
        often get the most out of DPC: more time per visit, fewer rushed appointments and a doctor who coordinates
        everything else. But Medicare has its own rules about how doctors may charge you, so it’s worth understanding the
        setup before you join.
      </p>

      <h2>Most DPC doctors have opted out of Medicare</h2>
      <p>
        A doctor can have one of three relationships with Medicare. Most doctors <strong>participate</strong>, billing
        Medicare for your visits. Some are <strong>non-participating</strong> and can charge a bit more. And some have
        formally <strong>opted out</strong>, which means they don’t bill Medicare at all.
      </p>
      <p>
        Many DPC doctors opt out, because it lets them charge a simple membership fee. If you join one of these practices
        you’ll sign a short private contract that says you understand Medicare won’t pay for that doctor’s services and
        you won’t send Medicare a claim for them. That’s normal and expected.
      </p>
      <p>
        A doctor who still bills Medicare generally can’t charge you a membership for services Medicare already covers.
        Some practices handle this by only seeing Medicare patients under different terms, and some don’t take patients
        once they’re on Medicare. Ask before you get attached.
      </p>

      <h2>What Medicare still covers</h2>
      <p>Your Medicare coverage stays in place for everything outside your DPC doctor’s office:</p>
      <ul>
        <li>hospital stays and emergency care (Part A and Part B)</li>
        <li>specialists who accept Medicare</li>
        <li>imaging and outpatient procedures</li>
        <li>prescriptions through your Part D or Medicare Advantage drug plan</li>
      </ul>
      <p>
        You keep paying your Part B premium and any Advantage or supplement premium as usual. The DPC membership is in
        addition to those, not a replacement.
      </p>
      <Note title="Ask about labs and prescriptions">
        Doctors who have opted out can usually still order tests and write prescriptions that Medicare and your drug plan
        will pay for, as long as their opt-out is on file with Medicare. Many DPC practices will also tell you when their
        own cash price for a lab or generic drug is cheaper than your copay. Ask the practice how they handle both.
      </Note>

      <h2>What it costs at 65 and over</h2>
      <p>
        Prices for older patients are a little higher than for younger adults. Among practices on DPC Finder that post
        prices, the typical membership for a 70-year-old is <strong>$100 a month</strong>, and the middle half of
        practices charge between $85 and $125. <Link href="/blog/direct-primary-care-cost">See all prices by age</Link>.
      </p>
      <p>
        Weigh that against what you get. Medicare’s annual wellness visit is free, but it’s a short, structured visit.
        A DPC doctor can spend an hour going through your medications, coordinate with your specialists and answer a text
        when something changes.
      </p>

      <h2>Medicare Advantage</h2>
      <p>
        If you have a Medicare Advantage plan, the same idea applies: an opted-out DPC doctor isn’t in your plan’s network
        and won’t bill it. Your plan still covers hospitals, specialists and drugs under its normal rules, including any
        referral requirements. Check whether your plan needs a referral from an in-network primary care doctor before you
        can see a specialist; if it does, you may need to keep a plan doctor as well.
      </p>

      <h2>Paying with savings</h2>
      <p>
        Once you’re on Medicare you can’t put new money into a health savings account, but you can still spend what’s
        already there on qualified medical expenses. Since 2026, DPC fees up to $150 a month count. Details are in{' '}
        <Link href="/blog/hsa-and-direct-primary-care">our HSA guide</Link>.
      </p>

      <h2>Finding a practice that takes Medicare patients</h2>
      <p>
        On DPC Finder, enter your age when you <Link href="/find">search by ZIP code</Link>. Practices that don’t see
        patients your age are filtered out, and prices are shown for your age. When you call, ask:
      </p>
      <ul>
        <li>Have you opted out of Medicare? What will you ask me to sign?</li>
        <li>Can you order labs and imaging that Medicare will pay for?</li>
        <li>Will my Part D plan fill prescriptions you write?</li>
        <li>What’s the monthly price at my age, and is there a joining fee?</li>
      </ul>
      <p className="fineprint">
        This is general information about how Medicare works with direct primary care, not legal or insurance advice.
        Medicare (1-800-633-4227) or your State Health Insurance Assistance Program can answer questions about your coverage.
      </p>
    </>
  );
}
