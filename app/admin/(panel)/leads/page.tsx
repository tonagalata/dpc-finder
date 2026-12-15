import Link from 'next/link';
import { requireAdmin } from '@/lib/auth';
import { employerFacts, forwardDraft, listEmployerRequests, listLeads, practicesForEmployer, topUnclaimed } from '@/lib/leads';
import { dollars } from '@/lib/partners';
import { LeadsTable } from '@/components/Dash';
import { employerStatus, forward, sendEmployer } from '@/app/admin/(panel)/leads/actions';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Leads', robots: { index: false } };

export default async function Leads({ searchParams }: { searchParams: Promise<{ msg?: string; show?: string }> }) {
  await requireAdmin();
  const { msg, show } = await searchParams;
  const all = show === 'all';
  const [leads, top, employers] = await Promise.all([
    listLeads(all ? { limit: 200 } : { unclaimed: true, limit: 200 }), topUnclaimed(), listEmployerRequests()
  ]);
  const openEmployers = employers.filter(e => e.status !== 'closed');
  const nearby = await Promise.all(openEmployers.map(e => practicesForEmployer(e)));
  const waiting = leads.filter(l => l.accountId == null && !l.forwardedAt);

  return (
    <>
      <div className="dtop"><h1>Leads</h1>
        <nav className="monthnav" aria-label="Show"><Link href="/admin/leads" aria-current={!all ? 'page' : undefined}>Unclaimed listings</Link><Link href="/admin/leads?show=all" aria-current={all ? 'page' : undefined}>All requests</Link></nav></div>
      {msg && <p className="notice" role="status">{msg}</p>}

      {!all && <>
        <section className="sec"><h2>Requests for listings without a partner {waiting.length > 0 && <span className="badge">{waiting.length}</span>}</h2>
          <p className="where">Pass each one on to the practice by email: the patient was told it goes to them. It’s also your best opening to sign the practice up as a partner.</p>
          <LeadsTable leads={leads} empty="Nothing waiting. Requests for practices without a partner show here." admin={l => (
            <div id={`lead-${l.id}`}>
              {l.forwardedAt ? <p className="where">Sent to {l.forwardedTo} on {l.forwardedAt.slice(0, 10)}.</p> : null}
              <details className="adv" open={!l.forwardedAt && waiting[0]?.id === l.id}><summary>{l.forwardedAt ? 'Send again' : 'Send to the practice'}</summary>
                <p className="where"><Link href={`/practice/${l.practiceId}`} target="_blank">Listing</Link> has its phone and website; find their email there.</p>
                <form action={forward} className="grid2"><input type="hidden" name="id" value={l.id} />
                  <label className="f wide"><span>Practice email</span><input name="to" type="email" required defaultValue={l.forwardedTo ?? ''} /></label>
                  <label className="f wide"><span>Message</span><textarea name="text" rows={12} defaultValue={forwardDraft(l, l.practiceName ?? 'your practice')} /></label>
                  <div className="mfoot wide"><button className="btn primary" type="submit">Send from hello@</button></div></form>
              </details>
            </div>)} />
        </section>

        <section className="sec"><h2>Unclaimed listings people asked about this month</h2>
          <p className="where">Your best partner prospects: practices already getting requests through DPC Finder.</p>
          {top.length ? <div className="tw"><table className="ctab">
            <thead><tr><th>Practice</th><th>Requests</th><th>Views</th><th>Contact</th></tr></thead>
            <tbody>{top.map(t => <tr key={t.id}><td><Link href={`/practice/${t.id}`} target="_blank"><b>{t.name}</b></Link><small>{t.place}</small></td><td>{t.requests}</td><td>{t.views}</td>
              <td>{t.phone && <a href={`tel:${t.phone.replace(/[^\d+]/g, '')}`}>{t.phone}</a>}{t.web && <small><a href={t.web} target="_blank" rel="noopener noreferrer">Website</a></small>}</td></tr>)}</tbody>
          </table></div> : <p className="where">None yet this month.</p>}
        </section>
      </>}

      {all && <section className="sec"><h2>All requests</h2><LeadsTable leads={leads} empty="No requests yet." admin={l => <p className="where">{l.accountId ? `Delivered to partner · ${l.priceCents ? (l.billable ? `billed ${dollars(l.priceCents)}` : 'not billed') : 'free'}` : l.forwardedAt ? `Forwarded to ${l.forwardedTo}` : 'Waiting to be passed on'}</p>} /></section>}

      <section className="sec" id="employers"><h2>Employer requests {openEmployers.filter(e => e.status === 'new').length > 0 && <span className="badge">{openEmployers.filter(e => e.status === 'new').length}</span>}</h2>
        <p className="where">Small businesses from the <Link href="/employers" target="_blank">For employers</Link> page. Send each to two or three partner practices nearby; each one is billed at that partner’s employer price. Practices that aren’t partners are listed so you can call them.</p>
        {!openEmployers.length ? <p className="where">No open employer requests.</p> : <ul className="reqlist">{openEmployers.map((e, i) => (
          <li key={e.id} className={`card req ${e.status === 'new' ? 'new' : ''}`}>
            <div className="reqtop"><div><span className="kind k-employer">{e.status === 'new' ? 'New' : `Sent to ${e.sentTo}`}</span><b className="who">{e.company}</b><small>{e.createdAt.slice(0, 16)} UTC · #{e.id}</small></div>
              <form action={employerStatus}><input type="hidden" name="id" value={e.id} /><input type="hidden" name="status" value="closed" /><button className="btn sm" type="submit">Close</button></form></div>
            <ul className="facts">{employerFacts(e).map(f => <li key={f}>{f}</li>)}</ul>
            <p className="contact"><span>{e.contactName}</span><a href={`mailto:${e.email}`}>{e.email}</a>{e.phone && <a href={`tel:${e.phone.replace(/[^\d+]/g, '')}`}>{e.phone}</a>}</p>
            {e.message && <p className="msg">{e.message}</p>}
            {e.lat == null ? <p className="warnt">Couldn’t place ZIP {e.zip} on the map, so there’s no list of practices nearby.</p>
              : !nearby[i].length ? <p className="warnt">No in-person practices within 30 miles.</p> : (
              <form action={sendEmployer}><input type="hidden" name="id" value={e.id} />
                <ul className="pickl">{nearby[i].map(p => (
                  <li key={p.id}><label className="chk"><input type="checkbox" name="practice_id" value={p.id} disabled={!p.partner || p.sent} />
                    <span><b>{p.name}</b> <small>{p.place} · {p.miles.toFixed(1)} mi{p.partner ? ` · partner, ${dollars(p.partner.priceCents)}` : ' · not a partner'}{p.sent ? ' · already sent' : ''}{!p.partner && p.phone ? ` · ${p.phone}` : ''}</small></span></label></li>))}</ul>
                <div className="row"><button className="btn primary" type="submit">Send to ticked partners</button></div>
              </form>)}
          </li>))}</ul>}
        {employers.some(e => e.status === 'closed') && <details className="adv"><summary>Closed employer requests</summary>
          <ul className="plist">{employers.filter(e => e.status === 'closed').map(e => <li key={e.id}><div><b>{e.company}</b><small>{e.createdAt.slice(0, 10)} · {e.email} · sent to {e.sentTo}</small></div>
            <form action={employerStatus}><input type="hidden" name="id" value={e.id} /><input type="hidden" name="status" value={e.sentTo ? 'sent' : 'new'} /><button className="btn sm" type="submit">Reopen</button></form></li>)}</ul></details>}
      </section>
    </>
  );
}
