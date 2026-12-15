import Link from 'next/link';
import { requireAdmin } from '@/lib/auth';
import { dollars, lastMonth, listAccounts, matchListings, pendingPartnerRequests, thisMonth } from '@/lib/partners';
import { dismissRequest, emailAllReports } from '@/app/admin/(panel)/partners/actions';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Partners', robots: { index: false } };

export default async function Partners({ searchParams }: { searchParams: Promise<{ msg?: string }> }) {
  await requireAdmin();
  const { msg } = await searchParams;
  const [accounts, requests] = await Promise.all([listAccounts(), pendingPartnerRequests()]);
  const matches = await Promise.all(requests.map(r => matchListings(r.data)));
  const tot = accounts.reduce((t, a) => ({ billed: t.billed + a.month.billedCents, requests: t.requests + a.month.requests, views: t.views + a.month.views }), { billed: 0, requests: 0, views: 0 });
  return (
    <>
      <div className="dtop"><h1>Partners</h1><Link className="btn primary" href="/admin/partners/new">New partner</Link></div>
      {msg && <p className="notice" role="status">{msg}</p>}
      {requests.length > 0 && <section className="sec" id="requests">
        <h2>Practices asking to become partners <small className="cnt">{requests.length}</small></h2>
        <p className="where">Call or email them to agree prices, then set them up. Their listing shows as Verified once linked.</p>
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
                <dt>Listing</dt><dd>{m.length ? m.map(x => <span key={x.id} className="mline"><Link href={`/practice/${x.id}`} target="_blank">{x.name}</Link> <small>{x.addr}{x.partner ? ` · run by ${x.partner}` : ''}</small></span>) : <span className="warnt">Not listed yet{d.street ? ', and can be added during setup' : ''}</span>}</dd>
              </dl>
              <div className="row">
                <Link className="btn primary" href={`/admin/partners/new?request=${r.id}`}>Set up partner</Link>
                <form action={dismissRequest} className="rej"><input type="hidden" name="request" value={r.id} /><input name="why" placeholder="Reason (optional)" aria-label="Reason" /><button className="btn" type="submit">Dismiss</button></form>
              </div>
            </li>);
        })}</ul>
      </section>}
      <div className="kpis">
        <div className="kpi big"><span>Billed this month so far</span><b>{dollars(tot.billed)}</b><small>across {accounts.filter(a => a.status === 'active').length} active partners</small></div>
        <div className="kpi"><span>Requests delivered</span><b>{tot.requests.toLocaleString()}</b></div>
        <div className="kpi"><span>Partner listing views</span><b>{tot.views.toLocaleString()}</b></div>
      </div>
      {!accounts.length ? <div className="empty"><h2>No partners yet</h2><p>Add a practice, record the plan you agreed, link its listing, then send it an invite. Requests for listings without a partner wait under <Link href="/admin/leads">Leads</Link>.</p><Link className="btn primary" href="/admin/partners/new">Add the first partner</Link></div> : <>
        <div className="tw"><table className="ctab">
          <thead><tr><th>Partner</th><th>Status</th><th>Agreement</th><th>Views</th><th>Requests</th><th>Billed</th><th>Listings</th></tr></thead>
          <tbody>{accounts.map(a => (
            <tr key={a.id}>
              <td><Link href={`/admin/partners/${a.id}`}><b>{a.name}</b></Link>{a.contactName && <small>{a.contactName}</small>}</td>
              <td><span className={`st ${a.status}`}>{a.status === 'active' ? 'Active' : 'On hold'}</span></td>
              <td>{a.billing === 'request' ? <>{dollars(a.leadCents)} a request<small>{dollars(a.employerLeadCents)} employer{a.planCents ? `, plus ${dollars(a.planCents)}/mo` : ''}</small></> : <>{dollars(a.planCents)}/mo<small>Flat fee</small></>}</td>
              <td>{a.month.views}</td>
              <td>{a.month.requests}{a.newLeads ? <small>{a.newLeads} not yet contacted</small> : null}</td>
              <td>{dollars(a.month.billedCents)}</td>
              <td>{a.practices || <span className="warnt">None linked</span>}</td>
            </tr>))}</tbody>
        </table></div>
        <details className="adv"><summary>Email monthly reports to every partner</summary>
          <form action={emailAllReports} className="searchrow">
            <label className="f"><span>Month</span><input name="month" type="month" defaultValue={lastMonth()} max={thisMonth()} /></label>
            <button className="btn" type="submit">Send reports</button></form>
          <p className="where">Each active partner gets its views, requests, booked calls and new members for that month, compared with the month before. A partner already sent that month is skipped.</p></details>
      </>}
    </>
  );
}
