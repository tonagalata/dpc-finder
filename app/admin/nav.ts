import 'server-only';
import { db } from '@/lib/db';

/** Admin section links, with counts of things waiting for you. */
export async function adminNav(): Promise<[string, string, number?][]> {
  const r = await db().execute(`SELECT (SELECT COUNT(*) FROM submissions WHERE status = 'pending') AS subs, (SELECT COUNT(*) FROM invoices WHERE status IN ('open','sent')) AS inv`);
  const x = r.rows[0] ?? {};
  return [['/admin', 'Submissions', Number(x.subs ?? 0)], ['/admin/sponsors', 'Sponsors'], ['/admin/invoices', 'Invoices', Number(x.inv ?? 0)]];
}
