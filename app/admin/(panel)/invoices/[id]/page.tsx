import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireAdmin } from '@/lib/auth';
import { changedSinceSent, dateLabel, defaultInvoiceMessage, getInvoice, isOverdue, STATUS_LABEL } from '@/lib/invoices';
import { emailReady, emailsForInvoice } from '@/lib/email';
import { dollars } from '@/lib/sponsors';
import { siteOrigin } from '@/lib/site';
import InvoiceDoc from '@/components/InvoiceDoc';
import PrintButton from '@/app/invoice/[token]/PrintButton';
import { invoiceStatus, removeDraft, sendInvoice } from '@/app/admin/(panel)/invoices/actions';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Invoice', robots: { index: false } };

function StatusBtn({ id, status, label, cls = 'btn' }: { id: number; status: string; label: string; cls?: string }) {
  return <form action={invoiceStatus}><input type="hidden" name="id" value={id} /><input type="hidden" name="status" value={status} /><button className={cls} type="submit">{label}</button></form>;
}

export default async function InvoicePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ msg?: string }> }) {
  await requireAdmin();
  const id = Number((await params).id);
  const { msg } = await searchParams;
  const inv = await getInvoice(id);
  if (!inv) notFound();
  const [sent, origin] = await Promise.all([emailsForInvoice(id), siteOrigin()]);
  const link = `${origin}/invoice/${inv.token}`;
  const editable = inv.status === 'open' || inv.status === 'sent';
  const late = isOverdue(inv);
  const stale = changedSinceSent(inv) && inv.status === 'sent';

  return (
    <>
      <p className="crumb"><Link href="/admin/invoices">Invoices</Link></p>
      <div className="dtop"><h1>{inv.number}</h1>
        <span className={`st inv-${late ? 'late' : inv.status}`}>{late ? 'Overdue' : STATUS_LABEL[inv.status]}</span></div>
      <p className="where">{inv.billName} · {dollars(inv.amountCents)} · due {dateLabel(inv.dueOn)}{inv.accountId ? <> · <Link href={`/admin/sponsors/${inv.accountId}`}>sponsor account</Link></> : null}</p>
      {msg && <p className="notice" role="status">{msg}</p>}
      {stale && <p className="notice warnbox" role="status">You edited this invoice after sending it. Send it again so they have the latest version.</p>}

      <div className="invlayout">
        <div className="invpreview"><InvoiceDoc inv={inv} /></div>

        <aside className="invside">
          <section className="card">
            <h2>Review</h2>
            <div className="row">
              {editable && <Link className="btn" href={`/admin/invoices/${id}/edit`}>Edit</Link>}
              <PrintButton cls="btn" />
            </div>
            <label className="f wide"><span>Link for the clinic</span><input readOnly value={link} /><small>{inv.status === 'open' && !inv.sentAt ? 'Works once the invoice is sent. ' : ''}Anyone with this link can view the invoice. It isn’t listed anywhere.</small></label>
          </section>

          {inv.status !== 'void' && <section className="card">
            <h2>{inv.status === 'paid' ? 'Send a receipt' : inv.sentAt ? 'Send again' : 'Send'}</h2>
            {!emailReady() && <p className="warnt">Email isn’t set up yet, so sending will fail. See Inbox for setup.</p>}
            <form action={sendInvoice} className="stack2">
              <input type="hidden" name="id" value={id} />
              <label className="f"><span>To</span><input name="to" type="email" multiple defaultValue={inv.billEmail ?? ''} required /></label>
              <label className="f"><span>Cc <i>optional</i></span><input name="cc" type="email" multiple /></label>
              <label className="f"><span>Message</span><textarea name="message" rows={8} defaultValue={defaultInvoiceMessage(inv)} /></label>
              <p className="fine">Sent from billing@dpcfinder.org with a “View invoice” button. Replies come to your Inbox.</p>
              <button className="btn primary" type="submit">{inv.status === 'paid' ? 'Email receipt' : `Email ${inv.number}`}</button>
            </form>
          </section>}

          <section className="card">
            <h2>Status</h2>
            {inv.status === 'open' && <div className="row"><StatusBtn id={id} status="sent" label="Mark sent (sent elsewhere)" /><StatusBtn id={id} status="void" label="Void" /></div>}
            {inv.status === 'sent' && <>
              <form action={invoiceStatus} className="stack2"><input type="hidden" name="id" value={id} /><input type="hidden" name="status" value="paid" />
                <label className="f"><span>Payment reference <i>optional</i></span><input name="paid_note" placeholder="Check #1042, ACH 12/20" maxLength={300} /></label>
                <button className="btn dark" type="submit">Mark paid</button></form>
              <div className="row mt"><StatusBtn id={id} status="open" label="Back to draft" /><StatusBtn id={id} status="void" label="Void" /></div></>}
            {inv.status === 'paid' && <><p>Paid {inv.paidAt ? dateLabel(inv.paidAt) : ''}{inv.paidNote ? ` · ${inv.paidNote}` : ''}</p><StatusBtn id={id} status="sent" label="Undo paid" /></>}
            {inv.status === 'void' && <><p className="where">Void invoices show as cancelled to the clinic.</p><StatusBtn id={id} status="open" label="Reopen as draft" /></>}
            {inv.status === 'open' && !inv.sentAt && <form action={removeDraft} className="mt"><input type="hidden" name="id" value={id} /><button className="linkbtn danger" type="submit">Delete this draft</button></form>}
          </section>

          <section className="card">
            <h2>History</h2>
            <ul className="activity">
              <li><b>Created</b><time>{inv.createdAt} UTC</time></li>
              {inv.updatedAt > inv.createdAt && <li><b>Last edited</b><time>{inv.updatedAt} UTC</time></li>}
              {sent.map(e => <li key={e.id}><b>{e.status === 'sent' ? 'Emailed' : 'Email failed'}</b><span>{e.to}{e.error ? `: ${e.error}` : ''}</span>
                <time><Link href={`/admin/inbox/${e.threadId}`}>{e.at} UTC</Link></time></li>)}
              {inv.paidAt && <li><b>Paid</b><time>{inv.paidAt} UTC</time></li>}
            </ul>
          </section>
        </aside>
      </div>
    </>
  );
}
