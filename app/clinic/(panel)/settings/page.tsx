import Link from 'next/link';
import { redirect } from 'next/navigation';
import { currentClinic } from '@/lib/clinic';
import { accountPractices, dollars, monthStats } from '@/lib/sponsors';
import { Shell } from '@/components/Dash';
import { clinicLogout, toggleSponsorship, updateSponsorship } from '../actions';
import { clinicNav } from '../nav';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Sponsorship settings', robots: { index: false } };

export default async function Settings({ searchParams }: { searchParams: Promise<{ msg?: string }> }) {
  const me = await currentClinic();
  if (!me) redirect('/clinic/login');
  const { account } = me;
  const { msg } = await searchParams;
  const [listings, s] = await Promise.all([accountPractices(account.id), monthStats(account.id)]);

  return (
    <Shell who={me.user.email} nav={clinicNav()} current="/clinic/settings" signOut={clinicLogout}>
      <h1>Sponsorship</h1>
      {msg && <p className="notice" role="status">{msg}</p>}

      <section className="sec"><h2>Status</h2>
        <div className="statusrow">
          <p><span className={`st ${account.status}`}>{account.status === 'active' ? 'Live' : account.status === 'paused' ? 'Paused' : 'On hold'}</span>
            {account.status === 'active' ? ' Your listing shows as sponsored to nearby searches.' : account.status === 'paused' ? ' Not shown as sponsored, and not charged.' : ' Contact DPC Finder to restart your sponsorship.'}</p>
          {account.status !== 'suspended' && <form action={toggleSponsorship}><input type="hidden" name="to" value={account.status === 'active' ? 'paused' : 'active'} />
            <button className={`btn ${account.status === 'active' ? '' : 'primary'}`} type="submit">{account.status === 'active' ? 'Pause sponsorship' : 'Turn sponsorship on'}</button></form>}
        </div></section>

      <section className="sec"><h2>Budget and message</h2>
        <form action={updateSponsorship} className="grid2 card">
          <label className="f"><span>Monthly budget ($)</span><input name="budget" inputMode="decimal" defaultValue={(account.budgetCents / 100).toFixed(2)} required />
            <small>You’ve used {dollars(s.spendCents)} this month. Sponsored placement pauses automatically when the budget is reached.</small></label>
          <div className="f"><span>Price per click</span><b className="fixed">{dollars(account.cpcCents)}</b><small>Set in your agreement with DPC Finder.</small></div>
          <label className="f wide"><span>Message under your name</span><input name="tagline" maxLength={90} defaultValue={account.tagline ?? ''} placeholder="Same-day visits, text your doctor, $0 copays" />
            <small>Up to 90 characters. Keep it factual: what patients get, not medical claims.</small></label>
          <div className="mfoot wide"><button className="btn primary" type="submit">Save</button></div>
        </form></section>

      <section className="sec"><h2>Your listings</h2>
        {listings.length ? <ul className="plist">{listings.map(p => <li key={p.id}><div><b>{p.name}</b><small>{p.addr}</small></div><Link className="btn" href={`/practice/${p.id}`} target="_blank">View listing</Link></li>)}</ul> : <p className="where">None linked yet.</p>}
        <p className="where">To change prices, hours or other details on your listing, use “I run this practice” on the listing page. DPC Finder reviews changes before they go live.</p>
      </section>

      <section className="sec"><h2>Shown to searches within</h2><p><b>{account.reachMiles} miles</b> of your practice. Contact DPC Finder to change it.</p></section>
    </Shell>
  );
}
