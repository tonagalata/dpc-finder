import 'server-only';
import nodemailer from 'nodemailer';
import { db } from './db';

/**
 * Sending: your own SMTP server when MAIL_HOST is set (MAIL_PORT, MAIL_SECURE, MAIL_USER, MAIL_PASSWORD,
 * MAIL_FROM, MAIL_FROM_NAME), otherwise Postmark (POSTMARK_SERVER_TOKEN).
 * Receiving into the dashboard: Postmark's inbound webhook posts to /api/email/inbound, protected by INBOUND_WEBHOOK_SECRET.
 */
export const EMAIL_DOMAIN = process.env.EMAIL_DOMAIN || 'dpcfinder.org';
export const MAILBOXES = {
  hello: { name: 'DPC Finder', use: 'General questions, patients, practices and partners' },
  billing: { name: 'DPC Finder Billing', use: 'Invoices and payments' }
} as const;
export type Mailbox = keyof typeof MAILBOXES;
export const isMailbox = (m: string): m is Mailbox => m in MAILBOXES;
export const addressOf = (m: string) => `${m}@${EMAIL_DOMAIN}`;
const smtpReady = () => !!(process.env.MAIL_HOST && process.env.MAIL_USER && process.env.MAIL_PASSWORD);
export const emailReady = () => smtpReady() || !!process.env.POSTMARK_SERVER_TOKEN;
/** How a mailbox shows up in the recipient's inbox, given the mail setup (see deliver). */
export function senderOf(m: Mailbox) {
  const account = process.env.MAIL_FROM || process.env.MAIL_USER;
  const viaAccount = smtpReady() && account && !account.toLowerCase().endsWith('@' + EMAIL_DOMAIN);
  return `${MAILBOXES[m].name} <${viaAccount ? account : addressOf(m)}>`;
}
/** Whether replies can come back into the dashboard (needs the inbound webhook). */
export const inboundReady = () => (process.env.INBOUND_WEBHOOK_SECRET?.length ?? 0) >= 24;

type Outgoing = { from: string; to: string; cc?: string; replyTo?: string; subject: string; text: string; html?: string; inReplyTo?: string | null; tag?: string };

let transport: ReturnType<typeof nodemailer.createTransport> | null = null;
function smtp() {
  if (!transport) {
    const secure = /^(1|true|yes|ssl|tls)$/i.test(process.env.MAIL_SECURE || '');
    transport = nodemailer.createTransport({
      host: process.env.MAIL_HOST, port: Number(process.env.MAIL_PORT) || (secure ? 465 : 587), secure,
      auth: { user: process.env.MAIL_USER, pass: process.env.MAIL_PASSWORD },
      connectionTimeout: 10_000, greetingTimeout: 10_000, socketTimeout: 20_000
    });
  }
  return transport;
}
const nameOf = (addr: string) => /^\s*(.*?)\s*<[^>]+>\s*$/.exec(addr)?.[1] || '';
const emailOf = (addr: string) => (/<([^>]+)>/.exec(addr)?.[1] || addr).trim();

