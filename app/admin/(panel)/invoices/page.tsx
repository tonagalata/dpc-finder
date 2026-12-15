import Link from 'next/link';
import { requireAdmin } from '@/lib/auth';
import { dollars, thisMonth } from '@/lib/partners';
import { isOverdue, listInvoices } from '@/lib/invoices';
import { invoiceAll } from '@/app/admin/(panel)/partners/actions';
import InvoiceTable from '@/app/admin/(panel)/partners/InvoiceTable';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Invoices', robots: { index: false } };

const lastMonth = () => { const d = new Date(); d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() - 1); return d.toISOString().slice(0, 7); };
const TABS: [string, string][] = [['', 'All'], ['open', 'Drafts'], ['sent', 'Sent'], ['overdue', 'Overdue'], ['paid', 'Paid'], ['void', 'Void']];

export default async function Invoices({ searchParams }: { searchParams: Promise<{ msg?: string; status?: string }> }) {
  await requireAdmin();
  const { msg, status = '' } = await searchParams;
  const st = TABS.some(([k]) => k === status) ? status : '';
  const all = await listInvoices();
  const shown = st ? await listInvoices({ status: st }) : all;
  const count = (k: string) => (k === '' ? all.length : k === 'overdue' ? all.filter(isOverdue).length : all.filter(i => i.status === k).length);
  const owed = all.filter(i => i.status === 'sent').reduce((t, i) => t + i.amountCents, 0);
  const late = all.filter(isOverdue).reduce((t, i) => t + i.amountCents, 0);
  const drafts = all.filter(i => i.status === 'open').reduce((t, i) => t + i.amountCents, 0);
  const year = new Date().getUTCFullYear().toString();
  const paid = all.filter(i => i.status === 'paid' && (i.paidAt ?? '').startsWith(year)).reduce((t, i) => t + i.amountCents, 0);
  return (
    <>
      <div className="dtop"><h1>Invoices</h1><Link className="btn primary" href="/admin/invoices/new">New invoice</Link></div>
      {msg && <p className="notice" role="status">{msg}</p>}
      <div className="kpis">
        <div className="kpi big"><span>Outstanding</span><b>{dollars(owed)}</b><small>sent and not yet paid</small></div>
        <div className={`kpi${late ? ' warn' : ''}`}><span>Overdue</span><b>{dollars(late)}</b></div>
        <div className="kpi"><span>Drafts</span><b>{dollars(drafts)}</b><small>not sent yet</small></div>
        <div className="kpi"><span>Collected in {year}</span><b>{dollars(paid)}</b></div>
      </div>
      <nav className="tabs">{TABS.map(([k, l]) => <Link key={k} href={k ? `/admin/invoices?status=${k}` : '/admin/invoices'} aria-current={k === st ? 'page' : undefined}>{l} <small>{count(k)}</small></Link>)}</nav>
      {shown.length ? <InvoiceTable invoices={shown} showAccount /> : <p className="where">No invoices here.</p>}
      <details className="adv"><summary>Monthly invoices for every partner</summary>
        <form action={invoiceAll} className="searchrow">
          <label className="f"><span>Month</span><input name="month" type="month" defaultValue={lastMonth()} max={thisMonth()} /></label>
          <button className="btn" type="submit">Create drafts for every partner</button>
        </form>
        <p className="where">Makes a draft for each partner from its plan and the requests delivered to it that month, or refreshes drafts already made. Review each one, then send it.</p>
      </details>
    </>
  );
}
