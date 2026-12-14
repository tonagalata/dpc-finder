import Link from 'next/link';
import { dollars } from '@/lib/sponsors';
import { invoiceStatus } from './actions';

export default function InvoiceTable({ invoices, back, showAccount }: { invoices: { id: number; accountName: string; accountId: number; month: string; clicks: number; amountCents: number; status: string; sentAt: string | null; paidAt: string | null }[]; back: string; showAccount?: boolean }) {
  const NEXT: Record<string, [string, string][]> = { open: [['sent', 'Mark sent'], ['void', 'Void']], sent: [['paid', 'Mark paid'], ['open', 'Back to open']], paid: [['sent', 'Undo paid']], void: [['open', 'Reopen']] };
  return (
    <div className="tw"><table className="ctab">
      <thead><tr>{showAccount && <th>Clinic</th>}<th>Month</th><th>Paid clicks</th><th>Amount</th><th>Status</th><th /></tr></thead>
      <tbody>{invoices.map(i => (
        <tr key={i.id}>{showAccount && <td><Link href={`/admin/sponsors/${i.accountId}`}>{i.accountName}</Link></td>}
          <td>{i.month}</td><td>{i.clicks}</td><td><b>{dollars(i.amountCents)}</b></td>
          <td><span className={`st inv-${i.status}`}>{i.status}</span>{i.paidAt ? <small>paid {i.paidAt.slice(0, 10)}</small> : i.sentAt ? <small>sent {i.sentAt.slice(0, 10)}</small> : null}</td>
          <td><div className="row">{NEXT[i.status].map(([st, label]) => (
            <form key={st} action={invoiceStatus}><input type="hidden" name="invoice_id" value={i.id} /><input type="hidden" name="status" value={st} /><input type="hidden" name="back" value={back} /><button className="btn" type="submit">{label}</button></form>))}</div></td>
        </tr>))}</tbody>
    </table></div>
  );
}
