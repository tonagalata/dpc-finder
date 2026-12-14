import Link from 'next/link';
import { dollars, type Lead, type MonthStats } from '@/lib/sponsors';
import { Logo, Wordmark } from './Icon';

/** Signed-in frame: sidebar on the left (a top bar on phones), page on the right. */
export function Shell({ sidebar, children }: { sidebar: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="dapp">
      <aside className="dside">
        <Link className="brand" href="/" title="DPC Finder home"><Logo /><Wordmark /></Link>
        {sidebar}
      </aside>
      <main className="pmain wide">{children}</main>
    </div>
  );
}

export function SidebarSkeleton() {
  return <div className="sideskel" aria-hidden="true">{Array.from({ length: 6 }, (_, i) => <i key={i} />)}</div>;
}

/** Placeholder shown while a dashboard page loads. */
export function PageSkeleton({ rows = 8, kpis = 4 }: { rows?: number; kpis?: number }) {
  return (
    <div className="skelpage" aria-busy="true" aria-label="Loading">
      <i className="sk sk-h1" />
      {kpis > 0 && <div className="sk-kpis">{Array.from({ length: kpis }, (_, i) => <i key={i} className="sk sk-kpi" />)}</div>}
      <i className="sk sk-bar" />
      <div className="sk-rows">{Array.from({ length: rows }, (_, i) => <i key={i} className="sk sk-row" style={{ opacity: 1 - i * 0.08 }} />)}</div>
    </div>
  );
}

export const pct = (a: number, b: number) => (b ? `${((a / b) * 100).toFixed(1)}%` : '—');

export function Kpis({ s, budgetCents, cpcCents }: { s: MonthStats; budgetCents: number; cpcCents: number }) {
  const used = budgetCents ? Math.min(100, (s.spendCents / budgetCents) * 100) : 0;
  const actions = s.calls + s.websites + s.directions + s.leads;
  return (
    <div className="kpis">
      <div className="kpi big"><span>Spend this month</span><b>{dollars(s.spendCents)}</b>
        <div className="meter" role="img" aria-label={`${used.toFixed(0)}% of the ${dollars(budgetCents)} monthly budget`}><i style={{ width: `${used}%` }} /></div>
        <small>of {dollars(budgetCents)} budget, {dollars(cpcCents)} per click</small></div>
      <div className="kpi"><span>Paid clicks</span><b>{s.clicks.toLocaleString()}</b><small>{pct(s.clicks, s.impressions)} of {s.impressions.toLocaleString()} views</small></div>
      <div className="kpi"><span>Leads</span><b>{actions.toLocaleString()}</b><small>{s.leads} requests, {s.calls} calls, {s.websites} website, {s.directions} directions</small></div>
      <div className="kpi"><span>Cost per lead</span><b>{actions ? dollars(Math.round(s.spendCents / actions)) : '—'}</b><small>spend divided by leads</small></div>
    </div>
  );
}

export function DailyChart({ series }: { series: { d: string; i: number; c: number; l: number }[] }) {
  const top = Math.max(1, ...series.map(x => x.c), ...series.map(x => x.l));
  const total = series.reduce((a, x) => a + x.c, 0);
  return (
    <figure className="chart">
      <figcaption><b>Last 30 days</b><span><i className="k c" />Paid clicks <i className="k l" />Leads</span></figcaption>
      {total === 0 && series.every(x => x.l === 0) ? <p className="where">No clicks yet. They’ll show here as visitors open your sponsored listing.</p> : (
        <div className="bars" role="img" aria-label={`${total} paid clicks in the last 30 days`}>
          {series.map(x => (
            <div key={x.d} className="day" title={`${x.d}: ${x.c} clicks, ${x.l} leads, ${x.i} views`}>
              <i className="c" style={{ height: `${(x.c / top) * 100}%` }} /><i className="l" style={{ height: `${(x.l / top) * 100}%` }} />
            </div>
          ))}
        </div>
      )}
      <div className="axis"><span>{series[0]?.d.slice(5)}</span><span>{series.at(-1)?.d.slice(5)}</span></div>
    </figure>
  );
}

export function LeadsTable({ leads, action }: { leads: Lead[]; action?: (f: FormData) => Promise<void> }) {
  if (!leads.length) return <p className="where">No requests yet. When a patient uses “Request info” on your listing, it appears here.</p>;
  return (
    <div className="tw"><table className="ctab leads">
      <thead><tr><th>Received</th><th>Name</th><th>Contact</th><th>Message</th><th>Status</th></tr></thead>
      <tbody>{leads.map(l => (
        <tr key={l.id} className={l.status === 'new' ? 'new' : ''}>
          <td>{l.createdAt.slice(0, 16)} UTC{l.practiceName ? <small>{l.practiceName}</small> : null}</td>
          <td><b>{l.name}</b></td>
          <td>{l.email && <a href={`mailto:${l.email}`}>{l.email}</a>}{l.email && l.phone && <br />}{l.phone && <a href={`tel:${l.phone.replace(/\D/g, '')}`}>{l.phone}</a>}</td>
          <td className="msg">{l.message}</td>
          <td>{action ? (
            <form action={action} className="lstat"><input type="hidden" name="id" value={l.id} />
              <select name="status" defaultValue={l.status} aria-label={`Status for ${l.name}`}><option value="new">New</option><option value="contacted">Contacted</option><option value="closed">Closed</option></select>
              <button className="btn" type="submit">Save</button></form>
          ) : l.status}</td>
        </tr>))}</tbody>
    </table></div>
  );
}
