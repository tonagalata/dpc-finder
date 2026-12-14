import Link from 'next/link';
import type { PostMeta } from '@/lib/blog';
import { DataNote, Figures, Note } from './ui';

export const meta: PostMeta = {
  slug: 'direct-primary-care-cost',
  title: 'How much does direct primary care cost? Real prices by age',
  description: 'Typical direct primary care prices by age, from nearly 2,000 practices that post them: monthly fees, joining fees, family plans and what a first year really costs.',
  published: '2026-12-14',
  audience: 'Patients',
  minutes: 6
};

const ROWS: [string, string, string, string][] = [
  ['Age 5', '$30', '$49', '$75'],
  ['Age 16', '$30', '$50', '$75'],
  ['Age 30', '$65', '$85', '$109'],
  ['Age 45', '$75', '$89', '$119'],
  ['Age 60', '$75', '$95', '$120'],
  ['Age 70', '$85', '$100', '$125']
];

export default function Body() {
  return (
    <>
      <p>
        Most direct primary care practices charge by age, so “how much is DPC?” has a different answer for a toddler,
        a 30-year-old and a retiree. We looked at the monthly prices posted by 1,993 practices listed on DPC Finder.
        Here’s what they charge.
      </p>
      <Figures items={[['$89', 'typical monthly fee at age 45'], ['$49', 'typical fee for a child'], ['$80', 'typical joining fee']]} />

      <h2>Monthly prices by age</h2>
      <p>
        The middle column is the median: half of practices charge less, half charge more. The outer columns show the
        range that covers the middle half of practices.
      </p>
      <div className="tablewrap">
        <table>
          <thead><tr><th>Patient</th><th>Lower quarter</th><th>Typical</th><th>Upper quarter</th></tr></thead>
          <tbody>{ROWS.map(r => <tr key={r[0]}><th>{r[0]}</th><td>{r[1]}</td><td><b>{r[2]}</b></td><td>{r[3]}</td></tr>)}</tbody>
        </table>
      </div>
      <p>
        Prices climb with age because older patients tend to need more visits and more time, but the spread is narrow.
        A 70-year-old typically pays only about $15 a month more than a 30-year-old. Very few practices go above $150 a
        month for an adult; at age 45, 91% charge $150 or less.
      </p>

      <h2>Joining fees</h2>
      <p>
        Many practices charge a one-time enrollment fee when you sign up. Of the 1,385 practices that say whether they
        have one, 299 charge nothing. Counting those, the typical joining fee is $80, and $150 is at the high end. Some practices waive it
        for families or during an opening period, so it’s worth asking.
      </p>

      <h2>Family pricing</h2>
      <p>
        845 practices post a family or couple rate. The common patterns are:
      </p>
      <ul>
        <li><strong>A family cap</strong>, such as $250 a month no matter how many children you have.</li>
        <li><strong>Discounted children</strong>, often $10 to $30 a month when at least one parent is a member.</li>
        <li><strong>A couple’s rate</strong> slightly below two individual memberships.</li>
      </ul>
      <p>
        If you’re pricing for a household, add up each person’s fee at their age and then ask about the family rate.
        The difference can be large.
      </p>

      <h2>What a first year really costs</h2>
      <p>
        The number to compare isn’t the monthly fee. It’s the first-year cost: twelve months of membership plus the
        joining fee. For a 45-year-old at practices that post both, the typical first year comes to about{' '}
        <strong>$1,170</strong>, with the middle half of practices between $950 and $1,450. DPC Finder shows this figure
        on every listing that has the numbers, and you can sort by it.
      </p>

      <h2>Costs on top of the membership</h2>
      <p>The membership covers your doctor’s time. Expect to pay separately, at much lower prices than usual, for:</p>
      <ul>
        <li><strong>Lab tests</strong>, which most practices pass through at wholesale cost. Routine panels often cost $5 to $20.</li>
        <li><strong>Medications</strong>, which about half of practices dispense in the office at near-wholesale prices.</li>
        <li><strong>Imaging</strong>, where many practices have negotiated cash prices with local imaging centers.</li>
        <li><strong>Some procedures</strong>, which vary from practice to practice. Ask for the price list.</li>
      </ul>
      <p>
        Most practices don’t charge per visit. Of the 680 that list a visit fee, 600 charge $0.
      </p>

      <h2>Is it worth it?</h2>
      <p>
        Work out what you spend on primary care today. If you have a high-deductible plan, add up what you paid for
        office visits, urgent care, lab work and generic prescriptions last year, then compare it with a year of
        membership. People who see a doctor several times a year, or who need regular labs, often come out ahead. People
        who rarely need a doctor may be paying for access they don’t use, though many say the peace of mind is the point.
      </p>
      <Note title="Paying with an HSA">
        Since January 2026, people with a health savings account can use it to pay DPC fees up to a monthly limit. See{' '}
        <Link href="/blog/hsa-and-direct-primary-care">HSAs and direct primary care</Link>.
      </Note>
      <DataNote />
    </>
  );
}
