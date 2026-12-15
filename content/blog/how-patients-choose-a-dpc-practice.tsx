import Link from 'next/link';
import type { PostMeta } from '@/lib/blog';
import { Figures, Note } from './ui';

export const meta: PostMeta = {
  slug: 'how-patients-choose-a-dpc-practice',
  title: 'How patients choose a DPC practice, and how to make your listing work',
  description: 'For direct primary care practices: what patients compare when they search, what most listings leave out, and seven fixes that bring in more new members.',
  published: '2026-12-14',
  audience: 'Practices',
  minutes: 6
};

export default function Body() {
  return (
    <>
      <p>
        Most patients find a direct primary care practice the same way: they search near home, look at what it would cost
        them, and call the two or three that seem right. Word of mouth still matters, but more and more of those
        first impressions come from a listing they read in under a minute.
      </p>
      <p>
        DPC Finder’s search is built around what patients compare, and we can see what more than 3,000 practices put on
        their listings. The gap between the two is where most practices lose patients.
      </p>
      <Figures items={[['35%', 'of listings post no prices by age'], ['53%', 'don’t say if they’re taking new patients'], ['55%', 'don’t list a joining fee either way']]} />

      <h2>What patients actually do</h2>
      <ol>
        <li><strong>They enter their age.</strong> DPC Finder shows every price at the searcher’s age, so a 52-year-old sees what they’d pay, not your lowest tier.</li>
        <li><strong>They sort or filter by price.</strong> Patients can sort by monthly fee or by first-year cost (twelve months plus your joining fee), and set a price ceiling.</li>
        <li><strong>They filter for “Taking new patients.”</strong> Practices that haven’t said are hidden when that filter is on.</li>
        <li><strong>They compare two or three side by side</strong>, looking at fees, hours, how to reach the doctor and what’s discounted.</li>
        <li><strong>They call or visit your website.</strong> Most people talk to a practice before they join.</li>
      </ol>
      <p>
        Every gap in a listing is a reason to skip it. A listing with no prices reads “Call for price” and sinks to the
        bottom when someone sorts by cost. A listing that doesn’t say whether it’s accepting patients disappears for anyone
        using that filter.
      </p>

      <h2>Seven fixes that make a difference</h2>
      <h3>1. Post your prices by age</h3>
      <p>
        This is the single biggest one. Patients come to DPC because the price is clear. Give each age band its own
        price (for example, 0–17, 18–44, 45–64, 65+) rather than a single “starting at” figure, so every searcher sees
        their real number.
      </p>
      <h3>2. Say whether you’re taking new patients</h3>
      <p>
        If you’re full, say so; you’ll save everyone a phone call. If you have a waitlist, that’s useful to know too. If
        you’re open, say it plainly, because fewer than half of listings do.
      </p>
      <h3>3. State your joining fee, even if it’s zero</h3>
      <p>
        “No joining fee” is a selling point, and many practices don’t mention it. If you do charge one, listing it lets
        patients see an honest first-year cost instead of guessing.
      </p>
      <h3>4. Spell out how patients reach you</h3>
      <p>
        Text, phone, video, email, after-hours: be specific. Direct access is a big part of what patients are paying for.
      </p>
      <h3>5. List what’s discounted</h3>
      <p>
        Wholesale labs, in-office medications and cash imaging prices are real money for patients. One concrete example
        (“lipid panel $6”) beats a general promise.
      </p>
      <h3>6. Add family pricing</h3>
      <p>
        Parents shopping for a household want a total. If you cap family memberships or discount children, put the
        numbers on your listing.
      </p>
      <h3>7. Keep it current</h3>
      <p>
        Prices, hours and staff change. A listing that says it was checked recently earns more trust than one that hasn’t
        been touched in two years.
      </p>

      <h2>Updating your DPC Finder listing</h2>
      <p>
        Listing a practice is free. Open your practice page and choose “Update the listing,” or{' '}
        <Link href="/find?for=practices">add or claim your practice</Link>. We review each change before it goes live, so
        patients can trust what they read.
      </p>
      <Note title="Want more new patients?">
        Partner practices get patient requests the moment they’re sent, already screened for family size, distance,
        budget, HSA and start date, plus employer requests and a monthly report of views, requests and new members. You
        pay only for requests, and search results are never ranked by who pays. <Link href="/find?for=practices">See the options</Link>.
      </Note>
    </>
  );
}
