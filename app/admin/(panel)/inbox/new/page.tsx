import Link from 'next/link';
import { requireAdmin } from '@/lib/auth';
import { MAILBOXES, senderOf, type Mailbox } from '@/lib/email';
import { compose } from '@/app/admin/(panel)/inbox/actions';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'New email', robots: { index: false } };

export default async function NewEmail({ searchParams }: { searchParams: Promise<{ to?: string; subject?: string; from?: string; account?: string; msg?: string }> }) {
  await requireAdmin();
  const { to, subject, from, account, msg } = await searchParams;
  return (
    <>
      <p className="crumb"><Link href="/admin/inbox">Inbox</Link></p>
      <h1>New email</h1>
      {msg && <p className="err" role="alert">{msg}</p>}
      <form action={compose} className="grid2 card">
        {account && <input type="hidden" name="account" value={account} />}
        <label className="f"><span>From</span><select name="mailbox" defaultValue={from && from in MAILBOXES ? from : 'hello'}>
          {Object.entries(MAILBOXES).map(([m, v]) => <option key={m} value={m}>{senderOf(m as Mailbox)} · {v.use.split(',')[0].toLowerCase()}</option>)}</select></label>
        <label className="f"><span>To</span><input name="to" type="email" multiple defaultValue={to} required placeholder="owner@clinic.com" /></label>
        <label className="f wide"><span>Cc <i>optional</i></span><input name="cc" type="email" multiple /></label>
        <label className="f wide"><span>Subject</span><input name="subject" defaultValue={subject} required maxLength={300} /></label>
        <label className="f wide"><span>Message</span><textarea name="body" rows={12} required /></label>
        <div className="mfoot wide"><Link className="btn" href="/admin/inbox">Cancel</Link><button className="btn primary" type="submit">Send</button></div>
      </form>
    </>
  );
}
