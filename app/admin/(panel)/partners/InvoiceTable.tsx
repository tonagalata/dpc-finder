import Link from 'next/link';
import { dollars } from '@/lib/partners';
import { changedSinceSent, isOverdue, STATUS_LABEL, type Invoice } from '@/lib/invoices';

export default function InvoiceTable({ invoices, showAccount }: { invoices: Invoice[]; showAccount?: boolean }) {
  return (
    <div className="tw"><table className="ctab invt">
      <thead><tr><th>Invoice</th>{showAccount && <th>Bill to</th>}<th>Issued</th><th>Due</th><th className="n">Amount</th><th>Status</th></tr></thead>
      <tbody>{invoices.map(i => {
        const late = isOverdue(i);
        return (
          <tr key={i.id}>
            <td><Link href={`/admin/invoices/${i.id}`}><b>{i.number}</b></Link>{i.month && <small>Requests, {i.month}</small>}</td>
            {showAccount && <td>{i.billName}{i.accountId && i.accountName && i.accountName !== i.billName ? <small>{i.accountName}</small> : null}</td>}
            <td>{i.issuedOn}</td>
            <td className={late ? 'warnt' : ''}>{i.dueOn}</td>
            <td className="n"><b>{dollars(i.amountCents)}</b></td>
            <td><span className={`st inv-${late ? 'late' : i.status}`}>{late ? 'Overdue' : STATUS_LABEL[i.status]}</span>
              {i.status === 'paid' && i.paidAt ? <small>{i.paidAt.slice(0, 10)}</small> : changedSinceSent(i) && i.status === 'sent' ? <small className="warnt">Edited since sent</small> : null}</td>
          </tr>);
      })}</tbody>
    </table></div>
  );
}
