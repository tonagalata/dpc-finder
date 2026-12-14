import { redirect } from 'next/navigation';
import { isAdmin } from '@/lib/auth';
import { dollars, listInvoices, thisMonth } from '@/lib/sponsors';
import { Shell } from '@/components/Dash';
import { adminNav } from '../nav';
import { logout } from '../actions';
import { invoiceAll } from '../sponsors/actions';
import InvoiceTable from '../sponsors/InvoiceTable';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Invoices', robots: { index: false } };

const lastMonth = () => { const d = new Date(); d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() - 1); return d.toISOString().slice(0, 7); };

export default async function Invoices({ searchParams }: { searchParams: Promise<{ msg?: string }> }) {
  if (!(await isAdmin())) redirect('/admin/login');
  const { msg } = await searchParams;
  const all = await listInvoices();
  const owed = all.filter(i => i.status === 'open' || i.status === 'sent').reduce((t, i) => t + i.amountCents, 0);
  const paid = all.filter(i => i.status === 'paid').reduce((t, i) => t + i.amountCents, 0);
  return (
    <Shell who="Admin" nav={await adminNav()} current="/admin/invoices" signOut={logout}>
      <h1>Invoices</h1>
      <p className="where">At the start of each month, create invoices for the month before, send them from your own billing tool, then mark them sent and paid here. Clinics see the same status in their dashboard.</p>
      {msg && <p className="notice" role="status">{msg}</p>}
      <div className="kpis"><div className="kpi big"><span>Outstanding</span><b>{dollars(owed)}</b></div><div className="kpi"><span>Collected</span><b>{dollars(paid)}</b></div></div>
      <form action={invoiceAll} className="searchrow">
        <label className="f"><span>Month</span><input name="month" type="month" defaultValue={lastMonth()} max={thisMonth()} /></label>
        <button className="btn primary" type="submit">Create invoices for every sponsor</button>
      </form>
      {all.length ? <InvoiceTable invoices={all} back="/admin/invoices" showAccount /> : <p className="where">No invoices yet.</p>}
    </Shell>
  );
}
