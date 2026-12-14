'use server';
import { redirect } from 'next/navigation';
import { logAdmin, requireAdmin } from '@/lib/auth';
import { getThread, isMailbox, moveThread, sendEmail, validAddresses } from '@/lib/email';
import { db } from '@/lib/db';

const txt = (v: FormDataEntryValue | null, max = 20000) => { const s = String(v ?? '').trim(); return s ? s.slice(0, max) : null; };

export async function reply(f: FormData) {
  await requireAdmin();
  const id = Number(f.get('thread'));
  const t = await getThread(id);
  if (!t) redirect('/admin/inbox');
  const back = (msg: string) => redirect(`/admin/inbox/${id}?msg=${encodeURIComponent(msg)}`);
  const body = txt(f.get('body'));
  const to = String(f.get('to') || '').trim(), cc = txt(f.get('cc'), 500);
  const mailbox = String(f.get('mailbox') || t!.thread.mailbox);
  if (!body) back('Write a reply first.');
  if (!to || !validAddresses(to) || (cc && !validAddresses(cc))) back('Check the email addresses.');
  if (!isMailbox(mailbox)) back('Pick which address to reply from.');
  // Quote the message being answered, the way mail apps do.
  const last = [...t!.emails].reverse().find(e => e.direction === 'in');
  const quote = last?.textBody ? `\n\nOn ${last.createdAt} UTC, ${last.fromName || last.fromAddr} wrote:\n${last.textBody.trim().split('\n').slice(0, 60).map(l => '> ' + l).join('\n')}` : '';
  const subject = /^re:/i.test(t!.thread.subject) ? t!.thread.subject : `Re: ${t!.thread.subject}`;
  const r = await sendEmail({ mailbox: mailbox as 'hello' | 'billing', to, cc, subject, text: body! + quote, threadId: id, accountId: t!.thread.accountId });
  await logAdmin('email_sent', `reply in thread ${id} to ${to}${r.error ? ` (failed: ${r.error})` : ''}`);
  back(r.error ? `Not sent: ${r.error}` : 'Reply sent.');
}

export async function compose(f: FormData) {
  await requireAdmin();
  const to = String(f.get('to') || '').trim(), cc = txt(f.get('cc'), 500), subject = txt(f.get('subject'), 300), body = txt(f.get('body'));
  const mailbox = String(f.get('mailbox') || 'hello');
  const account = Number(f.get('account')) || null;
  const again = (msg: string) => redirect(`/admin/inbox/new?to=${encodeURIComponent(to)}&subject=${encodeURIComponent(subject ?? '')}&msg=${encodeURIComponent(msg)}`);
  if (!to || !validAddresses(to) || (cc && !validAddresses(cc))) again('Check the email addresses.');
  if (!subject || !body) again('Add a subject and a message.');
  if (!isMailbox(mailbox)) again('Pick which address to send from.');
  const r = await sendEmail({ mailbox: mailbox as 'hello' | 'billing', to, cc, subject: subject!, text: body!, accountId: account });
  await logAdmin('email_sent', `new email to ${to}: ${subject}${r.error ? ` (failed: ${r.error})` : ''}`);
  redirect(`/admin/inbox/${r.threadId}?msg=${encodeURIComponent(r.error ? `Saved, but not sent: ${r.error}` : 'Sent.')}`);
}

export async function move(f: FormData) {
  await requireAdmin();
  const id = Number(f.get('thread')), folder = String(f.get('folder'));
  if (!['inbox', 'archive', 'spam'].includes(folder)) redirect('/admin/inbox');
  await moveThread(id, folder as 'inbox' | 'archive' | 'spam');
  redirect(folder === 'inbox' ? `/admin/inbox/${id}` : `/admin/inbox?msg=${encodeURIComponent(folder === 'spam' ? 'Moved to spam.' : 'Archived.')}`);
}

export async function markUnread(f: FormData) {
  await requireAdmin();
  await db().execute({ sql: `UPDATE email_threads SET unread = MAX(unread, 1) WHERE id = ?`, args: [Number(f.get('thread'))] });
  redirect('/admin/inbox');
}
