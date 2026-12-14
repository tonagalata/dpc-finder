import Link from 'next/link';
import { requireAdmin } from '@/lib/auth';
import { dollars, listAccounts, matchListings, pendingFeatureRequests } from '@/lib/sponsors';
import { dismissRequest } from '@/app/admin/(panel)/sponsors/actions';
import { pct } from '@/components/Dash';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Sponsors', robots: { index: false } };

const STATUS = { active: 'Live', paused: 'Paused by clinic', suspended: 'Suspended' };

export default async function Sponsors({ searchParams }: { searchParams: Promise<{ msg?: string }> }) {
  await requireAdmin();
  const { msg } = await searchParams;
  const [accounts, requests] = await Promise.all([listAccounts(), pendingFeatureRequests()]);
  const matches = await Promise.all(requests.map(r => matchListings(r.data)));
  const tot = accounts.reduce((t, a) => ({ spend: t.spend + a.month.spendCents, clicks: t.clicks + a.month.clicks, leads: t.leads + a.month.leads + a.month.calls + a.month.websites + a.month.directions }), { spend: 0, clicks: 0, leads: 0 });
  return (
    <>
      <div className="dtop"><h1>Sponsors</h1><Link className="btn primary" href="/admin/sponsors/new">New sponsor</Link></div>
      {msg && <p className="notice" role="status">{msg}</p>}
      {requests.length > 0 && <section className="sec" id="requests">
        <h2>Requests to be featured <small className="cnt">{requests.length}</small></h2>
        <p className="where">Practices that asked to be featured. Call or email them to agree a price and budget, then set them up. Nothing is shown in search until you do.</p>
        <ul className="reqs">{requests.map((r, i) => {
          const d = r.data, m = matches[i];
          return (
            <li key={r.id} className="card">
              <div className="reqhead"><div><b>{d.name || 'Unnamed practice'}</b>
                <small>{[d.street, d.city, [d.state, d.zip].filter(Boolean).join(' ')].filter(Boolean).join(', ')}</small></div>
                <small className="where">#{r.id} · {r.createdAt} UTC</small></div>
              <dl className="reqdl">
                {d.doctor && <><dt>Contact</dt><dd>{d.doctor}</dd></>}
                {r.contact && <><dt>Email</dt><dd><a href={`mailto:${r.contact}`}>{r.contact}</a></dd></>}
                {d.phone && <><dt>Phone</dt><dd><a href={`tel:${d.phone.replace(/[^\d+]/g, '')}`}>{d.phone}</a></dd></>}
                {d.website && <><dt>Website</dt><dd><a href={/^https?:/.test(d.website) ? d.website : `https://${d.website}`} target="_blank" rel="noopener noreferrer">{d.website}</a></dd></>}
                {d.details && <><dt>Note</dt><dd>{d.details}</dd></>}
                <dt>Listing</dt><dd>{m.length ? m.map(x => <span key={x.id} className="mline"><Link href={`/practice/${x.id}`} target="_blank">{x.name}</Link> <small>{x.addr}{x.sponsor ? ` · sponsored by ${x.sponsor}` : ''}</small></span>) : <span className="warnt">Not listed yet{d.street ? ', and can be added during setup' : ''}</span>}</dd>
              </dl>
              <div className="row">
                <Link className="btn primary" href={`/admin/sponsors/new?request=${r.id}`}>Set up sponsor</Link>
                <form action={dismissRequest} className="rej"><input type="hidden" name="request" value={r.id} /><input name="why" placeholder="Reason (optional)" aria-label="Reason" /><button className="btn" type="submit">Dismiss</button></form>
              </div>
            </li>);
        })}</ul>
      </section>}
      <div className="kpis">
        <div className="kpi big"><span>Billed this month</span><b>{dollars(tot.spend)}</b><small>across {accounts.filter(a => a.status === 'active').length} live sponsors</small></div>
        <div className="kpi"><span>Paid clicks</span><b>{tot.clicks.toLocaleString()}</b></div>
        <div className="kpi"><span>Leads sent</span><b>{tot.leads.toLocaleString()}</b></div>
      </div>
      {!accounts.length ? <div className="empty"><h2>No sponsors yet</h2><p>Add a clinic, set its price per click and monthly budget, link its listing, then send it an invite.</p><Link className="btn primary" href="/admin/sponsors/new">Add the first sponsor</Link></div> : (
        <div className="tw"><table className="ctab">
          <thead><tr><th>Clinic</th><th>Status</th><th>Per click</th><th>Spend / budget</th><th>Clicks</th><th>CTR</th><th>Leads</th><th>Listings</th></tr></thead>
          <tbody>{accounts.map(a => {
            const used = a.budgetCents ? Math.min(100, a.month.spendCents / a.budgetCents * 100) : 0;
            return (
              <tr key={a.id}>
                <td><Link href={`/admin/sponsors/${a.id}`}><b>{a.name}</b></Link>{a.contactName && <small>{a.contactName}</small>}</td>
                <td><span className={`st ${a.status}`}>{STATUS[a.status]}</span>{a.status === 'active' && used >= 100 && <small>Budget used up</small>}</td>
                <td>{dollars(a.cpcCents)}</td>
                <td><span className="meter sm"><i style={{ width: `${used}%` }} /></span>{dollars(a.month.spendCents)} / {dollars(a.budgetCents)}</td>
                <td>{a.month.clicks}</td><td>{pct(a.month.clicks, a.month.impressions)}</td>
                <td>{a.month.leads + a.month.calls + a.month.websites + a.month.directions}{a.newLeads ? <small>{a.newLeads} new requests</small> : null}</td>
                <td>{a.practices || <span className="warnt">None linked</span>}</td>
              </tr>);
          })}</tbody>
        </table></div>
      )}
    </>
  );
}
