import Link from 'next/link';
import { redirect } from 'next/navigation';
import { currentClinic } from '@/lib/clinic';
import { accountPractices, dailySeries, listLeads, monthStats } from '@/lib/sponsors';
import { DailyChart, Kpis, LeadsTable, Shell } from '@/components/Dash';
import { clinicLogout, leadStatus } from './actions';
import { clinicNav } from './nav';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Your sponsorship', robots: { index: false } };

export default async function ClinicHome({ searchParams }: { searchParams: Promise<{ welcome?: string }> }) {
  const me = await currentClinic();
  if (!me) redirect('/clinic/login');
  const { account } = me;
  const { welcome } = await searchParams;
  const [s, series, leads, listings] = await Promise.all([monthStats(account.id), dailySeries(account.id), listLeads(account.id), accountPractices(account.id)]);
  const newLeads = leads.filter(l => l.status === 'new').length;
  const used = account.budgetCents ? s.spendCents / account.budgetCents : 0;

  return (
    <Shell who={me.user.email} nav={clinicNav(newLeads)} current="/clinic" signOut={clinicLogout}>
      <div className="dtop"><h1>{account.name}</h1>
        <span className={`st ${account.status}`}>{account.status === 'active' ? (used >= 1 ? 'Budget reached' : 'Live') : account.status === 'paused' ? 'Paused' : 'On hold'}</span></div>
      {welcome && <p className="notice" role="status">You’re all set. This is where you’ll see clicks and patient requests from DPC Finder.</p>}
      {account.status === 'active' && used >= 1 && <p className="alert"><b>Your monthly budget is used up.</b> Your listing still appears in normal results, but not as sponsored, until next month. <Link href="/clinic/settings">Raise your budget</Link> to keep it running.</p>}
      {account.status === 'paused' && <p className="alert"><b>Your sponsorship is paused.</b> You aren’t being charged. <Link href="/clinic/settings">Turn it back on</Link>.</p>}
      {!listings.length && <p className="alert">No listing is linked to your account yet. DPC Finder will link it for you.</p>}

      <section className="sec"><h2>This month</h2><Kpis s={s} budgetCents={account.budgetCents} cpcCents={account.cpcCents} /><DailyChart series={series} /></section>

      <section className="sec"><h2>Patient requests{newLeads ? <span className="badge">{newLeads} new</span> : null}</h2>
        <p className="where">From the “Request info” button on your listing. Reach out quickly; most people contact more than one practice.</p>
        <LeadsTable leads={leads} action={leadStatus} /></section>

      <section className="sec"><h2>How it works</h2>
        <ul className="ask">
          <li>Your listing appears at the top of results, marked “Sponsored”, for people searching within {account.reachMiles} miles.</li>
          <li>You pay {(account.cpcCents / 100).toLocaleString('en-US', { style: 'currency', currency: 'USD' })} when someone opens your sponsored listing. Repeat clicks from the same person within 24 hours, and bots, are free.</li>
          <li>Calls, website visits, directions and requests are counted as leads, at no extra charge.</li>
          <li>You’re invoiced monthly for paid clicks, never more than your monthly budget.</li>
        </ul></section>
    </Shell>
  );
}
