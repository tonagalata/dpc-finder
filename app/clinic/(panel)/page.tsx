import Link from 'next/link';
import { redirect } from 'next/navigation';
import { currentClinic } from '@/lib/clinic';
import { accountReport, dailySeries, listLeads } from '@/lib/leads';
import { accountPractices, dollars, prevMonth, thisMonth } from '@/lib/partners';
import { monthLabel } from '@/lib/invoices';
import { DailyChart, LeadsTable, ReportKpis } from '@/components/Dash';
import { leadStatus } from '@/app/clinic/actions';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Your report', robots: { index: false } };

export default async function ClinicHome({ searchParams }: { searchParams: Promise<{ welcome?: string; month?: string }> }) {
  const me = await currentClinic();
  if (!me) redirect('/clinic/login');
  const { account } = me;
  const sp = await searchParams;
  const month = sp.month && /^\d{4}-\d{2}$/.test(sp.month) && sp.month <= thisMonth() ? sp.month : thisMonth();
  const listings = await accountPractices(account.id);
  const [r, series, fresh] = await Promise.all([accountReport(account.id, month), dailySeries(listings.map(p => p.id)), listLeads({ accountId: account.id, status: 'new', limit: 5 })]);
  const months: string[] = [thisMonth()];
  for (let i = 0; i < 5; i++) months.push(prevMonth(months.at(-1)!));

  return (
    <>
      <div className="dtop"><h1>{account.name}</h1>{account.status === 'suspended' && <span className="st suspended">On hold</span>}</div>
      {sp.welcome && <p className="notice" role="status">You’re all set. Patient requests for your practice arrive here, and by email.</p>}
      {account.status === 'suspended' && <p className="alert">Your account is on hold, so new requests aren’t being sent to you. Contact DPC Finder to restart it.</p>}
      {!listings.length && <p className="alert">No listing is linked to your account yet. DPC Finder will link it for you.</p>}

      {fresh.length > 0 && <section className="sec"><h2>New requests <span className="badge">{fresh.length}</span></h2>
        <p className="where">Most people contact two or three practices. The first to call back usually gets the patient.</p>
        <LeadsTable leads={fresh} action={leadStatus} />
        <p><Link className="btn" href="/clinic/requests">All requests</Link></p></section>}

      <section className="sec"><h2>{month === thisMonth() ? 'This month so far' : monthLabel(month)}</h2>
        <nav className="monthnav" aria-label="Month">{months.map(m => <Link key={m} href={m === thisMonth() ? '/clinic' : `/clinic?month=${m}`} aria-current={m === month ? 'page' : undefined}>{m === thisMonth() ? 'This month' : monthLabel(m).split(' ')[0]}</Link>)}</nav>
        <ReportKpis now={r.now} prev={r.prev} />
        {month === thisMonth() && <DailyChart series={series} />}
        <p className="where">Each person is counted once a day. When you book an intro call with someone, or they join, set the request to “Intro call booked” or “Joined” so this report shows where your new members came from. A report for each month is emailed to you early the next month.</p>
      </section>

      <section className="sec"><h2>How requests work</h2>
        <ul className="ask">
          <li>Every listing is ranked the same way in search. Patients find you by distance and price, then ask for an intro call or send a question.</li>
          <li>Before a request reaches you, the patient tells us who would join, their ZIP, when they want to start, their coverage and budget, and sees your price at their age.</li>
          <li>{account.leadCents ? `Each patient request costs ${dollars(account.leadCents)}` : 'Patient requests are included in your plan'}{account.employerLeadCents ? `, and each employer request ${dollars(account.employerLeadCents)}` : ''}. Waitlist sign-ups are free. Set fake or spam requests to “Spam or fake” and they won’t be billed.</li>
          <li>When you’re full, switch off “Taking new patients” on <Link href="/clinic/listing">your listing</Link>, and patients join your waitlist instead.</li>
        </ul></section>
    </>
  );
}