/** Hands one message to SMTP (or Postmark). Returns the Message-ID for threading, or a readable error. */
async function deliver(m: Outgoing): Promise<{ messageId: string | null; from: string; error: string | null }> {
  if (smtpReady()) {
    const headers = m.inReplyTo ? { 'In-Reply-To': m.inReplyTo, References: m.inReplyTo } : undefined;
    const account = process.env.MAIL_FROM || process.env.MAIL_USER!;
    const asAccount = `${nameOf(m.from) || process.env.MAIL_FROM_NAME || 'DPC Finder'} <${account}>`;
    // Send as hello@/billing@ only when the SMTP account is on our domain (so they can be its aliases and replies
    // have somewhere to land). Otherwise send as the account itself under the mailbox's name: hosts like Gmail
    // silently rewrite an unverified From anyway, and replies to a domain with no mailboxes would bounce.
    const ours = account.toLowerCase().endsWith('@' + EMAIL_DOMAIN);
    const from = ours ? m.from : asAccount;
    // A reply-to outside our domain (a patient, on a request alert) always works, so it's always kept.
    const external = !!m.replyTo && !m.replyTo.toLowerCase().includes('@' + EMAIL_DOMAIN);
    const replyTo = ours || inboundReady() || external ? m.replyTo : undefined;
    const send = (f: string) => smtp().sendMail({ from: f, to: m.to, cc: m.cc || undefined, replyTo, subject: m.subject, text: m.text, html: m.html, headers });
    try {
      const info = await send(from);
      return { messageId: info.messageId || null, from: emailOf(from), error: null };
    } catch (e) {
      const err = e as { responseCode?: number; message?: string };
      // The host refused hello@/billing@ as a sender (not set up as an alias): send as the account instead.
      if (from !== asAccount && err.responseCode && err.responseCode >= 550 && /sender|from|owner|alias|not allowed|authori|relay/i.test(err.message || '')) {
        try {
          const info = await send(asAccount);
          return { messageId: info.messageId || null, from: account, error: null };
        } catch (e2) { return { messageId: null, from: account, error: smtpError(e2) }; }
      }
      return { messageId: null, from: emailOf(from), error: smtpError(e) };
    }
  }
  const token = process.env.POSTMARK_SERVER_TOKEN;
  if (!token) return { messageId: null, from: emailOf(m.from), error: 'Email isn’t set up yet. Add the MAIL_* settings (or POSTMARK_SERVER_TOKEN) to the site’s environment variables.' };
  try {
    const r = await fetch('https://api.postmarkapp.com/email', {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json', 'X-Postmark-Server-Token': token },
      body: JSON.stringify({
        From: m.from, To: m.to, Cc: m.cc || undefined, ReplyTo: m.replyTo, Subject: m.subject, TextBody: m.text, HtmlBody: m.html,
        MessageStream: 'outbound', TrackOpens: false, TrackLinks: 'None', Tag: m.tag,
        Headers: m.inReplyTo ? [{ Name: 'In-Reply-To', Value: m.inReplyTo }, { Name: 'References', Value: m.inReplyTo }] : undefined
      }),
      cache: 'no-store'
    });
    const j = await r.json().catch(() => ({})) as { ErrorCode?: number; Message?: string; MessageID?: string };
    if (!r.ok || j.ErrorCode) return { messageId: null, from: emailOf(m.from), error: j.Message || `Postmark answered ${r.status}.` };
    return { messageId: j.MessageID ? `<${j.MessageID}@mtasv.net>` : null, from: emailOf(m.from), error: null };
  } catch (e) { return { messageId: null, from: emailOf(m.from), error: `Couldn’t reach Postmark: ${(e as Error).message}` }; }
}
function smtpError(e: unknown) {
  const err = e as { code?: string; responseCode?: number; response?: string; message?: string };
  if (err.code === 'EAUTH') return 'The mail server rejected the username or password (MAIL_USER / MAIL_PASSWORD).';
  if (err.code === 'ECONNECTION' || err.code === 'ETIMEDOUT' || err.code === 'ESOCKET' || err.code === 'EDNS')
    return `Couldn’t connect to the mail server (${process.env.MAIL_HOST}:${process.env.MAIL_PORT || 'default port'}). Check MAIL_HOST, MAIL_PORT and MAIL_SECURE.`;
  return `The mail server refused the message: ${(err.response || err.message || 'unknown error').slice(0, 300)}`;
}

export type Thread = {
  id: number; subject: string; mailbox: string; contact: string | null; contactName: string | null; accountId: number | null; invoiceId: number | null;
  folder: 'inbox' | 'archive' | 'spam'; unread: number; lastAt: string; count: number; snippet: string | null; lastDirection: 'in' | 'out' | null;
};
export type Email = {
  id: number; threadId: number; direction: 'in' | 'out'; fromAddr: string; fromName: string | null; toAddr: string; cc: string | null; subject: string;
  textBody: string | null; htmlBody: string | null; messageId: string | null; status: string; error: string | null; invoiceId: number | null; createdAt: string;
  attachments: { id: number; name: string; type: string | null; size: number; kept: boolean }[];
};

