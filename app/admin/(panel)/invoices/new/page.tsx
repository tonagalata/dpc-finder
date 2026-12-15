import Link from 'next/link';
import { requireAdmin } from '@/lib/auth';
import { listAccounts } from '@/lib/partners';
import { addDays, lastPayNote, NET_DAYS, today } from '@/lib/invoices';
import InvoiceEditor from '@/app/admin/(panel)/invoices/InvoiceEditor';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'New invoice', robots: { index: false } };

export default async function NewInvoice({ searchParams }: { searchParams: Promise<{ account?: string }> }) {
  await requireAdmin();
  const { account } = await searchParams;
  const [accounts, payNote] = await Promise.all([listAccounts(), lastPayNote()]);
  const a = accounts.find(x => String(x.id) === account);
  const issued = today();
  return (
    <>
      <p className="crumb"><Link href="/admin/invoices">Invoices</Link></p>
      <h1>New invoice</h1>
      <p className="where">It’s saved as a draft. You’ll see exactly what they’ll get before you send it.</p>
      <InvoiceEditor cancel="/admin/invoices" partners={accounts.map(x => ({ id: x.id, name: x.name, email: x.contactEmail, contact: x.contactName, leadCents: x.leadCents }))}
        inv={{ accountId: a?.id ?? null, billName: a?.name ?? '', billEmail: a?.contactEmail ?? '', billAddress: a?.contactName ? `Attn: ${a.contactName}` : '',
          issuedOn: issued, dueOn: addDays(issued, NET_DAYS), notes: '', payNote, items: [] }} />
    </>
  );
}
