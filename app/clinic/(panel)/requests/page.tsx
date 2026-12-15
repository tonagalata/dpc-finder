import Link from 'next/link';
import { redirect } from 'next/navigation';
import { currentClinic } from '@/lib/clinic';
import { listLeads } from '@/lib/leads';
import { KINDS, STATUSES } from '@/lib/screening';
import { LeadsTable } from '@/components/Dash';
import { leadStatus } from '@/app/clinic/actions';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Requests', robots: { index: false } };

export default async function Requests({ searchParams }: { searchParams: Promise<{ kind?: string; status?: string }> }) {
  const me = await currentClinic();
  if (!me) redirect('/clinic/login');
  const { kind, status } = await searchParams;
  const leads = await listLeads({ accountId: me.account.id, kind, status });
  const qs = (p: { kind?: string; status?: string }) => { const u = new URLSearchParams(Object.entries({ kind, status, ...p }).filter(([, v]) => v) as [string, string][]); return `/clinic/requests${u.size ? `?${u}` : ''}`; };
  return (
    <>
      <h1>Requests</h1>
      <nav className="monthnav" aria-label="Type">
        <Link href={qs({ kind: '' })} aria-current={!kind ? 'page' : undefined}>All</Link>
        {Object.entries(KINDS).map(([k, v]) => <Link key={k} href={qs({ kind: k })} aria-current={kind === k ? 'page' : undefined}>{v}</Link>)}
      </nav>
      <nav className="monthnav" aria-label="Status">
        <Link href={qs({ status: '' })} aria-current={!status ? 'page' : undefined}>Any status</Link>
        {Object.entries(STATUSES).map(([k, v]) => <Link key={k} href={qs({ status: k })} aria-current={status === k ? 'page' : undefined}>{v}</Link>)}
      </nav>
      <LeadsTable leads={leads} action={leadStatus} empty={kind || status ? 'No requests match.' : undefined} />
    </>
  );
}
