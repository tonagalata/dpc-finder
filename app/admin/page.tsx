import Link from 'next/link';
import { redirect } from 'next/navigation';
import { isAdmin } from '@/lib/auth';
import { getPractice, listSubmissions } from '@/lib/db';
import type { Practice, Submission } from '@/lib/types';
import { approve, approveResearch, logout, reject } from './actions';
import { Shell } from '@/components/Dash';
import { adminNav } from './nav';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Review submissions', robots: { index: false } };

const LABEL: Record<string, string> = {
  name: 'Name', care_type: 'Care type', accepting: 'Taking new patients', street: 'Street', city: 'City', state: 'State', zip: 'ZIP',
  phone: 'Phone', website: 'Website', fees: 'Monthly fees', joining_fee: 'Joining fee', hours: 'Hours', family: 'Family pricing',
  doctor: 'Doctor', details: 'Anything else', role: 'Submitted by', reason: 'Problem', talk: 'Reach your doctor', disc: 'Discounts',
  ages: 'Ages seen', other: 'Other fees', evidence: 'Evidence (not published)', sources: 'Pages read (not published)'
};
const KIND = { add: 'New practice', update: 'Update', report: 'Report' };

function current(p: Practice | null, k: string): string {
  if (!p) return '';
  const tiers = p.tiers?.map(t => `${t[0]}-${t[1]}: ${t[2]}`).join('\n') ?? '';
  const m: Record<string, string | null | undefined> = {
    name: p.name, phone: p.phone, website: p.web, talk: p.talk, disc: p.disc, ages: p.ages, other: p.other, fees: tiers, joining_fee: p.start?.toString(), hours: p.hours, family: p.family, doctor: p.doc,
    street: p.lat != null ? p.addr.split(',').slice(0, -2).join(',').trim() : '', city: p.lat != null ? p.addr.split(',').slice(-2, -1)[0]?.trim() : '',
    accepting: p.acc == null ? 'Not sure' : p.acc ? 'Yes' : 'No', care_type: p.mode === 'virtual' ? 'Virtual only' : 'In person', state: p.state, zip: p.zip
  };
  return (m[k] ?? '').replace(/^Not posted$/, '');
}

export default async function Admin({ searchParams }: { searchParams: Promise<{ status?: string; msg?: string }> }) {
  if (!(await isAdmin())) redirect('/admin/login');
  const { status = 'pending', msg } = await searchParams;
  const st = (['pending', 'approved', 'rejected'].includes(status) ? status : 'pending') as Submission['status'];
  const subs = await listSubmissions(st, 500);
  const practices = new Map<string, Practice | null>();
  for (const s of subs) if (s.practiceId && !practices.has(s.practiceId)) practices.set(s.practiceId, await getPractice(s.practiceId));

  return (
    <Shell who="Admin" nav={await adminNav()} current="/admin" signOut={logout}>
        <h1>Submissions</h1>
        <nav className="tabs">{(['pending', 'approved', 'rejected'] as const).map(s => <Link key={s} href={`/admin?status=${s}`} aria-current={s === st ? 'page' : undefined}>{s[0].toUpperCase() + s.slice(1)}</Link>)}</nav>
        {msg && <p className="notice" role="status">{msg}</p>}
        {st === 'pending' && subs.some(s => s.data.role?.includes('research')) && (
          <form action={approveResearch} className="searchrow bulk">
            <label className="chk"><input type="checkbox" name="confirm" value="yes" /> I’ve spot-checked them: publish all {subs.filter(s => s.data.role?.includes('research') && s.kind === 'update' && s.data.fees).length} automated results that found prices</label>
            <button className="btn dark" type="submit">Publish researched prices</button>
          </form>)}
        {!subs.length && <p className="where">Nothing {st} right now.</p>}
        {subs.map(s => {
          const p = s.practiceId ? practices.get(s.practiceId) ?? null : null;
          const keys = Object.keys(s.data).filter(k => s.data[k as keyof typeof s.data]);
          return (
            <article key={s.id} className="subcard">
              <header><h2>{KIND[s.kind]}: {s.data.name || p?.name || 'Unnamed'}</h2>
                <span className="where">#{s.id} · {s.createdAt} UTC{s.contact ? <> · <a href={`mailto:${s.contact}`}>{s.contact}</a></> : ''}{p ? <> · <Link href={`/practice/${p.id}`} target="_blank">current listing</Link></> : ''}</span></header>
              <table className="ctab diff"><thead><tr><th>Field</th>{p && <th>Now</th>}<th>Submitted</th></tr></thead>
                <tbody>{keys.map(k => { const now = current(p, k), v = String(s.data[k as keyof typeof s.data]); return (
                  <tr key={k} className={p && now && now !== v ? 'chg' : ''}><th scope="row">{LABEL[k] || k}</th>{p && <td>{now}</td>}<td>{v}</td></tr>); })}</tbody></table>
              {s.status === 'pending' ? (
                <div className="subacts">
                  <form action={approve}><input type="hidden" name="id" value={s.id} /><button className="btn primary" type="submit">Approve and publish</button></form>
                  <form action={reject} className="rej"><input type="hidden" name="id" value={s.id} /><input name="why" placeholder="Reason (optional)" /><button className="btn" type="submit">Reject</button></form>
                  <details><summary>Edit before publishing</summary>
                    <form action={approve}><input type="hidden" name="id" value={s.id} />
                      <textarea name="data" rows={10} defaultValue={JSON.stringify(s.data, null, 2)} />
                      <button className="btn dark" type="submit">Publish with edits</button></form>
                  </details>
                </div>
              ) : <p className="where">{s.status === 'approved' ? 'Published' : 'Rejected'} {s.reviewedAt}: {s.result}</p>}
            </article>
          );
        })}
    </Shell>
  );
}
