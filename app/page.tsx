import Finder from '@/components/Finder';
import { getPractice, stats } from '@/lib/db';

export const dynamic = 'force-dynamic';

export default async function Home({ searchParams }: { searchParams: Promise<{ p?: string }> }) {
  const { p } = await searchParams;
  const [s, initial] = await Promise.all([stats(), p ? getPractice(p) : Promise.resolve(null)]);
  return <Finder stats={s} initial={initial && initial.status !== 'closed' ? initial : null} />;
}
