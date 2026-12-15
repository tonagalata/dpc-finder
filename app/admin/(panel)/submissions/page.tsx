import Link from 'next/link';
import { requireAdmin } from '@/lib/auth';
import { db } from '@/lib/db';
import { reviewQueue, type QueueRow } from '@/lib/admin';
import { bulkReview } from '@/app/admin/actions';
import BulkBar from './BulkBar';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Submissions', robots: { index: false } };

const KIND: Record<string, string> = { add: 'New practice', update: 'Update', report: 'Report' };
const SOURCE: Record<QueueRow['source'], string> = { research: 'Automated research', practice: 'The practice', patient: 'A patient', other: 'Someone else' };
const ago = (t: string) => {
  const m = Math.max(0, (Date.now() - Date.parse(t.replace(' ', 'T') + 'Z')) / 6e4);
  return m < 60 ? `${Math.round(m)}m ago` : m < 1440 ? `${Math.round(m / 60)}h ago` : m < 43200 ? `${Math.round(m / 1440)}d ago` : t.slice(0, 10);
};
const summary = (r: QueueRow) => r.kind === 'report' ? (r.reason ?? 'Report') : r.fields.length ? r.fields.slice(0, 4).join(', ') + (r.fields.length > 4 ? ` +${r.fields.length - 4}` : '') : 'Nothing new to add';

export default async function Submissions({ searchParams }: { searchParams: Promise<{ status?: string; msg?: string; kind?: string; src?: string }> }) {
  await requireAdmin();
  const sp = await searchParams;
  const st = ['pending', 'approved', 'rejected'].includes(sp.status ?? '') ? sp.status! : 'pending';
  const kind = sp.kind && KIND[sp.kind] ? sp.kind : undefined;
  const src = sp.src && sp.src in SOURCE ? sp.src : undefined;
  const [all, counts] = await Promise.all([
    reviewQueue(st),
    db().execute(`SELECT status, COUNT(*) AS n FROM submissions WHERE kind != 'feature' GROUP BY status`).then(r => Object.fromEntries(r.rows.map(x => [String(x.status), Number(x.n)])))
  ]);
  const rows = all.filter(r => (!kind || r.kind === kind) && (!src || r.source === src));
  const qs = (o: Record<string, string | undefined>) => '/admin/submissions?' + new URLSearchParams(Object.entries({ status: st, kind, src, ...o }).filter(([, v]) => v) as [string, string][]).toString();
  const here = qs({});
  const pending = st === 'pending';
  const researched = rows.filter(r => r.source === 'research' && r.kind === 'update').length;
  const chip = (k: string | undefined, label: string, n: number, key: 'kind' | 'src') => {
    const cur = key === 'kind' ? kind : src;
    return <Link key={label} href={qs({ [key]: k })} aria-current={cur === k ? 'page' : undefined}>{label} <small>{n}</small></Link>;
  };

  return (
    <>
      <div className="dtop"><h1>Submissions</h1>{pending && all.length > 0 && <Link className="btn primary" href={`/admin/submissions/${all[0].id}`}>Start reviewing</Link>}</div>
      <nav className="tabs">{(['pending', 'approved', 'rejected'] as const).map(s => <Link key={s} href={`/admin/submissions?status=${s}`} aria-current={s === st ? 'page' : undefined}>{s[0].toUpperCase() + s.slice(1)} <small>{(counts[s] ?? 0).toLocaleString()}</small></Link>)}</nav>
      {sp.msg && <p className="notice" role="status">{sp.msg}</p>}
      {all.length > 0 && <div className="filters">
        <nav className="tabs sub" aria-label="Type">{chip(undefined, 'All types', all.filter(r => !src || r.source === src).length, 'kind')}
          {Object.entries(KIND).filter(([k]) => all.some(r => r.kind === k)).map(([k, l]) => chip(k, l, all.filter(r => r.kind === k && (!src || r.source === src)).length, 'kind'))}</nav>
        <nav className="tabs sub" aria-label="From">{chip(undefined, 'Anyone', all.filter(r => !kind || r.kind === kind).length, 'src')}
          {(Object.keys(SOURCE) as QueueRow['source'][]).filter(k => all.some(r => r.source === k)).map(k => chip(k, SOURCE[k], all.filter(r => r.source === k && (!kind || r.kind === kind)).length, 'src'))}</nav>
      </div>}

      {!rows.length ? <div className="empty"><h2>{pending ? 'All caught up' : `Nothing ${st}`}</h2><p>{pending ? 'New listings, updates and reports show up here for review.' : 'Try another filter.'}</p></div> : <>
        {pending && <>
          <form id="bulk" action={bulkReview}><input type="hidden" name="back" value={here} /></form>
          <BulkBar researched={researched} />
        </>}
        <div className="tw"><table className="ctab queue">
          <thead><tr>{pending && <th className="cb"><span className="vh">Select</span></th>}<th>Practice</th><th className="typ">Type</th><th>What’s in it</th><th className="from">From</th><th className="when">{pending ? 'Received' : 'Reviewed'}</th></tr></thead>
          <tbody>{rows.map(r => (
            <tr key={r.id}>
              {pending && <td className="cb"><input type="checkbox" name="ids" value={r.id} form="bulk" data-src={r.source} data-kind={r.kind} aria-label={`Select ${r.name}`} /></td>}
              <td><Link className="rowlink" href={`/admin/submissions/${r.id}`}><b>{r.name}</b></Link><small>{r.place || '—'}</small></td>
              <td className="typ"><span className={`kind k-${r.kind}`}>{KIND[r.kind] ?? r.kind}</span></td>
              <td className="what">{r.hasPrices && <span className="tag price">Prices</span>}<span>{summary(r)}</span>{!pending && r.result && <small>{r.result}</small>}</td>
              <td className="from">{SOURCE[r.source]}{r.contact && <small>{r.contact}</small>}</td>
              <td className="when"><time title={`${r.createdAt} UTC`}>{ago(pending ? r.createdAt : r.reviewedAt ?? r.createdAt)}</time></td>
            </tr>))}</tbody>
        </table></div>
      </>}
      <p className="where mt">Practices asking to become partners are under <Link href="/admin/partners#requests">Partners</Link>.</p>
    </>
  );
}