const S = (v: unknown) => (v == null ? null : String(v));
export const esc = (s: string) => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
/** Plain text to simple HTML paragraphs, with links made clickable. */
export const textToHtml = (t: string) => t.trim().split(/\n{2,}/).map(p => `<p style="margin:0 0 14px">${esc(p).replace(/\n/g, '<br>').replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1">$1</a>')}</p>`).join('');
export const wrapHtml = (inner: string) => `<!doctype html><html><body style="margin:0;padding:24px;background:#f6f6f8"><div style="max-width:600px;margin:0 auto;background:#fff;border-radius:12px;padding:28px;font:15px/1.55 -apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#1b1d3a">${inner}<p style="margin:24px 0 0;font-size:12px;color:#8a8ca3">DPC Finder · ${EMAIL_DOMAIN}</p></div></body></html>`;

/* ---------- threads ---------- */
export async function listThreads(folder: string, mailbox?: string, q?: string): Promise<Thread[]> {
  const where = ['t.folder = ?'], args: (string | number)[] = [folder];
  if (mailbox) { where.push('t.mailbox = ?'); args.push(mailbox); }
  if (q) { where.push('(t.subject LIKE ? OR t.contact LIKE ? OR t.contact_name LIKE ?)'); const l = `%${q.replace(/[%_]/g, '')}%`; args.push(l, l, l); }
  const r = await db().execute({ sql: `SELECT t.*, (SELECT COUNT(*) FROM emails e WHERE e.thread_id = t.id) AS n,
      (SELECT substr(COALESCE(e.text_body, ''), 1, 160) FROM emails e WHERE e.thread_id = t.id ORDER BY e.id DESC LIMIT 1) AS snippet,
      (SELECT e.direction FROM emails e WHERE e.thread_id = t.id ORDER BY e.id DESC LIMIT 1) AS dir
    FROM email_threads t WHERE ${where.join(' AND ')} ORDER BY t.last_at DESC LIMIT 200`, args });
  return r.rows.map(x => ({
    id: Number(x.id), subject: String(x.subject), mailbox: String(x.mailbox), contact: S(x.contact), contactName: S(x.contact_name),
    accountId: x.account_id == null ? null : Number(x.account_id), invoiceId: x.invoice_id == null ? null : Number(x.invoice_id),
    folder: String(x.folder) as Thread['folder'], unread: Number(x.unread), lastAt: String(x.last_at), count: Number(x.n), snippet: S(x.snippet), lastDirection: S(x.dir) as Thread['lastDirection']
  }));
}
export async function getThread(id: number): Promise<{ thread: Thread; emails: Email[] } | null> {
  const t = await db().execute({ sql: `SELECT * FROM email_threads WHERE id = ?`, args: [id] });
  if (!t.rows[0]) return null;
  const x = t.rows[0];
  const e = await db().execute({ sql: `SELECT * FROM emails WHERE thread_id = ? ORDER BY id`, args: [id] });
  const att = await db().execute({ sql: `SELECT a.id, a.email_id, a.name, a.type, a.size, a.content IS NOT NULL AS kept FROM email_attachments a JOIN emails e ON e.id = a.email_id WHERE e.thread_id = ?`, args: [id] });
  const emails = e.rows.map(m => ({
    id: Number(m.id), threadId: id, direction: String(m.direction) as 'in' | 'out', fromAddr: String(m.from_addr), fromName: S(m.from_name), toAddr: String(m.to_addr), cc: S(m.cc),
    subject: String(m.subject), textBody: S(m.text_body), htmlBody: S(m.html_body), messageId: S(m.message_id), status: String(m.status), error: S(m.error),
    invoiceId: m.invoice_id == null ? null : Number(m.invoice_id), createdAt: String(m.created_at),
    attachments: att.rows.filter(a => Number(a.email_id) === Number(m.id)).map(a => ({ id: Number(a.id), name: String(a.name), type: S(a.type), size: Number(a.size), kept: !!Number(a.kept) }))
  }));
  return {
    thread: { id, subject: String(x.subject), mailbox: String(x.mailbox), contact: S(x.contact), contactName: S(x.contact_name), accountId: x.account_id == null ? null : Number(x.account_id),
      invoiceId: x.invoice_id == null ? null : Number(x.invoice_id), folder: String(x.folder) as Thread['folder'], unread: Number(x.unread), lastAt: String(x.last_at), count: emails.length, snippet: null, lastDirection: emails.at(-1)?.direction ?? null },
    emails
  };
}
export async function markRead(id: number) { await db().execute({ sql: `UPDATE email_threads SET unread = 0 WHERE id = ?`, args: [id] }); }
export async function moveThread(id: number, folder: 'inbox' | 'archive' | 'spam') { await db().execute({ sql: `UPDATE email_threads SET folder = ? WHERE id = ?`, args: [folder, id] }); }
export async function unreadCount() {
  const r = await db().execute(`SELECT COUNT(*) AS n FROM email_threads WHERE folder = 'inbox' AND unread > 0`);
  return Number(r.rows[0]?.n ?? 0);
}
export async function emailsForInvoice(invoiceId: number) {
  const r = await db().execute({ sql: `SELECT id, thread_id, to_addr, status, error, created_at FROM emails WHERE invoice_id = ? ORDER BY id DESC`, args: [invoiceId] });
  return r.rows.map(x => ({ id: Number(x.id), threadId: Number(x.thread_id), to: String(x.to_addr), status: String(x.status), error: S(x.error), at: String(x.created_at) }));
}
export async function attachment(id: number) {
  const r = await db().execute({ sql: `SELECT name, type, content FROM email_attachments WHERE id = ?`, args: [id] });
  const x = r.rows[0];
  return x && x.content ? { name: String(x.name), type: S(x.type), content: x.content as ArrayBuffer } : null;
}

