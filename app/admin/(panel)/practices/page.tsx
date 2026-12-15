import Link from 'next/link';
import { requireAdmin } from '@/lib/auth';
import { findPractices, PAGE_SIZE, STATES } from '@/lib/admin';
import { practicePlace, practiceStatus } from '@/app/admin/actions';
import { mapsLink } from '@/lib/google';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Practices', robots: { index: false, follow: false } };

type Search = { q?: string; state?: string; status?: string; listing?: string; page?: string; msg?: string };

const STATUS_NEXT: Record<string, [to: string, label: string][]> = {
  open: [['unverified', 'Mark unverified'], ['closed', 'Mark closed']],
  unverified: [['open', 'Confirm open'], ['closed', 'Mark closed']],
  closed: [['open', 'Reopen'], ['unverified', 'Mark unverified']]
};

export default async function Practices({ searchParams }: { searchParams: Promise<Search> }) {
  await requireAdmin();
  const sp = await searchParams;
  const page = Math.max(1, parseInt(sp.page || '1', 10) || 1);
  const [{ rows, total }] = await Promise.all([
    findPractices({ q: sp.q, state: sp.state, status: sp.status, listing: sp.listing, page })
  ]);
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const qs = (patch: Partial<Search>) => {
    const u = new URLSearchParams();
    for (const [k, v] of Object.entries({ q: sp.q, state: sp.state, status: sp.status, listing: sp.listing, page: String(page), ...patch })) if (v && k !== 'msg') u.set(k, v);
    return `/admin/practices?${u}`;
  };
  const here = qs({});

  return (
    <>
      <div className="dtop"><h1>Practices</h1><span className="where">{total.toLocaleString()} {total === 1 ? 'match' : 'matches'}</span></div>
      {sp.msg && <p className="notice" role="status">{sp.msg}</p>}

      <form className="searchrow" action="/admin/practices" method="get" role="search">
        <label className="f"><span>Search</span><input name="q" defaultValue={sp.q} placeholder="Name, city, ZIP, phone or id" /></label>
        <label className="f nar"><span>State</span>
          <select name="state" defaultValue={sp.state ?? ''}><option value="">Any</option>{STATES.map(s => <option key={s}>{s}</option>)}</select></label>
        <label className="f nar"><span>Status</span>
          <select name="status" defaultValue={sp.status ?? ''}><option value="">Any</option><option value="open">Open</option><option value="unverified">Unverified</option><option value="closed">Closed</option></select></label>
        <label className="f nar"><span>Listing</span>
          <select name="listing" defaultValue={sp.listing ?? ''}><option value="">Any</option><option value="full">Full</option><option value="basic">Basic</option><option value="unpriced">No prices</option></select></label>
        <button className="btn dark" type="submit">Search</button>
        {(sp.q || sp.state || sp.status || sp.listing) && <Link className="btn" href="/admin/practices">Clear</Link>}
      </form>

      {!rows.length ? <p className="where">No practices match.</p> : (
        <div className="tw"><table className="ctab prac">
          <thead><tr><th>Practice</th><th>Status</th><th>Listing</th><th>Source</th><th>Google</th><th>Updated</th><th><span className="vh">Actions</span></th></tr></thead>
          <tbody>{rows.map(p => (
            <tr key={p.id}>
              <td><Link href={`/practice/${p.id}`} target="_blank"><b>{p.name}</b></Link><small>{p.city}{p.state ? `, ${p.state}` : ''}{p.phone ? ` · ${p.phone}` : ''}</small></td>
              <td><span className={`st st-${p.status}`}>{p.status}</span></td>
              <td>{p.listing}{p.priced ? '' : <small>no prices</small>}</td>
              <td><small>{p.src}</small></td>
              <td>{p.gplace ? <a href={mapsLink(p.name, p.gplace)} target="_blank" rel="noopener">Linked</a> : <small>{p.gplaceAt ? 'No match' : 'Not looked up'}</small>}
                <details className="gedit"><summary>Edit</summary>
                  <form action={practicePlace} className="row"><input type="hidden" name="id" value={p.id} /><input type="hidden" name="back" value={here} />
                    <input name="place" defaultValue={p.gplace ?? ''} placeholder="Place ID (ChIJ…)" aria-label={`Google place ID for ${p.name}`} />
                    <button className="btn sm" type="submit">Save</button></form></details></td>
              <td><small>{p.updated.slice(0, 10)}</small></td>
              <td><div className="row">{STATUS_NEXT[p.status]?.map(([to, label]) => (
                <form key={to} action={practiceStatus}>
                  <input type="hidden" name="id" value={p.id} /><input type="hidden" name="status" value={to} /><input type="hidden" name="back" value={here} />
                  <button className={`btn sm${to === 'closed' ? ' warnbtn' : ''}`} type="submit">{label}</button>
                </form>))}</div></td>
            </tr>))}</tbody>
        </table></div>
      )}

      {pages > 1 && (
        <nav className="pager" aria-label="Pages">
          {page > 1 ? <Link className="btn" href={qs({ page: String(page - 1) })}>Previous</Link> : <span />}
          <span className="where">Page {page} of {pages}</span>
          {page < pages ? <Link className="btn" href={qs({ page: String(page + 1) })}>Next</Link> : <span />}
        </nav>
      )}
      <p className="small where">Google: the place ID behind a listing’s Google reviews. <code>npm run google:match</code> finds them; fix a wrong one here (Google’s Place ID Finder shows the ID for any business), or save it empty for “no Google listing”.</p>
      <p className="small where">To change prices, hours or other details, open the practice page and use “Update the listing”; the change comes back here as a submission to approve.</p>
    </>
  );
}
