import Link from 'next/link';
import { tierFor } from '@/lib/format';
import type { Practice } from '@/lib/types';

/** The age the location pages quote prices for. */
export const REF_AGE = 40;

/** Typical monthly price at REF_AGE among practices that post prices, plus the middle half. */
export function priceStats(list: Practice[]) {
  const prices = list.map(p => tierFor(p, REF_AGE)?.[2]).filter((x): x is number => typeof x === 'number' && x > 0).sort((a, b) => a - b);
  const q = (f: number) => prices[Math.min(prices.length - 1, Math.max(0, Math.round(f * (prices.length - 1))))];
  return { priced: prices.length, median: prices.length ? q(0.5) : null, p25: prices.length ? q(0.25) : null, p75: prices.length ? q(0.75) : null };
}

export function priceSentence(list: Practice[], where: string) {
  const s = priceStats(list);
  if (!s.median) return `None of the practices in ${where} post their prices yet; call them to ask.`;
  if (s.priced < 4) return `${s.priced === 1 ? 'One practice posts' : `${s.priced} practices post`} prices: a ${REF_AGE}-year-old pays about $${s.median} a month.`;
  return `Among the ${s.priced} that post prices, a ${REF_AGE}-year-old typically pays $${s.median} a month (most fall between $${s.p25} and $${s.p75}).`;
}

const usd = (n: number) => '$' + (Number.isInteger(n) ? n.toLocaleString('en-US') : n.toFixed(2));

function priceText(p: Practice) {
  const t = tierFor(p, REF_AGE);
  if (t) return `${usd(t[2])}/mo at ${REF_AGE}`;
  if (p.tiers?.length) return `From ${usd(Math.min(...p.tiers.map(x => x[2])))}/mo`;
  return 'Prices not posted';
}

export function PracticeList({ list, showCity = true }: { list: Practice[]; showCity?: boolean }) {
  return (
    <ul className="loclist">
      {list.map(p => (
        <li key={p.id}>
          <Link href={`/practice/${p.id}`}>
            <span className="pl-name">{p.name}</span>
            <span className="pl-meta">{p.mode === 'virtual' ? 'Virtual care' : showCity ? p.city : (p.addr.split(',')[0] || p.city)}</span>
            <span className={`pl-price${p.tiers ? '' : ' na'}`}>{priceText(p)}</span>
            {p.acc === true && <span className="pl-acc">Taking new patients</span>}
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** Serializes JSON-LD safely for a <script> tag (escapes "<" so content can't close the tag). */
export const ld = (data: unknown) => ({ __html: JSON.stringify(data).replace(/</g, '\\u003c') });

export function breadcrumbLd(items: [name: string, path: string][]) {
  return {
    '@context': 'https://schema.org', '@type': 'BreadcrumbList',
    itemListElement: items.map(([name, path], i) => ({ '@type': 'ListItem', position: i + 1, name, item: `https://dpcfinder.org${path}` }))
  };
}

export function itemListLd(name: string, list: Practice[]) {
  return {
    '@context': 'https://schema.org', '@type': 'ItemList', name, numberOfItems: list.length,
    itemListElement: list.slice(0, 100).map((p, i) => ({ '@type': 'ListItem', position: i + 1, url: `https://dpcfinder.org/practice/${p.id}`, name: p.name }))
  };
}
