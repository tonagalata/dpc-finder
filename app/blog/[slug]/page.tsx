import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { SiteFooter, SiteHeader, ZipSearch } from '@/components/Site';
import { fmtDate, post, posts, related } from '@/lib/blog';

// Every post is known at build time; anything else is a 404.
export const dynamicParams = false;
export function generateStaticParams() {
  return posts().map(p => ({ slug: p.slug }));
}

type Params = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const p = post((await params).slug);
  if (!p) return {};
  return {
    title: p.title,
    description: p.description,
    alternates: { canonical: `/blog/${p.slug}` },
    openGraph: { type: 'article', title: p.title, description: p.description, url: `/blog/${p.slug}`, publishedTime: p.published, modifiedTime: p.updated ?? p.published }
  };
}

export default async function PostPage({ params }: Params) {
  const p = post((await params).slug);
  if (!p) notFound();
  const { Body } = p;
  const url = `https://dpcfinder.org/blog/${p.slug}`;
  const jsonLd = [
    {
      '@context': 'https://schema.org', '@type': 'Article', headline: p.title, description: p.description,
      datePublished: p.published, dateModified: p.updated ?? p.published, mainEntityOfPage: url,
      author: { '@type': 'Organization', name: 'DPC Finder', url: 'https://dpcfinder.org' },
      publisher: { '@type': 'Organization', name: 'DPC Finder', logo: { '@type': 'ImageObject', url: 'https://dpcfinder.org/icon-512.png' } },
      image: 'https://dpcfinder.org/icon-512.png'
    },
    {
      '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'DPC Finder', item: 'https://dpcfinder.org/' },
        { '@type': 'ListItem', position: 2, name: 'Guides', item: 'https://dpcfinder.org/blog' },
        { '@type': 'ListItem', position: 3, name: p.title, item: url }
      ]
    }
  ];

  return (
    <div className="page site">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c') }} />
      <SiteHeader current="blog" />
      <main className="pmain article">
        <p className="crumb"><Link href="/blog">Guides</Link> / {p.audience === 'Patients' ? 'For patients' : 'For practices'}</p>
        <h1>{p.title}</h1>
        <p className="dek">{p.description}</p>
        <p className="byline">DPC Finder · <time dateTime={p.updated ?? p.published}>{fmtDate(p.updated ?? p.published)}</time> · {p.minutes} min read</p>
        <div className="prose"><Body /></div>

        {p.audience === 'Patients' ? (
          <section className="cta">
            <h2>See what you’d pay near you</h2>
            <p>Enter your ZIP code and age. We’ll show practices nearby with the monthly fee at your age.</p>
            <ZipSearch id="post" />
          </section>
        ) : (
          <section className="cta">
            <h2>Is your practice listed?</h2>
            <p>Listing is free. Add your practice or update your prices, hours and availability.</p>
            <Link className="btn primary" href="/find?for=practices">Add or update your listing</Link>
          </section>
        )}

        <section className="more">
          <h2>Keep reading</h2>
          <ul className="postlist compact">
            {related(p.slug).map(r => <li key={r.slug}><Link href={`/blog/${r.slug}`}><h3>{r.title}</h3><span>{r.minutes} min read</span></Link></li>)}
          </ul>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
