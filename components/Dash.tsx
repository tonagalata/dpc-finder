import Link from 'next/link';
import type { Lead, Report } from '@/lib/leads';
import { KINDS, STATUSES, summary } from '@/lib/screening';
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
const n = (x: number) => x.toLocaleString('en-US');
function vs(now: number, prev: number) {
  if (!prev) return now ? 'first month with activity' : 'none the month before';
  if (now === prev) return 'same as the month before';
  return `${now > prev ? '↑' : '↓'} ${Math.round(Math.abs(now - prev) / prev * 100)}% on the month before`;
}

/** The monthly report as numbers: what patients did on the listing, and what came of it. */
export function ReportKpis({ now, prev }: { now: Report; prev: Report }) {
  const taps = now.calls + now.websites + now.directions;
  return (
    <div className="kpis">
      <div className="kpi big"><span>Listing views</span><b>{n(now.views)}</b><small>{vs(now.views, prev.views)}</small></div>
      <div className="kpi"><span>Requests</span><b>{n(now.requests)}</b>
        <small>{[`${now.intro} intro ${now.intro === 1 ? 'call' : 'calls'}`, `${now.info} ${now.info === 1 ? 'question' : 'questions'}`, now.employer ? `${now.employer} from employers` : ''].filter(Boolean).join(', ')}</small></div>
      <div className="kpi"><span>Booked an intro call</span><b>{n(now.booked)}</b><small>{now.joined ? `${now.joined} joined` : 'Mark requests as booked or joined'}</small></div>
      <div className="kpi"><span>Other contact</span><b>{n(taps)}</b><small>{now.calls} {now.calls === 1 ? 'call' : 'calls'}, {now.websites} website {now.websites === 1 ? 'visit' : 'visits'}, {now.directions} directions{now.waitlist ? `; ${now.waitlist} on your waitlist` : ''}</small></div>
    </div>
  );
}

export function DailyChart({ series }: { series: { d: string; v: number; r: number }[] }) {
  const top = Math.max(1, ...series.map(x => x.v), ...series.map(x => x.r));
  const views = series.reduce((a, x) => a + x.v, 0), reqs = series.reduce((a, x) => a + x.r, 0);
  return (
    <figure className="chart">
      <figcaption><b>Last 30 days</b><span><i className="k c" />Views <i className="k l" />Requests</span></figcaption>
      {views + reqs === 0 ? <p className="where">Nothing yet. Views and requests show here as patients find your listing.</p> : (
        <div className="bars" role="img" aria-label={`${views} views and ${reqs} requests in the last 30 days`}>
          {series.map(x => (
            <div key={x.d} className="day" title={`${x.d}: ${x.v} views, ${x.r} requests`}>
              <i className="c" style={{ height: `${(x.v / top) * 100}%` }} /><i className="l" style={{ height: `${(x.r / top) * 100}%` }} />
            </div>
          ))}
        </div>
      )}
      <div className="axis"><span>{series[0]?.d.slice(5)}</span><span>{series.at(-1)?.d.slice(5)}</span></div>
    </figure>
  );
}

/**
 * Requests, newest first, with the screening answers up front. With `action`, each row has a status picker
 * (the practice's view); with `admin`, extra billing details.
 */
export function LeadsTable({ leads, action, admin, empty }: { leads: Lead[]; action?: (f: FormData) => Promise<void>; admin?: React.ReactNode | ((l: Lead) => React.ReactNode); empty?: string }) {
  if (!leads.length) return <p className="where">{empty ?? 'No requests yet. When a patient asks your practice for an intro call or a question, it appears here.'}</p>;
  return (
    <ul className="reqlist">{leads.map(l => {
      const facts = l.kind === 'employer' ? [] : summary(l);
      return (
        <li key={l.id} className={`card req ${l.status === 'new' ? 'new' : ''}`}>
          <div className="reqtop">
            <div><span className={`kind k-${l.kind}`}>{KINDS[l.kind]}</span><b className="who">{l.kind === 'employer' && l.company ? `${l.company} · ${l.name}` : l.name}</b>
              <small>{l.createdAt.slice(0, 16)} UTC{l.practiceName ? ` · ${l.practiceName}` : ''}</small></div>
            {action ? (
              <form action={action} className="lstat"><input type="hidden" name="id" value={l.id} />
                <select name="status" defaultValue={l.status} aria-label={`Status for ${l.name}`}>{Object.entries(STATUSES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
                <button className="btn" type="submit">Save</button></form>
            ) : <span className={`st lead-${l.status}`}>{STATUSES[l.status]}</span>}
          </div>
          {facts.length > 0 && <ul className="facts">{facts.map(f => <li key={f}>{f}</li>)}</ul>}
          <p className="contact">
            {l.phone && <a href={`tel:${l.phone.replace(/[^\d+]/g, '')}`}>{l.phone}</a>}
            {l.email && <a href={`mailto:${l.email}`}>{l.email}</a>}
            {l.times && <span>Best times: {l.times}</span>}
          </p>
          {l.message && <p className="msg">{l.message}</p>}
          {admin && (typeof admin === 'function' ? admin(l) : admin)}
        </li>);
    })}</ul>
  );
}
