import type { ComponentType } from 'react';
import * as whatIs from '@/content/blog/what-is-direct-primary-care';
import * as cost from '@/content/blog/direct-primary-care-cost';
import * as insurance from '@/content/blog/direct-primary-care-and-health-insurance';
import * as hsa from '@/content/blog/hsa-and-direct-primary-care';
import * as concierge from '@/content/blog/direct-primary-care-vs-concierge-medicine';
import * as medicare from '@/content/blog/medicare-and-direct-primary-care';
import * as practices from '@/content/blog/how-patients-choose-a-dpc-practice';

export type PostMeta = {
  slug: string;
  title: string;
  /** Meta description and the line under the title */
  description: string;
  /** ISO date */
  published: string;
  updated?: string;
  audience: 'Patients' | 'Practices';
  minutes: number;
};
export type Post = PostMeta & { Body: ComponentType };

const all: Post[] = [whatIs, cost, insurance, hsa, concierge, medicare, practices].map(m => ({ ...m.meta, Body: m.default }));

export function posts(): Post[] {
  return all;
}
export function post(slug: string): Post | undefined {
  return all.find(p => p.slug === slug);
}
export function related(slug: string, n = 3): Post[] {
  const me = post(slug);
  const same = all.filter(p => p.slug !== slug && p.audience === me?.audience);
  const rest = all.filter(p => p.slug !== slug && p.audience !== me?.audience);
  return [...same, ...rest].slice(0, n);
}
export const fmtDate = (iso: string) =>
  new Date(iso + 'T12:00:00Z').toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
