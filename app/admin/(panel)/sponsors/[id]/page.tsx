import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireAdmin } from '@/lib/auth';
import { listUsers } from '@/lib/clinic';
import { accountPractices, dailySeries, getAccount, listLeads, monthStats, searchPractices, thisMonth } from '@/lib/sponsors';
import { listInvoices } from '@/lib/invoices';
import { DailyChart, Kpis, LeadsTable } from '@/components/Dash';
import { dropUser, invite, link, makeInvoice, removeSponsor, unlink, updateSponsor, voidRange } from '@/app/admin/(panel)/sponsors/actions';
import SponsorForm from '@/app/admin/(panel)/sponsors/SponsorForm';
import InvoiceTable from '@/app/admin/(panel)/sponsors/InvoiceTable';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Sponsor', robots: { index: false } };

const lastMonth = () => { const d = new Date(); d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() - 1); return d.toISOString().slice(0, 7); };

export default async function SponsorPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ msg?: string; invite?: string; q?: string }> }) {
  await requireAdmin();
  const id = Number((await params).id);
  const { msg, invite: inviteUrl, q } = await searchParams;
  const a = await getAccount(id);
  if (!a) notFound();
  const [s, series, listings, users, leads, invoices, found] = await Promise.all([
    monthStats(id), dailySeries(id), accountPractices(id), listUsers(id), listLeads(id, 50), listInvoices({ accountId: id }), q ? searchPractices(q) : Promise.resolve(null)
  ]);
  const back = `/admin/sponsors/${id}`;

  return (
    <>
      <p className="crumb"><Link href="/admin/sponsors">Sponsors</Link></p>
      <div className="dtop"><h1>{a.name}</h1>{a.contactEmail && <Link className="btn" href={`/admin/inbox/new?to=${encodeURIComponent(a.contactEmail)}&account=${id}`}>Email them</Link>}<span className={`st ${a.status}`}>{a.status === 'active' ? 'Live' : a.status === 'paused' ? 'Paused by clinic' : 'Suspended'}</span></div>
      {msg && <p className="notice" role="status">{msg}</p>}
      {inviteUrl && <div className="copybox"><label className="f wide"><span>Invite link (shown once)</span><input readOnly value={inviteUrl} /></label></div>}

      <section className="sec"><h2>This month</h2><Kpis s={s} budgetCents={a.budgetCents} cpcCents={a.cpcCents} /><DailyChart series={series} /></section>

      <section className="sec"><h2>Sponsored listings</h2>
        {listings.length ? <ul className="plist">{listings.map(p => (
          <li key={p.id}><div><b>{p.name}</b><small>{p.addr}{p.status !== 'open' ? ` (${p.status})` : ''}</small></div>
            <div className="row"><Link className="btn" href={`/practice/${p.id}`} target="_blank">View</Link>
              <form action={unlink}><input type="hidden" name="id" value={id} /><input type="hidden" name="practice_id" value={p.id} /><button className="btn" type="submit">Unlink</button></form></div></li>))}</ul>
          : <p className="warnt">No listing linked yet, so nothing is shown as sponsored.</p>}
        <form className="searchrow" action={back}><label className="f"><span>Find a listing to link</span><input name="q" defaultValue={q} placeholder="Practice name, city or listing ID" /></label><button className="btn" type="submit">Search</button></form>
        {found && (found.length ? <ul className="plist">{found.map(p => (
          <li key={p.id}><div><b>{p.name}</b><small>{p.addr}</small></div>
            {p.sponsor ? <small className="warnt">Sponsored by {p.sponsor}</small> : (
              <form action={link}><input type="hidden" name="id" value={id} /><input type="hidden" name="practice_id" value={p.id} /><button className="btn primary" type="submit">Link</button></form>)}</li>))}</ul>
          : <p className="where">No listings match “{q}”. If the clinic isn’t listed yet, add it from the site’s “Add your practice” form and approve it.</p>)}
      </section>

      <section className="sec"><h2>Clinic dashboard access</h2>
        {users.length > 0 && <ul className="plist">{users.map(u => (
          <li key={u.id}><div><b>{u.email}</b><small>{u.active ? (u.lastLogin ? `Last signed in ${u.lastLogin} UTC` : 'Account set up') : `Invite pending until ${u.inviteExpires} UTC`}</small></div>
            <div className="row">
              <form action={invite}><input type="hidden" name="id" value={id} /><input type="hidden" name="email" value={u.email} /><button className="btn" type="submit">{u.active ? 'Send password reset link' : 'New invite link'}</button></form>
              <form action={dropUser}><input type="hidden" name="id" value={id} /><input type="hidden" name="user_id" value={u.id} /><button className="btn" type="submit">Remove</button></form>
            </div></li>))}</ul>}
        <form action={invite} className="searchrow"><input type="hidden" name="id" value={id} />
          <label className="f"><span>Email</span><input name="email" type="email" required placeholder="owner@clinic.com" /></label>
          <label className="f"><span>Name <i>optional</i></span><input name="user_name" /></label>
          <button className="btn primary" type="submit">Create invite link</button></form>
      </section>

      <section className="sec"><h2>Invoices</h2>
        <form action={makeInvoice} className="searchrow"><input type="hidden" name="id" value={id} />
          <label className="f"><span>Month</span><input name="month" type="month" defaultValue={lastMonth()} max={thisMonth()} /></label>
          <button className="btn" type="submit">Draft the month’s click invoice</button>
          <Link className="btn" href={`/admin/invoices/new?account=${id}`}>New custom invoice</Link></form>
        {invoices.length > 0 && <InvoiceTable invoices={invoices} />}
        <details className="adv"><summary>Remove charges for suspicious clicks</summary>
          <form action={voidRange} className="searchrow"><input type="hidden" name="id" value={id} />
            <label className="f"><span>From</span><input type="date" name="from" required /></label><label className="f"><span>To</span><input type="date" name="to" required /></label>
            <button className="btn" type="submit">Remove charges</button></form>
          <p className="where">Repeat clicks from the same visitor within 24 hours, and known bots, are never charged. Use this for anything else that looks wrong.</p></details>
      </section>

      <section className="sec"><h2>Recent requests</h2><LeadsTable leads={leads} /></section>

      <section className="sec"><h2>Settings</h2><SponsorForm a={a} action={updateSponsor} submit="Save changes" /></section>

      <section className="sec danger"><h2>Delete sponsor</h2>
        <form action={removeSponsor} className="searchrow"><input type="hidden" name="id" value={id} />
          <label className="chk"><input type="checkbox" name="confirm" value="yes" /> Delete {a.name}, its logins and listing links</label>
          <button className="btn" type="submit">Delete</button></form></section>
    </>
  );
}
