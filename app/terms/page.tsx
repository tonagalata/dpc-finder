import type { Metadata } from 'next';
import Link from 'next/link';
import { SiteFooter, SiteHeader } from '@/components/Site';

export const metadata: Metadata = {
  title: 'Terms of use',
  description: 'The terms for using DPC Finder, including what you may and may not do with the directory and its data.',
  alternates: { canonical: '/terms' }
};

const UPDATED = 'December 14, 2026';

export default function Terms() {
  return (
    <div className="page site">
      <SiteHeader />
      <main className="pmain prose">
        <h1>Terms of use</h1>
        <p className="where">Last updated {UPDATED}</p>

        <h2>Using DPC Finder</h2>
        <p>DPC Finder (dpcfinder.org) is a free directory that helps people find direct primary care practices. You may use it to look up practices for yourself, your family or the people you help choose care, and to share links to individual listings.</p>

        <h2>The directory and its data</h2>
        <p>We collect, check and organize the listings, prices, hours and other details on this site. That compilation, along with the site’s text, design and code, belongs to DPC Finder and is protected by copyright and database rights. Practice names and trademarks belong to their owners.</p>

        <h2>No scraping or bulk copying</h2>
        <p>Unless we agree otherwise in writing, you may not:</p>
        <ul>
          <li>use bots, crawlers, scrapers, spiders, scripts or any automated means to access, copy, download or collect listings, prices or other data from the site or its APIs;</li>
          <li>copy, republish, sell or redistribute the directory or a substantial part of it, including building a competing directory, dataset, lead list or marketing list from it;</li>
          <li>use the site’s content or data to train, fine-tune or evaluate artificial intelligence or machine learning models;</li>
          <li>get around rate limits, blocks, robots.txt rules or other measures that control access, or hide or disguise who you are while doing so;</li>
          <li>use the contact details on the site to send bulk or unsolicited messages to practices.</li>
        </ul>
        <p>Search engines may crawl and index public pages as permitted by our <a href="/robots.txt">robots.txt</a> file. If you’d like to use the data for research or a partnership, <a href="mailto:hello@dpcfinder.org">write to us</a> first.</p>
        <p>We may block, limit or stop access for anyone who breaks these terms, and we may take further action where the law allows.</p>

        <h2>Information is not medical advice</h2>
        <p>Listings show what practices publish and may be out of date or incomplete. Prices and availability change; confirm the details with a practice before you join. Nothing on this site is medical, legal or financial advice. Direct primary care is not health insurance.</p>

        <h2>How DPC Finder is paid</h2>
        <p>Searching is free. Some practices, called partners, pay DPC Finder for extra services, such as receiving screened requests from patients and employers and a monthly report. No practice can pay to be ranked higher, and paying does not change the information we show about a practice. A “Verified” badge means the practice confirmed it runs the listing; it isn’t an endorsement.</p>
        <h2>Requests you send to a practice</h2>
        <p>When you ask a practice for an intro call, ask a question or join a waitlist, your answers and contact details go to that practice only. If the practice isn’t a partner, we pass your request on to it by email. We don’t sell your details or send them to other practices. Employer requests are shared only with the practices we introduce you to.</p>

        <h2>Practices</h2>
        <p>Practices can ask us to add, correct or remove their listing at any time through the site. By sending us information, you confirm it is accurate and that you may share it.</p>

        <h2>No warranty</h2>
        <p>The site is provided as is. To the extent the law allows, DPC Finder is not liable for decisions made based on the directory or for losses arising from its use.</p>

        <h2>Changes</h2>
        <p>We may update these terms. The date at the top shows when they last changed, and continuing to use the site means you accept the current version.</p>

        <p>Questions? Email <a href="mailto:hello@dpcfinder.org">hello@dpcfinder.org</a> or go back to <Link href="/find">finding a practice</Link>.</p>
      </main>
      <SiteFooter />
    </div>
  );
}
