import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { requireAdmin } from '@/lib/auth';
import { listAccounts } from '@/lib/partners';
import { getInvoice } from '@/lib/invoices';
import InvoiceEditor from '@/app/admin/(panel)/invoices/InvoiceEditor';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Edit invoice', robots: { index: false } };

export default async function EditInvoice({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const id = Number((await params).id);
  const [inv, accounts] = await Promise.all([getInvoice(id), listAccounts()]);
  if (!inv) notFound();
  if (inv.status === 'paid' || inv.status === 'void') redirect(`/admin/invoices/${id}?msg=${encodeURIComponent(`This invoice is ${inv.status}. Reopen it to edit.`)}`);
  return (
    <>
      <p className="crumb"><Link href="/admin/invoices">Invoices</Link> / <Link href={`/admin/invoices/${id}`}>{inv.number}</Link></p>
      <h1>Edit {inv.number}</h1>
      <InvoiceEditor cancel={`/admin/invoices/${id}`} partners={accounts.map(x => ({ id: x.id, name: x.name, email: x.contactEmail, contact: x.contactName, leadCents: x.leadCents }))}
        inv={{ id: inv.id, number: inv.number, accountId: inv.accountId, billName: inv.billName, billEmail: inv.billEmail ?? '', billAddress: inv.billAddress ?? '',
          issuedOn: inv.issuedOn, dueOn: inv.dueOn, notes: inv.notes ?? '', payNote: inv.payNote ?? '', items: inv.items, sent: !!inv.sentAt }} />
    </>
  );
}
