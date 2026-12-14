import Link from 'next/link';
import { requireAdmin } from '@/lib/auth';
import { EMAIL_DOMAIN, emailReady, inboundReady, listThreads, MAILBOXES, senderOf, type Mailbox } from '@/lib/email';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Inbox', robots: { index: false } };

const FOLDERS: [string, string][] = [['inbox', 'Inbox'], ['archive', 'Archive'], ['spam', 'Spam']];
const when = (t: string) => {
  const d = new Date(t.replace(' ', 'T') + 'Z'), now = new Date();
  return d.toDateString() === now.toDateString() ? d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }) : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
};

export default async function Inbox({ searchParams }: { searchParams: Promise<{ folder?: string; box?: string; q?: string; msg?: string }> }) {
  await requireAdmin();
  const { folder = 'inbox', box, q, msg } = await searchParams;
  const f = FOLDERS.some(([k]) => k === folder) ? folder : 'inbox';
  const threads = await listThreads(f, box || undefined, q?.trim() || undefined);
  const qs = (o: Record<string, string | undefined>) => '/admin/inbox?' + new URLSearchParams(Object.entries({ folder: f, box, q, ...o }).filter(([, v]) => v) as [string, string][]).toString();
  return (
    <>
      <div className="dtop"><h1>Inbox</h1><Link className="btn primary" href="/admin/inbox/new">New email</Link></div>
      {msg && <p className="notice" role="status">{msg}</p>}
      {!emailReady() && <div className="notice warnbox" role="status"><b>Email isn’t connected yet.</b> Add the MAIL_* settings to send. Setup steps are at the bottom of this page.</div>}
      {emailReady() && !inboundReady() && <div className="notice" role="status">Sending works. Replies go to your mail host’s inbox, not here, until incoming mail is connected (see setup below).</div>}
      <nav className="tabs">{FOLDERS.map(([k, l]) => <Link key={k} href={`/admin/inbox?folder=${k}`} aria-current={k === f ? 'page' : undefined}>{l}</Link>)}</nav>
      <form className="searchrow" action="/admin/inbox">
        <input type="hidden" name="folder" value={f} />
        <label className="f"><span>Search</span><input name="q" defaultValue={q} placeholder="Subject, name or email" /></label>
        <label className="f nar"><span>Address</span><select name="box" defaultValue={box ?? ''}><option value="">All</option>{Object.keys(MAILBOXES).map(m => <option key={m} value={m}>{m}@</option>)}</select></label>
        <button className="btn" type="submit">Search</button>
      </form>
      {threads.length ? <ul className="threads">{threads.map(t => (
        <li key={t.id} className={t.unread ? 'unread' : ''}>
          <Link href={`/admin/inbox/${t.id}`}>
            <span className="who">{t.contactName || t.contact || 'Unknown'}{t.count > 1 && <small> {t.count}</small>}</span>
            <span className="subj"><b>{t.subject}</b>{t.snippet && <span> · {t.snippet.replace(/\s+/g, ' ')}</span>}</span>
            <span className="meta"><span className="box">{t.mailbox}@</span>{t.lastDirection === 'out' && <span className="you">You</span>}<time>{when(t.lastAt)}</time></span>
          </Link>
        </li>))}</ul> : <p className="where">{q ? `Nothing matches “${q}”.` : f === 'inbox' ? 'No messages yet.' : `Nothing in ${f}.`}</p>}

      <details className="adv" open={!emailReady() || !inboundReady()}><summary>Addresses and setup</summary>
        <div className="prose small">
          <p>Mailboxes you write from:</p>
          <ul>{Object.entries(MAILBOXES).map(([m, v]) => <li key={m}><code>{senderOf(m as Mailbox)}</code>: {v.use}</li>)}</ul>
          <p><b>Sending</b> uses your mail host’s SMTP: <code>MAIL_HOST</code>, <code>MAIL_PORT</code>, <code>MAIL_SECURE</code> (true for port 465), <code>MAIL_USER</code>, <code>MAIL_PASSWORD</code>, <code>MAIL_FROM</code>. Add the same values in Netlify and redeploy. While <code>MAIL_FROM</code> isn’t a @{EMAIL_DOMAIN} address, mail goes out from <code>MAIL_FROM</code> under the mailbox’s name (“DPC Finder” or “DPC Finder Billing”) and replies go back to it. To send as hello@ and billing@ instead, set up {EMAIL_DOMAIN} on your mail host, add hello@ and billing@ as send-as aliases, and change <code>MAIL_FROM</code> to hello@{EMAIL_DOMAIN}.</p>
          <p>For delivery, your host’s SPF and DKIM records must be on <code>{EMAIL_DOMAIN}</code>, plus DMARC: a TXT record at <code>_dmarc.{EMAIL_DOMAIN}</code> with <code>v=DMARC1; p=none; rua=mailto:hello@{EMAIL_DOMAIN}</code>.</p>
          <p><b>Receiving here</b> (optional): replies land in your mail host’s inbox today. To also see them in this dashboard, forward hello@ and billing@ to a Postmark inbound address, set its webhook to <code>https://postmark:&lt;INBOUND_WEBHOOK_SECRET&gt;@{EMAIL_DOMAIN}/api/email/inbound</code>, and add <code>INBOUND_WEBHOOK_SECRET</code> (24+ random characters) in Netlify. Optionally add <code>ADMIN_NOTIFY_EMAIL</code> for a heads-up when mail arrives.</p>
        </div>
      </details>
    </>
  );
}
