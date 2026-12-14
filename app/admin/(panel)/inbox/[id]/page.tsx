import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireAdmin } from '@/lib/auth';
import { getThread, isMailbox, markRead, MAILBOXES, senderOf, type Mailbox } from '@/lib/email';
import { markUnread, move, reply } from '@/app/admin/(panel)/inbox/actions';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Email', robots: { index: false } };

const size = (n: number) => (n > 1e6 ? `${(n / 1e6).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1e3))} KB`);
// Shown in a sandboxed frame: no scripts, no remote images or fonts (which can track when mail is read).
/** Removes anything that would load from the internet (images, styles, fonts, frames, scripts) before the message is shown. */
function stripRemote(html: string) {
  return html
    .replace(/<(script|iframe|object|embed|applet|noscript|template)\b[\s\S]*?<\/\1\s*>/gi, '')
    .replace(/<\/?(script|iframe|object|embed|frame|frameset|applet|form|meta|link|base)\b[^>]*>/gi, '')
    .replace(/\s(src|srcset|background|poster|lowsrc|dynsrc|data|action|formaction)\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, (m, attr: string, val: string) => (/^["']?\s*(data:image\/|cid:)/i.test(val) ? m : ` data-blocked-${attr}=${val}`))
    .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/url\(\s*(['"]?)\s*(?!data:image\/|cid:)[^)]*\)/gi, 'none')
    .replace(/@import[^;]+;?/gi, '');
}
const safeDoc = (html: string) => `<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data: cid:; style-src 'unsafe-inline'"><base target="_blank"><style>body{font:15px/1.5 -apple-system,system-ui,sans-serif;margin:0;color:#1b1d3a;word-wrap:break-word}img{max-width:100%}[data-blocked-src]{outline:1px dashed #ccc}</style>${stripRemote(html)}`;

export default async function ThreadPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ msg?: string }> }) {
  await requireAdmin();
  const id = Number((await params).id);
  const { msg } = await searchParams;
  const t = await getThread(id);
  if (!t) notFound();
  if (t.thread.unread) await markRead(id);
  const { thread, emails } = t;
  const lastIn = [...emails].reverse().find(e => e.direction === 'in');
  const replyTo = lastIn?.fromAddr || thread.contact || '';
  const from = isMailbox(thread.mailbox) ? thread.mailbox : 'hello';
  const Move = ({ folder, label }: { folder: string; label: string }) => (
    <form action={move}><input type="hidden" name="thread" value={id} /><input type="hidden" name="folder" value={folder} /><button className="btn" type="submit">{label}</button></form>);

  return (
    <>
      <p className="crumb"><Link href={`/admin/inbox?folder=${thread.folder}`}>{thread.folder === 'inbox' ? 'Inbox' : thread.folder === 'spam' ? 'Spam' : 'Archive'}</Link></p>
      <div className="dtop"><h1 className="subjh">{thread.subject}</h1>
        <div className="row">
          {thread.folder !== 'archive' && <Move folder="archive" label="Archive" />}
          {thread.folder !== 'inbox' && <Move folder="inbox" label="Move to inbox" />}
          {thread.folder !== 'spam' && <Move folder="spam" label="Spam" />}
          <form action={markUnread}><input type="hidden" name="thread" value={id} /><button className="btn" type="submit">Mark unread</button></form>
        </div></div>
      <p className="where">{thread.mailbox}@ · {thread.contactName ? `${thread.contactName} <${thread.contact}>` : thread.contact}
        {thread.accountId ? <> · <Link href={`/admin/sponsors/${thread.accountId}`}>sponsor account</Link></> : null}
        {thread.invoiceId ? <> · <Link href={`/admin/invoices/${thread.invoiceId}`}>invoice</Link></> : null}</p>
      {msg && <p className="notice" role="status">{msg}</p>}
      {thread.folder === 'spam' && <p className="notice warnbox">This conversation is in spam. Links and images are blocked either way; don’t open attachments you weren’t expecting.</p>}

      <ol className="msgs">{emails.map(e => (
        <li key={e.id} className={`msg ${e.direction}${e.status === 'failed' ? ' failed' : ''}`}>
          <header><b>{e.direction === 'out' ? `You (${e.fromAddr})` : e.fromName ? `${e.fromName}` : e.fromAddr}</b>
            {e.direction === 'in' && e.fromName && <span>&lt;{e.fromAddr}&gt;</span>}
            <span>to {e.toAddr}{e.cc ? `, cc ${e.cc}` : ''}</span><time>{e.createdAt} UTC</time></header>
          {e.status === 'failed' && <p className="err">Not sent: {e.error}</p>}
          {e.htmlBody && /\s(src|background)\s*=\s*["']?\s*https?:/i.test(e.htmlBody) && <p className="fine">Remote images in this message are blocked so the sender can’t tell when it’s read.</p>}
          {e.textBody ? <div className="body">{e.textBody}</div> : e.htmlBody ? <iframe className="mailframe" sandbox="allow-popups allow-popups-to-escape-sandbox" srcDoc={safeDoc(e.htmlBody)} title={`Message from ${e.fromAddr}`} /> : <p className="where">(empty message)</p>}
          {e.textBody && e.htmlBody && e.direction === 'in' && <details><summary>Formatted version</summary>
            <iframe className="mailframe" sandbox="allow-popups allow-popups-to-escape-sandbox" srcDoc={safeDoc(e.htmlBody)} title={`Formatted message from ${e.fromAddr}`} /></details>}
          {e.attachments.length > 0 && <ul className="atts">{e.attachments.map(a => <li key={a.id}>
            {a.kept ? <a href={`/admin/inbox/file/${a.id}`}>{a.name}</a> : <span>{a.name}</span>} <small>{size(a.size)}{a.kept ? '' : ' · too large to keep'}</small></li>)}</ul>}
        </li>))}</ol>

      <section className="card replybox">
        <h2>Reply</h2>
        <form action={reply} className="grid2">
          <input type="hidden" name="thread" value={id} />
          <label className="f"><span>From</span><select name="mailbox" defaultValue={from}>{Object.keys(MAILBOXES).map(m => <option key={m} value={m}>{senderOf(m as Mailbox)}</option>)}</select></label>
          <label className="f"><span>To</span><input name="to" type="email" multiple defaultValue={replyTo} required /></label>
          <label className="f wide"><span>Cc <i>optional</i></span><input name="cc" type="email" multiple /></label>
          <label className="f wide"><span>Message</span><textarea name="body" rows={8} required /><small>The message you’re answering is quoted below your reply.</small></label>
          <div className="mfoot wide"><button className="btn primary" type="submit">Send reply</button></div>
        </form>
      </section>
    </>
  );
}
