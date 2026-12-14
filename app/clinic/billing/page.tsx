import { redirect } from 'next/navigation';
import { currentClinic } from '@/lib/clinic';
import { dollars, listInvoices, monthStats, thisMonth } from '@/lib/sponsors';
import { Shell } from '@/components/Dash';
import { clinicLogout } from '../actions';
import { clinicNav } from '../nav';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Billing', robots: { index: false } };

const LABEL = { open: 'Being prepared', sent: 'Due', paid: 'Paid', void: 'Cancelled' };

export default async function Billing() {
  const me = await currentClinic();
  if (!me) redirect('/clinic/login');
  const { account } = me;
  const [invoices, s] = await Promise.all([listInvoices(account.id), monthStats(account.id)]);
  return (
    <Shell who={me.user.email} nav={clinicNav()} current="/clinic/billing" signOut={clinicLogout}>
      <h1>Billing</h1>
      <div className="kpis">
        <div className="kpi big"><span>{thisMonth()} so far</span><b>{dollars(s.spendCents)}</b><small>{s.clicks} paid clicks at {dollars(account.cpcCents)}. Invoiced after the month ends.</small></div>
        <div className="kpi"><span>Monthly budget</span><b>{dollars(account.budgetCents)}</b><small>You’re never charged more than this in a month.</small></div>
      </div>
      <section className="sec"><h2>Invoices</h2>
        {invoices.length ? <div className="tw"><table className="ctab">
          <thead><tr><th>Month</th><th>Paid clicks</th><th>Amount</th><th>Status</th></tr></thead>
          <tbody>{invoices.filter(i => i.status !== 'void').map(i => <tr key={i.id}><td>{i.month}</td><td>{i.clicks}</td><td><b>{dollars(i.amountCents)}</b></td>
            <td><span className={`st inv-${i.status}`}>{LABEL[i.status]}</span>{i.paidAt ? <small>{i.paidAt.slice(0, 10)}</small> : null}</td></tr>)}</tbody>
        </table></div> : <p className="where">No invoices yet. Your first one comes after your first full month.</p>}
        <p className="where">Invoices are sent by DPC Finder by email. Questions about a charge? Reply to the invoice.</p>
      </section>
    </Shell>
  );
}
