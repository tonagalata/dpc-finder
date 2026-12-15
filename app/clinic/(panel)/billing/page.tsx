import { redirect } from 'next/navigation';
import { currentClinic } from '@/lib/clinic';
import Link from 'next/link';
import { dollars, thisMonth } from '@/lib/partners';
import { accountReport } from '@/lib/leads';
import { dateLabel, isOverdue, listInvoices } from '@/lib/invoices';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Billing', robots: { index: false } };

const LABEL = { open: 'Being prepared', sent: 'Due', paid: 'Paid', void: 'Cancelled' };
const MAILTO = 'billing@dpcfinder.org';

export default async function Billing() {
  const me = await currentClinic();
  if (!me) redirect('/clinic/login');
  const { account } = me;
  const [invoices, r] = await Promise.all([listInvoices({ accountId: account.id }), accountReport(account.id, thisMonth())]);
  const soFar = r.now.billedCents + account.planCents;
  return (
    <>
      <h1>Billing</h1>
      <div className="kpis">
        <div className="kpi big"><span>{thisMonth()} so far</span><b>{dollars(soFar)}</b><small>{r.now.billed} billed {r.now.billed === 1 ? 'request' : 'requests'}{account.planCents ? ' plus your monthly plan' : ''}. Invoiced after the month ends.</small></div>
        <div className="kpi"><span>Per patient request</span><b>{dollars(account.leadCents)}</b><small>Intro calls and questions. Waitlist sign-ups are free.</small></div>
        <div className="kpi"><span>Per employer request</span><b>{dollars(account.employerLeadCents)}</b><small>A local business looking for a DPC benefit</small></div>
        {account.planCents > 0 && <div className="kpi"><span>Monthly plan</span><b>{dollars(account.planCents)}</b><small>Verified listing and reports</small></div>}
      </div>
      <p className="where">Prices are set in your agreement with DPC Finder. Requests you mark “Spam or fake” aren’t billed.</p>
      <section className="sec"><h2>Invoices</h2>
        {invoices.some(i => i.status !== 'open' && i.status !== 'void') ? <div className="tw"><table className="ctab">
          <thead><tr><th>Invoice</th><th>Issued</th><th>Due</th><th>Amount</th><th>Status</th></tr></thead>
          <tbody>{invoices.filter(i => i.status === 'sent' || i.status === 'paid').map(i => <tr key={i.id}>
            <td><Link href={`/invoice/${i.token}`} target="_blank"><b>{i.number}</b></Link></td><td>{dateLabel(i.issuedOn)}</td><td>{dateLabel(i.dueOn)}</td><td><b>{dollars(i.amountCents)}</b></td>
            <td><span className={`st inv-${isOverdue(i) ? 'late' : i.status}`}>{isOverdue(i) ? 'Overdue' : LABEL[i.status]}</span>{i.paidAt ? <small>{i.paidAt.slice(0, 10)}</small> : null}</td></tr>)}</tbody>
        </table></div> : <p className="where">No invoices yet. Your first one comes after your first full month.</p>}
        <p className="where">Invoices come by email from {MAILTO}. Open one to print it or save it as a PDF. Questions about a charge? Reply to the invoice email.</p>
      </section>
    </>
  );
}
