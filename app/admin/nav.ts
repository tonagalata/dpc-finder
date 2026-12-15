import 'server-only';
import { db } from '@/lib/db';
import type { NavItem } from '@/components/SideNav';

/** Admin section links, with counts of things waiting for you. */
export async function adminNav(): Promise<NavItem[]> {
  const r = await db().execute(`SELECT (SELECT COUNT(*) FROM submissions WHERE status = 'pending' AND kind != 'feature') AS subs, (SELECT COUNT(*) FROM submissions WHERE status = 'pending' AND kind = 'feature') AS req,
    (SELECT COUNT(*) FROM invoices WHERE status = 'sent' AND due_on < date('now')) AS inv,
    (SELECT COUNT(*) FROM leads WHERE account_id IS NULL AND forwarded_at IS NULL) + (SELECT COUNT(*) FROM employer_requests WHERE status = 'new') AS leads, (SELECT COUNT(*) FROM email_threads WHERE folder = 'inbox' AND unread > 0) AS mail`);
  const x = r.rows[0] ?? {};
  return [
    { href: '/admin', label: 'Overview', icon: 'home' },
    { href: '/admin/inbox', label: 'Inbox', icon: 'inbox', badge: Number(x.mail ?? 0) },
    { href: '/admin/leads', label: 'Leads', icon: 'inbox', badge: Number(x.leads ?? 0) },
    { href: '/admin/submissions', label: 'Submissions', icon: 'review', badge: Number(x.subs ?? 0) },
    { href: '/admin/practices', label: 'Practices', icon: 'pin' },
    { href: '/admin/partners', label: 'Partners', icon: 'star', badge: Number(x.req ?? 0) },
    { href: '/admin/invoices', label: 'Invoices', icon: 'receipt', badge: Number(x.inv ?? 0) },
    { href: '/admin/security', label: 'Security', icon: 'shield' }
  ];
}
