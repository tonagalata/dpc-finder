import { notFound } from 'next/navigation';
import { invoiceByToken } from '@/lib/invoices';
import InvoiceDoc from '@/components/InvoiceDoc';
import PrintButton from './PrintButton';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Invoice', robots: { index: false, follow: false } };

export default async function PublicInvoice({ params }: { params: Promise<{ token: string }> }) {
  const inv = await invoiceByToken((await params).token);
  // Drafts aren't shown until they're sent.
  if (!inv || (inv.status === 'open' && !inv.sentAt)) notFound();
  return (
    <main className="invpage">
      <div className="invbar"><PrintButton /></div>
      <InvoiceDoc inv={inv} />
    </main>
  );
}
