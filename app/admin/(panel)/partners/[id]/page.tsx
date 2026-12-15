import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireAdmin } from '@/lib/auth';
import { listUsers } from '@/lib/clinic';
import { accountPractices, dollars, getAccount, lastMonth, searchPractices, thisMonth } from '@/lib/partners';
import { accountReport, dailySeries, listLeads, reportSent } from '@/lib/leads';
import { listInvoices, monthLabel } from '@/lib/invoices';
import { DailyChart, LeadsTable, ReportKpis } from '@/components/Dash';
import { dropUser, emailReport, invite, link, makeInvoice, removePartner, unlink, updatePartner } from '@/app/admin/(panel)/partners/actions';
import { billable } from '@/app/admin/(panel)/leads/actions';
import PartnerForm from '@/app/admin/(panel)/partners/PartnerForm';
import InvoiceTable from '@/app/admin/(panel)/partners/InvoiceTable';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Partner', robots: { index: false } };

export default async function PartnerPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ msg?: string; invite?: string; q?: string }> }) {
  await requireAdmin();
  const id = Number((await params).id);
  const { msg, invite: inviteUrl, q } = await searchParams;
  const a = await getAccount(id);
  if (!a) notFound();
  const listings = await accountPractices(id);
  const [r, series, users, leads, invoices, found, sent] = await Promise.all([
    accountReport(id, thisMonth()), dailySeries(listings.map(p => p.id)), listUsers(id), listLeads({ accountId: id, limit: 50 }), listInvoices({ accountId: id }),
    q ? searchPractices(q) : Promise.resolve(null), reportSent(id, lastMonth())
  ]);
  const back = `/admin/partners/${id}`;

  return (
    <>
      <p className="crumb"><Link href="/admin/partners">Partners</Link></p>
      <div className="dtop"><h1>{a.name}</h1>{a.contactEmail && <Link className="btn" href={`/admin/inbox/new?to=${encodeURIComponent(a.contactEmail)}&account=${id}`}>Email them</Link>}<span className={`st ${a.status}`}>{a.status === 'active' ? 'Active' : 'On hold'}</span></div>
      {msg && <p className="notice" role="status">{msg}</p>}
      {inviteUrl && <div className="copybox"><label className="f wide"><span>Invite link (shown once)</span><input readOnly value={inviteUrl} /></label></div>}

      <section className="sec"><h2>This month</h2><ReportKpis now={r.now} prev={r.prev} /><DailyChart series={series} />
        <form action={emailReport} className="searchrow"><input type="hidden" name="id" value={id} />
          <label className="f"><span>Monthly report</span><input name="month" type="month" defaultValue={lastMonth()} max={thisMonth()} /></label>
          <label className="chk"><input type="checkbox" name="again" value="1" /> Send again if already sent</label>
          <button className="btn" type="submit">Email report</button></form>
        <p className="where">{sent ? `${monthLabel(lastMonth())} report sent ${sent.slice(0, 10)}.` : `${monthLabel(lastMonth())} report not sent yet.`}</p>
      </section>

      <section className="sec"><h2>Listings</h2>
        {listings.length ? <ul className="plist">{listings.map(p => (
          <li key={p.id}><div><b>{p.name}</b><small>{p.addr}{p.status !== 'open' ? ` (${p.status})` : ''}</small></div>
            <div className="row"><Link className="btn" href={`/practice/${p.id}`} target="_blank">View</Link>
              <form action={unlink}><input type="hidden" name="id" value={id} /><input type="hidden" name="practice_id" value={p.id} /><button className="btn" type="submit">Unlink</button></form></div></li>))}</ul>
          : <p className="warnt">No listing linked yet, so no requests reach them.</p>}
        <form className="searchrow" action={back}><label className="f"><span>Find a listing to link</span><input name="q" defaultValue={q} placeholder="Practice name, city or listing ID" /></label><button className="btn" type="submit">Search</button></form>
        {found && (found.length ? <ul className="plist">{found.map(p => (
          <li key={p.id}><div><b>{p.name}</b><small>{p.addr}</small></div>
            {p.partner ? <small className="warnt">Run by {p.partner}</small> : (
              <form action={link}><input type="hidden" name="id" value={id} /><input type="hidden" name="practice_id" value={p.id} /><button className="btn primary" type="submit">Link</button></form>)}</li>))}</ul>
          : <p className="where">No listings match “{q}”. If the practice isn’t listed yet, add it from the site’s “Add your practice” form and approve it.</p>)}
        <p className="where">Linking a listing marks it Verified and sends its requests to this partner. Only link a practice you’ve confirmed runs it.</p>
      </section>

      <section className="sec"><h2>Dashboard access</h2>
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
          <button className="btn" type="submit">Draft the month’s invoice</button>
          <Link className="btn" href={`/admin/invoices/new?account=${id}`}>New custom invoice</Link></form>
        <p className="where">{a.billing === 'request' ? <>The month’s invoice is one line: the base fee (if any) plus every billable request delivered that month, except those the practice marked “Spam or fake”. Stop billing one below.</> : <>The month’s invoice is one line: the agreed monthly fee of {dollars(a.planCents)}.</>}</p>
        {invoices.length > 0 && <InvoiceTable invoices={invoices} />}
      </section>

      <section className="sec"><h2>Recent requests</h2>
        <LeadsTable leads={leads} empty="No requests delivered yet." admin={l => l.priceCents > 0 ? (
          <form action={billable} className="row billrow"><input type="hidden" name="id" value={l.id} /><input type="hidden" name="on" value={l.billable ? '0' : '1'} /><input type="hidden" name="back" value={back} />
            <small>{l.billable ? (l.status === 'invalid' ? 'Not billed: marked spam by the practice' : `Billed $${(l.priceCents / 100).toFixed(2)}`) : 'Not billed'}</small>
            <button className="btn sm" type="submit">{l.billable ? 'Don’t bill' : 'Bill it'}</button></form>) : null} /></section>

      <section className="sec"><h2>Settings</h2><PartnerForm a={a} action={updatePartner} submit="Save changes" /></section>

      <section className="sec danger"><h2>Delete partner</h2>
        <form action={removePartner} className="searchrow"><input type="hidden" name="id" value={id} />
          <label className="chk"><input type="checkbox" name="confirm" value="yes" /> Delete {a.name}, its logins and listing links</label>
          <button className="btn" type="submit">Delete</button></form></section>
    </>
  );
}
