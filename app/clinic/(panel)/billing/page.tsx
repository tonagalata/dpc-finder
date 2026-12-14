import { redirect } from 'next/navigation';
import { currentClinic } from '@/lib/clinic';
import Link from 'next/link';
import { dollars, monthStats, thisMonth } from '@/lib/sponsors';
import { dateLabel, isOverdue, listInvoices } from '@/lib/invoices';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Billing', robots: { index: false } };

const LABEL = { open: 'Being prepared', sent: 'Due', paid: 'Paid', void: 'Cancelled' };
const MAILTO = 'billing@dpcfinder.org';

export default async function Billing() {
  const me = await currentClinic();
  if (!me) redirect('/clinic/login');
  const { account } = me;
  const [invoices, s] = await Promise.all([listInvoices({ accountId: account.id }), monthStats(account.id)]);
  return (
    <>
      <h1>Billing</h1>
      <div className="kpis">
        <div className="kpi big"><span>{thisMonth()} so far</span><b>{dollars(s.spendCents)}</b><small>{s.clicks} paid clicks at {dollars(account.cpcCents)}. Invoiced after the month ends.</small></div>
        <div className="kpi"><span>Monthly budget</span><b>{dollars(account.budgetCents)}</b><small>You’re never charged more than this in a month.</small></div>
      </div>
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
