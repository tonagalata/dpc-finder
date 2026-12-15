'use client';
import { useEffect, useRef, useState } from 'react';
import { mapsLink } from '@/lib/format';

type Review = { author: string; authorUrl: string | null; photo: string | null; rating: number; when: string; text: string; url: string | null };
type Data = { rating: number | null; count: number; url: string | null; reviews: Review[] };

const Stars = ({ n }: { n: number }) => (
  <span className="gstars" role="img" aria-label={`${n.toFixed(1)} out of 5 stars`}>
    {[1, 2, 3, 4, 5].map(i => <i key={i} style={{ '--f': `${Math.max(0, Math.min(1, n - i + 1)) * 100}%` } as React.CSSProperties} />)}
  </span>
);

function Item({ r }: { r: Review }) {
  const [open, setOpen] = useState(false);
  const long = r.text.length > 320;
  return (
    <li className="grev">
      <div className="grev-top">
        {r.photo ? <img src={r.photo} alt="" width={32} height={32} referrerPolicy="no-referrer" loading="lazy" /> : <span className="gav" aria-hidden="true">{r.author.slice(0, 1)}</span>}
        <span>{r.authorUrl ? <a href={r.authorUrl} target="_blank" rel="noopener nofollow">{r.author}</a> : <b>{r.author}</b>}
          <small><Stars n={r.rating} /> {r.when}</small></span>
      </div>
      {r.text && <p className={open || !long ? '' : 'clamp'}>{r.text}</p>}
      {long && <button className="linkbtn" type="button" onClick={() => setOpen(!open)}>{open ? 'Show less' : 'Read more'}</button>}
    </li>
  );
}

/**
 * The practice's Google rating and up to 5 reviews (Google picks which), fetched live from Google (via /api/reviews) only once the section
 * scrolls into view, so a page nobody scrolls costs nothing. Nothing is stored. Shows Google Maps attribution as
 * Google requires.
 */
export default function GoogleReviews({ practiceId, name, placeId, H = 'h3' }: { practiceId: string; name: string; placeId: string; H?: 'h2' | 'h3' }) {
  const ref = useRef<HTMLElement>(null);
  const [data, setData] = useState<Data | null | 'none' | 'error'>(null);

  useEffect(() => {
    setData(null);
    const el = ref.current;
    if (!el) return;
    let cancelled = false;
    const io = new IntersectionObserver(entries => {
      if (!entries.some(e => e.isIntersecting)) return;
      io.disconnect();
      fetch(`/api/reviews/${encodeURIComponent(practiceId)}`)
        .then(async r => (r.status === 204 ? 'none' : r.ok ? (await r.json() as Data) : 'error'))
        .catch(() => 'error' as const)
        .then(d => { if (!cancelled) setData(d); });
    }, { rootMargin: '300px' });
    io.observe(el);
    return () => { cancelled = true; io.disconnect(); };
  }, [practiceId]);

  const link = (data && typeof data === 'object' && data.url) || mapsLink(name, placeId);
  return (
    <section className="sec greviews" ref={ref} aria-busy={data === null}>
      <H>Google reviews</H>
      {data === null ? <div className="gskel" aria-hidden="true"><i /><i /><i /></div>
        : data === 'none' || data === 'error' || (data.rating == null && !data.reviews.length)
          ? <p className="where">{data === 'error' ? 'Google reviews couldn’t be loaded right now.' : 'No Google reviews to show yet.'} <a href={link} target="_blank" rel="noopener">See it on Google Maps</a></p>
          : <>
            {data.rating != null && <p className="gsum"><b>{data.rating.toFixed(1)}</b><Stars n={data.rating} /><span>{data.count.toLocaleString('en-US')} {data.count === 1 ? 'review' : 'reviews'}</span></p>}
            {data.reviews.length > 0 && <ul className="grevs">{data.reviews.map((r, i) => <Item key={i} r={r} />)}</ul>}
            <p className="gattr"><span>Ratings and reviews from Google Maps, shown as written. DPC Finder doesn’t edit or pick them.</span>
              <a href={link} target="_blank" rel="noopener">Read all on Google Maps</a></p>
          </>}
    </section>
  );
}
