import type { Metadata } from 'next';
import Link from 'next/link';
import { SiteFooter, SiteHeader } from '@/components/Site';
import { posts } from '@/lib/blog';

export const metadata: Metadata = {
  title: 'Guides to direct primary care',
  description: 'Plain-English guides to direct primary care: what it is, what it costs by age, how it works with insurance, HSAs and Medicare, and how practices get found.',
  alternates: { canonical: '/blog' }
};

export default function BlogIndex() {
  const list = posts();
  const patients = list.filter(p => p.audience === 'Patients');
  const practices = list.filter(p => p.audience === 'Practices');
  return (
    <div className="page site">
      <SiteHeader current="blog" />
      <main className="pmain blogidx">
        <h1>Guides to direct primary care</h1>
        <p className="dek">Straight answers about how DPC works and what it costs, using real prices from the practices we list.</p>
        <h2 className="kicker">For patients</h2>
        <ul className="postlist">
          {patients.map(p => (
            <li key={p.slug}>
              <Link href={`/blog/${p.slug}`}><h3>{p.title}</h3><p>{p.description}</p><span>{p.minutes} min read</span></Link>
            </li>
          ))}
        </ul>
        <h2 className="kicker">For practices</h2>
        <ul className="postlist">
          {practices.map(p => (
            <li key={p.slug}>
              <Link href={`/blog/${p.slug}`}><h3>{p.title}</h3><p>{p.description}</p><span>{p.minutes} min read</span></Link>
            </li>
          ))}
        </ul>
      </main>
      <SiteFooter />
    </div>
  );
}
