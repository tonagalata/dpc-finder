import { Logo } from './Icon';
import { dateLabel, isOverdue, lineCents, type InvoiceFull } from '@/lib/invoices';
import { dollars } from '@/lib/sponsors';
import { addressOf } from '@/lib/email';

const money = (c: number) => (c < 0 ? '−' + dollars(-c) : dollars(c));
const qtyFmt = (q: number) => (Number.isInteger(q) ? q.toLocaleString('en-US') : q.toLocaleString('en-US', { maximumFractionDigits: 2 }));

/** The invoice as the clinic sees it, on screen and on paper. */
export default function InvoiceDoc({ inv }: { inv: InvoiceFull }) {
  const from = process.env.INVOICE_FROM_ADDRESS;
  const stamp = inv.status === 'paid' ? 'Paid' : inv.status === 'void' ? 'Void' : isOverdue(inv) ? 'Overdue' : inv.status === 'open' ? 'Draft' : null;
  return (
    <article className="invdoc" aria-label={`Invoice ${inv.number}`}>
      <header className="invtop">
        <div className="invbrand"><Logo /><b>DPC Finder</b></div>
        <div className="invttl"><h1>Invoice</h1><span>{inv.number}</span>
          {stamp && <p className={`invstamp s-${stamp.toLowerCase()}`}>{stamp}{inv.status === 'paid' && inv.paidAt ? ` ${dateLabel(inv.paidAt)}` : ''}</p>}</div>
      </header>
      <div className="invparties">
        <div><h2>From</h2><p><b>DPC Finder</b>{from && <>{from.split(/\\n|\n/).map(l => <span key={l}>{l}</span>)}</>}<span>{addressOf('billing')}</span><span>dpcfinder.org</span></p></div>
        <div><h2>Bill to</h2><p><b>{inv.billName}</b>{inv.billAddress?.split('\n').map((l, i) => <span key={i}>{l}</span>)}{inv.billEmail && <span>{inv.billEmail}</span>}</p></div>
        <dl className="invdates"><dt>Issued</dt><dd>{dateLabel(inv.issuedOn)}</dd><dt>Due</dt><dd>{dateLabel(inv.dueOn)}</dd>{inv.month && <><dt>Period</dt><dd>{new Date(inv.month + '-01T00:00:00Z').toLocaleString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' })}</dd></>}</dl>
      </div>
      <table className="invitems">
        <thead><tr><th>Description</th><th className="n">Qty</th><th className="n">Price</th><th className="n">Amount</th></tr></thead>
        <tbody>{inv.items.map((it, i) => <tr key={i}><td>{it.description}</td><td className="n">{qtyFmt(it.qty)}</td><td className="n">{money(it.unitCents)}</td><td className="n">{money(lineCents(it))}</td></tr>)}</tbody>
        <tfoot><tr><th colSpan={3}>{inv.status === 'paid' ? 'Total paid' : 'Total due'}</th><td className="n">{money(inv.amountCents)}</td></tr></tfoot>
      </table>
      {inv.notes && <section className="invnote"><h2>Notes</h2><p>{inv.notes}</p></section>}
      {inv.payNote && inv.status !== 'paid' && inv.status !== 'void' && <section className="invnote"><h2>How to pay</h2><p>{inv.payNote}</p></section>}
      <footer className="invfoot">Questions? Reply to the invoice email or write to {addressOf('billing')}.</footer>
    </article>
  );
}
