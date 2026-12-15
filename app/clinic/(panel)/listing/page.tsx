import Link from 'next/link';
import { redirect } from 'next/navigation';
import { currentClinic } from '@/lib/clinic';
import { getPractice } from '@/lib/db';
import { accountPractices } from '@/lib/partners';
import { saveListing, toggleAlerts } from '@/app/clinic/actions';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Your listing', robots: { index: false } };

export default async function Listing({ searchParams }: { searchParams: Promise<{ msg?: string }> }) {
  const me = await currentClinic();
  if (!me) redirect('/clinic/login');
  const { account } = me;
  const { msg } = await searchParams;
  const practices = (await Promise.all((await accountPractices(account.id)).map(p => getPractice(p.id)))).filter(p => !!p);

  return (
    <>
      <h1>Your listing</h1>
      {msg && <p className="notice" role="status">{msg}</p>}
      {!practices.length && <p className="alert">No listing is linked to your account yet. DPC Finder will link it for you.</p>}
      {practices.map(p => (
        <section key={p.id} className="sec" id={`p-${p.id}`}>
          <div className="dtop"><h2>{p.name}</h2><Link className="btn" href={`/practice/${p.id}`} target="_blank">View listing</Link></div>
          <p className="where">Changes here go live straight away. To change your prices by age, hours or address, use “Update the listing” on your listing page; DPC Finder checks those first.</p>
          <form action={saveListing} className="grid2 card">
            <input type="hidden" name="practice_id" value={p.id} />
            <label className="f wide"><span>Taking new patients?</span>
              <select name="acc" defaultValue={p.acc === true ? 'yes' : p.acc === false ? 'no' : ''}>
                <option value="yes">Yes, taking new patients</option><option value="no">No, we’re full: offer our waitlist</option><option value="">Don’t say</option></select>
              <small>When you’re full, patients can join your waitlist instead of requesting an intro call. Waitlist sign-ups are free.</small></label>
            <label className="f wide"><span>About your practice <i>optional</i></span><textarea name="note" rows={4} maxLength={800} defaultValue={p.note ?? ''} placeholder="What makes your practice different, who you see, how patients reach you." /></label>
            <label className="f wide"><span>Photos <i>optional</i></span><textarea name="photos" rows={3} defaultValue={(p.photos ?? []).join('\n')} placeholder={'https://yourpractice.com/images/office.jpg\nhttps://yourpractice.com/images/dr-smith.jpg'} />
              <small>Up to 8 links to photos on your own website, one per line, starting with https://. Your office, your team, the exam room.</small></label>
            <label className="f wide"><span>Video <i>optional</i></span><input name="video" type="url" defaultValue={p.video ?? ''} placeholder="https://www.youtube.com/watch?v=…" /><small>A YouTube or Vimeo link. A short hello from the doctor works well.</small></label>
            <label className="f wide"><span>Included in the membership <i>optional</i></span><textarea name="services" rows={5} defaultValue={(p.services ?? []).join('\n')} placeholder={'Unlimited visits\nText and video with your doctor\nSame or next-day appointments\nBasic labs included'} /><small>One per line.</small></label>
            <label className="f wide"><span>Member prices <i>optional</i></span><textarea name="prices" rows={6} defaultValue={(p.prices ?? []).map(([a, b]) => `${a}: ${b}`).join('\n')} placeholder={'Lipid panel: $8\nA1c: $6\nGeneric atorvastatin, 90 days: $9\nStitches: included'} />
              <small>One per line as “Item: price”. Patients who know your prices before they call are more likely to join.</small></label>
            <label className="f wide"><span>Booking link for intro calls <i>optional</i></span><input name="booking" type="url" defaultValue={p.booking ?? ''} placeholder="https://calendly.com/yourpractice/intro" />
              <small>After a patient requests an intro call, they’re offered this link to pick a time straight away.</small></label>
            <div className="mfoot wide"><button className="btn primary" type="submit">Save</button></div>
          </form>
        </section>
      ))}

      <section className="sec"><h2>Request emails</h2>
        <div className="statusrow">
          <p>{account.notify ? 'Each new request is emailed to everyone on your account. Reply to the email to answer the patient.' : 'Request emails are off. New requests still show in your dashboard.'}</p>
          <form action={toggleAlerts}><input type="hidden" name="on" value={account.notify ? '0' : '1'} />
            <button className={`btn ${account.notify ? '' : 'primary'}`} type="submit">{account.notify ? 'Turn off emails' : 'Email me new requests'}</button></form>
        </div></section>
    </>
  );
}
