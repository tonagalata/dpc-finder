import Link from 'next/link';
import { pct } from '@/components/Dash';
import { adminLog, requireAdmin } from '@/lib/auth';
import { overview } from '@/lib/admin';
import { dollars } from '@/lib/partners';
import { ACTION_LABEL } from '@/app/admin/labels';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Admin overview', robots: { index: false, follow: false } };

const n = (x: number) => x.toLocaleString('en-US');
const daysAgo = (sql: string | null) => (sql ? Math.max(0, Math.floor((Date.now() - Date.parse(sql.replace(' ', 'T') + 'Z')) / 864e5)) : 0);

export default async function Overview() {
  await requireAdmin();
  const [o, log] = await Promise.all([overview(), adminLog({ limit: 8 })]);
  const live = o.practices.open + o.practices.unverified;

  // Things that need a decision, most urgent first. Only shown when there's something to do.
  const todo: [string, string, string][] = [];
  if (o.failedSignIns24h) todo.push(['/admin/security', `${o.failedSignIns24h} failed sign-in ${o.failedSignIns24h === 1 ? 'attempt' : 'attempts'} in the last day`, 'Check where they came from']);
  if (o.pending.total) todo.push(['/admin/submissions', `${n(o.pending.total)} ${o.pending.total === 1 ? 'submission' : 'submissions'} waiting`, `${((d) => d < 1 ? 'Oldest from today' : d === 1 ? 'Oldest from yesterday' : `Oldest from ${d} days ago`)(daysAgo(o.pending.oldest))}${o.pending.report ? `, including ${o.pending.report} ${o.pending.report === 1 ? 'report' : 'reports'}` : ''}`]);
  if (o.leads.waiting) todo.push(['/admin/leads', `${o.leads.waiting} patient ${o.leads.waiting === 1 ? 'request' : 'requests'} to pass on`, 'For listings without a partner']);
  if (o.leads.employers) todo.push(['/admin/leads#employers', `${o.leads.employers} new employer ${o.leads.employers === 1 ? 'request' : 'requests'}`, 'Send to partner practices nearby']);
  if (o.pending.feature) todo.push(['/admin/partners#requests', `${o.pending.feature} ${o.pending.feature === 1 ? 'practice wants' : 'practices want'} to become a partner`, 'Set them up under Partners']);
  if (o.unreadMail) todo.push(['/admin/inbox', `${o.unreadMail} unread ${o.unreadMail === 1 ? 'email' : 'emails'}`, 'Reply from hello@ or billing@']);
  if (o.invoices.overdue) todo.push(['/admin/invoices?status=overdue', `${o.invoices.overdue} overdue ${o.invoices.overdue === 1 ? 'invoice' : 'invoices'}`, 'Send a reminder']);
  else if (o.invoices.unpaid) todo.push(['/admin/invoices?status=sent', `${o.invoices.unpaid} unpaid ${o.invoices.unpaid === 1 ? 'invoice' : 'invoices'}`, `${dollars(o.invoices.unpaidCents)} outstanding`]);

  return (
    <>
      <div className="dtop"><h1>Overview</h1><span className="where">{new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}</span></div>

      <section className="todo" aria-labelledby="todo-h">
        <h2 id="todo-h" className="vh">Needs attention</h2>
        {todo.length ? (
          <ul>{todo.map(([href, what, more]) => <li key={href + what}><Link href={href}><b>{what}</b><span>{more}</span></Link></li>)}</ul>
        ) : <p className="allclear">Nothing waiting on you.</p>}
      </section>

      <div className="kpis">
        <div className="kpi big"><span>Practices listed</span><b>{n(live)}</b><small>{n(o.practices.added30)} added in the last 30 days</small></div>
        <div className="kpi"><span>With prices</span><b>{pct(o.practices.priced, live)}</b><small>{n(o.practices.priced)} post prices by age</small></div>
        <div className="kpi"><span>Confirmed open</span><b>{pct(o.practices.open, live)}</b><small>{n(o.practices.unverified)} still unverified</small></div>
        <div className="kpi"><span>Billed this month so far</span><b>{dollars(o.partners.billedCents)}</b><small>{o.partners.active} of {o.partners.total} partners active</small></div>
      </div>

      <div className="split">
        <section className="sec">
          <h2>Listings</h2>
          <div className="stack" role="img" aria-label={`${o.practices.open} open, ${o.practices.unverified} unverified, ${o.practices.closed} closed`}>
            <i className="s-open" style={{ flexGrow: o.practices.open }} /><i className="s-unv" style={{ flexGrow: o.practices.unverified }} /><i className="s-closed" style={{ flexGrow: o.practices.closed }} />
          </div>
          <ul className="legend2">
            <li><i className="s-open" /><Link href="/admin/practices?status=open">Open</Link> <b>{n(o.practices.open)}</b></li>
            <li><i className="s-unv" /><Link href="/admin/practices?status=unverified">Unverified</Link> <b>{n(o.practices.unverified)}</b></li>
            <li><i className="s-closed" /><Link href="/admin/practices?status=closed">Closed</Link> <b>{n(o.practices.closed)}</b></li>
          </ul>
          <dl className="facts2 tight">
            <div><dt>Full listings</dt><dd>{n(o.practices.full)}</dd></div>
            <div><dt>Missing a phone number</dt><dd>{n(o.practices.noPhone)}</dd></div>
          </dl>
          <h3>Most practices</h3>
          <ol className="states">{o.states.map(([s, c]) => <li key={s}><Link href={`/admin/practices?state=${s}`}>{s}</Link><span style={{ width: `${(c / (o.states[0]?.[1] || 1)) * 100}%` }} /><b>{n(c)}</b></li>)}</ol>
        </section>

        <section className="sec">
          <h2>Leads this month</h2>
          <dl className="facts2 tight">
            <div><dt>Listing views</dt><dd>{n(o.leads.views)}</dd></div>
            <div><dt>Patient and employer requests</dt><dd>{n(o.leads.requests)} <small>{pct(o.leads.requests, o.leads.views)} of views</small></dd></div>
            <div><dt>Sent straight to partners</dt><dd>{n(o.leads.delivered)}</dd></div>
            <div><dt>Booked an intro call</dt><dd>{n(o.leads.booked)} <small>as marked by partners</small></dd></div>
            <div><dt>Unpaid invoices</dt><dd>{dollars(o.invoices.unpaidCents)}</dd></div>
          </dl>
          <p className="row"><Link className="btn" href="/admin/leads">Leads</Link><Link className="btn" href="/admin/partners">Partners</Link></p>

          <h2 className="mt">Recent activity</h2>
          {log.length ? (
            <ul className="activity">{log.map(l => (
              <li key={l.id}><b>{ACTION_LABEL[l.action] ?? l.action}</b>{l.detail && <span>{l.detail}</span>}<time>{l.at.slice(5, 16)} UTC{l.ip ? ` · ${l.ip}` : ''}</time></li>
            ))}</ul>
          ) : <p className="where">No activity recorded yet.</p>}
          <p><Link href="/admin/security">Full activity log</Link></p>
        </section>
      </div>
    </>
  );
}