/* ---------- sending ---------- */
export type SendInput = {
  mailbox: Mailbox; to: string; toName?: string | null; cc?: string | null; subject: string; text: string; html?: string;
  threadId?: number | null; invoiceId?: number | null; accountId?: number | null;
};
const ADDR = /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/;
export const validAddresses = (s: string) => s.split(/[,;]/).map(x => x.trim()).filter(Boolean).every(a => ADDR.test(a));

/** Sends an email and records it in its thread (a new one unless threadId is given). Returns the thread id, or an error message. */
export async function sendEmail(m: SendInput): Promise<{ threadId: number; error: string | null }> {
  const to = m.to.split(/[,;]/).map(x => x.trim()).filter(Boolean);
  if (!to.length || !validAddresses(m.to) || (m.cc && !validAddresses(m.cc))) return { threadId: m.threadId ?? 0, error: 'Check the email addresses.' };
  let threadId = m.threadId ?? null;
  if (!threadId) {
    const t = await db().execute({ sql: `INSERT INTO email_threads (subject, mailbox, contact, contact_name, account_id, invoice_id) VALUES (?, ?, ?, ?, ?, ?)`,
      args: [m.subject, m.mailbox, to[0].toLowerCase(), m.toName ?? null, m.accountId ?? null, m.invoiceId ?? null] });
    threadId = Number(t.lastInsertRowid);
  }
  // Reply threading: point the reply at the latest message in the thread.
  const prev = await db().execute({ sql: `SELECT message_id FROM emails WHERE thread_id = ? AND message_id IS NOT NULL ORDER BY id DESC LIMIT 1`, args: [threadId] });
  const inReplyTo = S(prev.rows[0]?.message_id);
  const from = `${MAILBOXES[m.mailbox].name} <${addressOf(m.mailbox)}>`;
  // With the inbound webhook on, replies come back to mailbox+t<thread>@, so they land in this thread even if the
  // subject changes. Without it, plain mailbox@ (not every mail host accepts plus addresses).
  const replyTo = `${MAILBOXES[m.mailbox].name} <${m.mailbox}${inboundReady() ? `+t${threadId}` : ''}@${EMAIL_DOMAIN}>`;
  const html = m.html ?? wrapHtml(textToHtml(m.text));

  const sent = await deliver({ from, to: to.join(', '), cc: m.cc || undefined, replyTo, subject: m.subject, text: m.text, html, inReplyTo, tag: m.invoiceId ? 'invoice' : m.mailbox });
  const status = sent.error ? 'failed' : 'sent', error = sent.error, messageId = sent.messageId;
  await db().batch([
    { sql: `INSERT INTO emails (thread_id, direction, from_addr, from_name, to_addr, cc, subject, text_body, html_body, message_id, in_reply_to, status, error, invoice_id)
            VALUES (?, 'out', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      args: [threadId, sent.from, MAILBOXES[m.mailbox].name, to.join(', '), m.cc || null, m.subject, m.text, html, messageId, inReplyTo, status, error, m.invoiceId ?? null] },
    { sql: `UPDATE email_threads SET last_at = datetime('now'), folder = CASE WHEN folder = 'spam' THEN 'inbox' ELSE folder END WHERE id = ?`, args: [threadId] }
  ], 'write');
  return { threadId, error };
}

/* ---------- receiving ---------- */
type PostmarkInbound = {
  From?: string; FromName?: string; FromFull?: { Email?: string; Name?: string }; To?: string; ToFull?: { Email?: string; MailboxHash?: string }[];
  Cc?: string; OriginalRecipient?: string; Subject?: string; MessageID?: string; MailboxHash?: string; TextBody?: string; HtmlBody?: string;
  StrippedTextReply?: string; Headers?: { Name: string; Value: string }[]; Attachments?: { Name: string; Content: string; ContentType: string; ContentLength: number }[];
};
const MAX_KEEP = 8 * 1024 * 1024;

/** Stores an inbound message from Postmark's webhook. Returns the thread id. */
export async function receiveEmail(p: PostmarkInbound): Promise<number> {
  const header = (n: string) => p.Headers?.find(h => h.Name.toLowerCase() === n.toLowerCase())?.Value ?? null;
  const fromAddr = (p.FromFull?.Email || p.From || '').trim().toLowerCase().slice(0, 200) || 'unknown';
  const fromName = (p.FromFull?.Name || p.FromName || '').trim().slice(0, 200) || null;
  const rcpt = (p.OriginalRecipient || p.ToFull?.[0]?.Email || p.To || '').toLowerCase();
  const local = rcpt.split('@')[0] || 'hello';
  const mailbox = local.split('+')[0].replace(/[^a-z0-9._-]/g, '').slice(0, 40) || 'hello';
  const hash = p.MailboxHash || p.ToFull?.find(t => t.MailboxHash)?.MailboxHash || (local.includes('+') ? local.split('+')[1] : '');
  const subject = (p.Subject || '(no subject)').slice(0, 300);
  const messageId = header('Message-ID') || (p.MessageID ? `<${p.MessageID}>` : null);
  const inReplyTo = header('In-Reply-To');
  const spam = /^yes/i.test(header('X-Spam-Status') || '');

  // Which conversation is this? Our reply-to tag first, then the In-Reply-To header, then a new thread.
  let threadId: number | null = null;
  const tag = /^t(\d+)$/.exec(hash || '');
  if (tag) {
    const t = await db().execute({ sql: `SELECT id FROM email_threads WHERE id = ?`, args: [Number(tag[1])] });
    if (t.rows[0]) threadId = Number(t.rows[0].id);
  }
  if (!threadId && inReplyTo) {
    const t = await db().execute({ sql: `SELECT thread_id FROM emails WHERE message_id = ? LIMIT 1`, args: [inReplyTo.trim()] });
    if (t.rows[0]) threadId = Number(t.rows[0].thread_id);
  }
  if (!threadId) {
    const acct = await db().execute({ sql: `SELECT id FROM accounts WHERE lower(contact_email) = ? UNION SELECT account_id FROM users WHERE lower(email) = ? LIMIT 1`, args: [fromAddr, fromAddr] });
    const t = await db().execute({ sql: `INSERT INTO email_threads (subject, mailbox, contact, contact_name, account_id, folder) VALUES (?, ?, ?, ?, ?, ?)`,
      args: [subject, mailbox, fromAddr, fromName, acct.rows[0] ? Number(acct.rows[0].id) : null, spam ? 'spam' : 'inbox'] });
    threadId = Number(t.lastInsertRowid);
  }
  const ins = await db().execute({ sql: `INSERT INTO emails (thread_id, direction, from_addr, from_name, to_addr, cc, subject, text_body, html_body, message_id, in_reply_to, status)
      VALUES (?, 'in', ?, ?, ?, ?, ?, ?, ?, ?, ?, 'received')`,
    args: [threadId, fromAddr, fromName, (p.To || rcpt).slice(0, 1000), p.Cc || null, subject, p.TextBody ?? null, p.HtmlBody ?? null, messageId, inReplyTo] });
  const emailId = Number(ins.lastInsertRowid);
  for (const a of (p.Attachments ?? []).slice(0, 20)) {
    const size = Number(a.ContentLength) || Math.floor((a.Content?.length ?? 0) * 0.75);
    const keep = a.Content && size <= MAX_KEEP ? Buffer.from(a.Content, 'base64') : null;
    await db().execute({ sql: `INSERT INTO email_attachments (email_id, name, type, size, content) VALUES (?, ?, ?, ?, ?)`, args: [emailId, String(a.Name || 'attachment').slice(0, 200), a.ContentType || null, size, keep] });
  }
  await db().execute({ sql: `UPDATE email_threads SET unread = unread + 1, last_at = datetime('now'), folder = CASE WHEN ? THEN 'spam' WHEN folder = 'archive' THEN 'inbox' ELSE folder END WHERE id = ?`, args: [spam ? 1 : 0, threadId] });

  if (!spam) await notifyAdmin(threadId, fromName || fromAddr, subject, fromAddr);
  return threadId;
}

/** Optional heads-up to a personal address when new mail arrives (ADMIN_NOTIFY_EMAIL). The message itself stays in the dashboard. */
async function notifyAdmin(threadId: number, who: string, subject: string, fromAddr: string) {
  const to = process.env.ADMIN_NOTIFY_EMAIL;
  if (!to || !emailReady() || fromAddr.endsWith('@' + EMAIL_DOMAIN) || fromAddr.toLowerCase() === to.toLowerCase()) return;
  const site = process.env.SITE_URL || `https://${EMAIL_DOMAIN}`;
  // A missed heads-up isn't worth failing the webhook over, so the result is ignored.
  await deliver({ from: `DPC Finder <hello@${EMAIL_DOMAIN}>`, to, subject: `New email from ${who}`, tag: 'notify',
    text: `New email from ${who}: “${subject}”.\n\nRead and reply in the dashboard: ${site}/admin/inbox/${threadId}\n\n(The message itself isn’t included here.)` });
}

/**
 * An automatic message (a request alert, a monthly report) to people outside DPC Finder. Not filed in the inbox.
 * replyTo lets a practice answer a patient straight from the alert. Returns an error message, or null when sent.
 */
export async function notify(m: { to: string[]; subject: string; text: string; html?: string; replyTo?: string | null; tag: string }): Promise<string | null> {
  if (!emailReady()) return 'Email isn’t set up (see .env.example).';
  if (!m.to.length || !validAddresses(m.to.join(','))) return 'No valid address to send to.';
  const sent = await deliver({ from: `DPC Finder <hello@${EMAIL_DOMAIN}>`, to: m.to.join(', '), replyTo: m.replyTo || undefined, subject: m.subject,
    text: m.text, html: m.html ?? wrapHtml(textToHtml(m.text)), tag: m.tag });
  return sent.error;
}

/** Heads-up to the admin's own address (ADMIN_NOTIFY_EMAIL), if set. Failures are ignored. */
export async function notifyAdminOf(subject: string, text: string) {
  const to = process.env.ADMIN_NOTIFY_EMAIL;
  if (!to || !emailReady()) return;
  await deliver({ from: `DPC Finder <hello@${EMAIL_DOMAIN}>`, to, subject, text, tag: 'notify' }).catch(() => null);
}
