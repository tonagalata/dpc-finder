import { redirect } from 'next/navigation';
import { currentClinic } from '@/lib/clinic';
import Link from 'next/link';
import { dollars } from '@/lib/partners';
import { dateLabel, isOverdue, listInvoices } from '@/lib/invoices';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Billing', robots: { index: false } };

const MAILTO = 'billing@dpcfinder.org';

/** What the practice owes and has paid. Prices are agreed with DPC Finder directly, so none are shown here. */
export default async function Billing() {
  const me = await currentClinic();
  if (!me) redirect('/clinic/login');
  const invoices = (await listInvoices({ accountId: me.account.id })).filter(i => i.status === 'sent' || i.status === 'paid');
  const due = invoices.filter(i => i.status === 'sent').sort((a, b) => a.dueOn.localeCompare(b.dueOn));
  const paid = invoices.filter(i => i.status === 'paid');
  const owed = due.reduce((t, i) => t + i.amountCents, 0);
  const late = due.some(isOverdue);
  return (
    <>
      <h1>Billing</h1>

      <section className={`card paybox${late ? ' late' : ''}`}>
        {due.length ? <>
          <div className="paysum"><span>{late ? 'Overdue' : 'Amount due'}</span><b>{dollars(owed)}</b>
            <small>{due.length === 1 ? `Invoice ${due[0].number}, due ${dateLabel(due[0].dueOn)}` : `${due.length} invoices, the first due ${dateLabel(due[0].dueOn)}`}</small></div>
          <ul className="paylist">{due.map(i => <li key={i.id}>
            <span><b>{i.number}</b><small>{isOverdue(i) ? 'Overdue since' : 'Due'} {dateLabel(i.dueOn)}</small></span>
            <b>{dollars(i.amountCents)}</b>
            <Link className="btn primary sm" href={`/invoice/${i.token}`} target="_blank">View and pay</Link></li>)}</ul>
          <p className="where">Each invoice says how to pay. Include the invoice number with your payment.</p>
        </> : <div className="paysum"><span>Amount due</span><b>{dollars(0)}</b><small>{paid.length ? 'You’re all paid up. Thank you.' : 'Nothing to pay yet.'}</small></div>}
      </section>

      <section className="sec"><h2>Your plan</h2>
        <p>Your plan is the one you agreed with DPC Finder. Invoices come once a month by email from {MAILTO}.</p>
        <p>Want to change your plan, or have a question about a charge? Email <a href={`mailto:${MAILTO}`}>{MAILTO}</a> or reply to any invoice email.</p>
      </section>

      <section className="sec"><h2>Paid</h2>
        {paid.length ? <div className="tw"><table className="ctab">
          <thead><tr><th>Invoice</th><th>Issued</th><th>Amount</th><th>Paid</th></tr></thead>
          <tbody>{paid.map(i => <tr key={i.id}>
            <td><Link href={`/invoice/${i.token}`} target="_blank"><b>{i.number}</b></Link><small>Receipt</small></td><td>{dateLabel(i.issuedOn)}</td>
            <td><b>{dollars(i.amountCents)}</b></td><td><span className="st inv-paid">Paid</span>{i.paidAt ? <small>{dateLabel(i.paidAt.slice(0, 10))}</small> : null}</td></tr>)}</tbody>
        </table></div> : <p className="where">No payments yet.</p>}
        <p className="where">Open an invoice to print it or save it as a PDF.</p>
      </section>
    </>
  );
}
