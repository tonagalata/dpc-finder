import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireAdmin } from '@/lib/auth';
import { getPractice, getSubmission } from '@/lib/db';
import { queuePosition, sourceOf } from '@/lib/admin';
import { EMPTY, filledFields } from '@/lib/apply';
import type { Practice } from '@/lib/types';
import { approve, reject } from '@/app/admin/actions';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Review submission', robots: { index: false } };

const LABEL: Record<string, string> = {
  name: 'Name', care_type: 'Care type', accepting: 'Taking new patients', street: 'Street', city: 'City', state: 'State', zip: 'ZIP',
  phone: 'Phone', website: 'Website', fees: 'Monthly fees', joining_fee: 'Joining fee', hours: 'Hours', family: 'Family pricing',
  doctor: 'Clinicians', details: 'Anything else', reason: 'Problem', talk: 'How to reach the doctor', disc: 'Discounts',
  ages: 'Ages seen', other: 'Other fees'
};
const KIND: Record<string, string> = { add: 'New practice', update: 'Update', report: 'Report' };
const SOURCE = { research: 'Automated research', practice: 'The practice', patient: 'A patient', other: 'Someone else' };
const HIDDEN = new Set(['role', 'evidence', 'sources']);

function current(p: Practice | null, k: string): string {
  if (!p) return '';
  const m: Record<string, string | null | undefined> = {
    name: p.name, phone: p.phone, website: p.web, talk: p.talk, disc: p.disc, ages: p.ages, other: p.other, joining_fee: p.start?.toString(), hours: p.hours, family: p.family, doctor: p.doc,
    fees: p.tiers?.map(t => `${t[0]}-${t[1]}: ${t[2]}`).join('\n') ?? '',
    street: p.lat != null ? p.addr.split(',').slice(0, -2).join(',').trim() : '', city: p.lat != null ? p.addr.split(',').slice(-2, -1)[0]?.trim() : '',
    accepting: p.acc == null ? 'Not sure' : p.acc ? 'Yes' : 'No', care_type: p.mode === 'virtual' ? 'Virtual only' : 'In person', state: p.state, zip: p.zip
  };
  return (m[k] ?? '').replace(/^Not posted$/, '');
}
const ext = (u: string) => (/^https?:\/\//i.test(u) ? u : `https://${u}`);

export default async function Review({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ msg?: string }> }) {
  await requireAdmin();
  const id = Number((await params).id);
  const { msg } = await searchParams;
  const s = await getSubmission(id);
  if (!s || s.kind === 'feature') notFound();
  const [p, q] = await Promise.all([s.practiceId ? getPractice(s.practiceId) : null, queuePosition(id)]);
  const d = s.data as Record<string, string | undefined>;
  const src = sourceOf(d.role);
  const keys = Object.keys(d).filter(k => d[k] && !HIDDEN.has(k));
  const pending = s.status === 'pending';
  const sources = String(d.sources ?? '').split(/\s+/).filter(u => /^https?:\/\//.test(u));
  const gapsOnly = s.kind === 'update' && src === 'research' && !!p;
  const has = gapsOnly ? filledFields(p!) : new Set<string>();
  const kept = keys.filter(k => has.has(k) && !EMPTY.test(String(d[k]).trim()) && current(p, k) !== String(d[k]));
  const notDpc = s.kind === 'report' && /not a DPC|isn.t a DPC/i.test(d.reason ?? '');

  return (
    <>
      <p className="crumb"><Link href={`/admin/submissions?status=${s.status}`}>Submissions</Link>{pending && q.pos > 0 && <> · {q.pos} of {q.total} waiting</>}</p>
      <div className="dtop">
        <h1 className="subjh"><span className={`kind k-${s.kind}`}>{KIND[s.kind]}</span> {d.name || p?.name || 'Unnamed'}</h1>
        {pending && <nav className="row" aria-label="Queue">
          {q.prev ? <Link className="btn sm" href={`/admin/submissions/${q.prev}`} aria-label="Previous">←</Link> : <span className="btn sm off" aria-hidden="true">←</span>}
          {q.next ? <Link className="btn sm" href={`/admin/submissions/${q.next}`}>Skip →</Link> : null}
        </nav>}
      </div>
      <p className="where">#{s.id} · {SOURCE[src]}{s.contact ? <> · <a href={`mailto:${s.contact}`}>{s.contact}</a></> : ''} · {s.createdAt} UTC
        {p && <> · <Link href={`/practice/${p.id}`} target="_blank">current listing</Link></>}
        {d.website && <> · <a href={ext(d.website)} target="_blank" rel="noopener noreferrer">website</a></>}</p>
      {msg && <p className="notice" role="status">{msg}</p>}
      {!pending && <p className="notice warnbox">{s.status === 'approved' ? 'Published' : 'Rejected'} {s.reviewedAt}: {s.result}</p>}
      {pending && gapsOnly && <p className="where">Research only fills empty fields. {kept.length ? `${kept.length} ${kept.length === 1 ? 'field already has' : 'fields already have'} details, so ${kept.length === 1 ? 'it stays' : 'they stay'} as is.` : 'Nothing on this listing will be replaced.'}</p>}
      {pending && notDpc && <p className="notice warnbox">Publishing this report removes {p?.name ?? 'the listing'} from the directory (marked as not DPC). Check the evidence first.</p>}
      {pending && s.kind === 'report' && !notDpc && /closed/i.test(d.reason ?? '') && <p className="notice warnbox">Publishing this marks {p?.name ?? 'the listing'} as closed.</p>}

      <div className="tw"><table className="ctab diff">
        <thead><tr><th>Field</th>{p && <th>Now</th>}<th>{s.kind === 'report' ? 'Reported' : 'Will become'}</th></tr></thead>
        <tbody>{keys.map(k => {
          const v = String(d[k]), now = current(p, k), skip = EMPTY.test(v.trim()), same = !!p && now === v, keep = !same && !skip && kept.includes(k);
          return (
            <tr key={k} className={skip || keep ? 'skip' : p && !same ? 'chg' : ''}><th scope="row">{LABEL[k] || k}</th>{p && <td>{now || <span className="muted">empty</span>}</td>}
              <td>{skip ? <span className="muted">{v}: no information, so the listing keeps its current value</span>
                : keep ? <><span className="keepnote">Kept as is</span> <span className="muted">Research found: {v}</span></> : v}
                {same && <small className="muted"> (no change)</small>}{gapsOnly && !keep && !skip && !same && <small className="fillnote"> fills an empty field</small>}</td></tr>);
        })}</tbody>
      </table></div>

      {(d.evidence || sources.length > 0) && <section className="card evid">
        <h2>What the research found <small>not published</small></h2>
        {d.evidence && <p>{d.evidence}</p>}
        {sources.length > 0 && <ul>{sources.map(u => <li key={u}><a href={u} target="_blank" rel="noopener noreferrer">{u.replace(/^https?:\/\/(www\.)?/, '')}</a></li>)}</ul>}
      </section>}

      {pending && <div className="decide">
        <form action={approve} className="pubform"><input type="hidden" name="id" value={id} /><input type="hidden" name="next" value="1" />
          <button className="btn primary" type="submit">{s.kind === 'report' ? 'Publish report' : 'Publish'}{q.next ? ' and next' : ''}</button>
          {kept.length > 0 && <label className="chk replace"><input type="checkbox" name="replace" value="1" /> Also replace the {kept.length} kept {kept.length === 1 ? 'field' : 'fields'} with the research</label>}</form>
        <form action={reject} className="rej"><input type="hidden" name="id" value={id} /><input type="hidden" name="next" value="1" />
          <input name="why" placeholder="Reason (optional)" aria-label="Reason for rejecting" /><button className="btn" type="submit">Reject{q.next ? ' and next' : ''}</button></form>
        <details className="adv"><summary>Edit before publishing</summary>
          <form action={approve}><input type="hidden" name="id" value={id} /><input type="hidden" name="next" value="1" />
            <textarea name="data" rows={12} defaultValue={JSON.stringify(s.data, null, 2)} aria-label="Submission details as JSON" />
            <button className="btn dark" type="submit">Publish with edits</button></form>
        </details>
      </div>}
    </>
  );
}
