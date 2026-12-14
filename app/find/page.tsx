import type { Metadata } from 'next';
import Finder from '@/components/Finder';
import { getPractice, stats } from '@/lib/db';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Find direct primary care near you',
  description: 'Search direct primary care practices by ZIP code. See the monthly fee at your age, compare practices side by side, and call in one tap.',
  alternates: { canonical: '/find' }
};

type Search = { p?: string; zip?: string; age?: string; for?: string };

export default async function Find({ searchParams }: { searchParams: Promise<Search> }) {
  const { p, zip, age, for: who } = await searchParams;
  const [s, initial] = await Promise.all([stats(), p ? getPractice(p) : Promise.resolve(null)]);
  const a = Number(age);
  return (
    <Finder
      stats={s}
      initial={initial && initial.status !== 'closed' ? initial : null}
      start={{
        zip: zip && /^\d{5}$/.test(zip) ? zip : undefined,
        age: Number.isInteger(a) && a >= 0 && a <= 110 && age !== '' ? a : undefined,
        practices: who === 'practices'
      }}
    />
  );
}
