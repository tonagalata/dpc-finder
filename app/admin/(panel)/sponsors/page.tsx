import Link from 'next/link';
import { redirect } from 'next/navigation';
import { isAdmin } from '@/lib/auth';
import { dollars, listAccounts } from '@/lib/sponsors';
import { Shell, pct } from '@/components/Dash';
import { adminNav } from '../nav';
import { logout } from '../actions';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Sponsors', robots: { index: false } };

const STATUS = { active: 'Live', paused: 'Paused by clinic', suspended: 'Suspended' };

export default async function Sponsors({ searchParams }: { searchParams: Promise<{ msg?: string }> }) {
  if (!(await isAdmin())) redirect('/admin/login');
  const { msg } = await searchParams;
  const accounts = await listAccounts();
  const tot = accounts.reduce((t, a) => ({ spend: t.spend + a.month.spendCents, clicks: t.clicks + a.month.clicks, leads: t.leads + a.month.leads + a.month.calls + a.month.websites + a.month.directions }), { spend: 0, clicks: 0, leads: 0 });
  return (
    <Shell who="Admin" nav={await adminNav()} current="/admin/sponsors" signOut={logout}>
      <div className="dtop"><h1>Sponsors</h1><Link className="btn primary" href="/admin/sponsors/new">New sponsor</Link></div>
      {msg && <p className="notice" role="status">{msg}</p>}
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
    </Shell>
  );
}
