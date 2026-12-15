'use client';
import { useEffect, useRef, useState } from 'react';
import { money, telHref, type Enriched } from '@/lib/format';
import type { Practice } from '@/lib/types';
import { Icon } from './Icon';

function useModal(open: boolean, onClose: () => void) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current; if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  useEffect(() => {
    const d = ref.current; if (!d) return;
    const h = () => onClose();
    d.addEventListener('close', h);
    return () => d.removeEventListener('close', h);
  }, [onClose]);
  const backdrop = (e: React.MouseEvent) => { if (e.target === ref.current) onClose(); };
  return { ref, backdrop };
}

/* ---------- compare ---------- */
export function CompareDialog({ open, items, age, onClose }: { open: boolean; items: Enriched[]; age: number; onClose: () => void }) {
  const { ref, backdrop } = useModal(open, onClose);
  const lo = (f: (p: Enriched) => number | null | 'na') => { const v = items.map(f).filter((x): x is number => typeof x === 'number'); return v.length > 1 ? Math.min(...v) : null; };
  const mF = lo(p => p.f), mY = lo(p => p.start == null ? null : p.yr), mS = lo(p => p.start), mD = lo(p => p.d);
  const rows: [string, (p: Enriched) => [React.ReactNode, boolean?, boolean?]][] = [
    [`Monthly at ${age}`, p => [typeof p.f === 'number' ? `$${p.f}` : p.f === 'na' ? 'Doesn’t see your age' : 'Call', p.f === mF, true]],
    ['First year', p => [p.yr == null ? '—' : <>{money(p.yr)}{p.start == null && <small style={{ fontSize: 13, fontWeight: 500 }}> + joining fee</small>}</>, p.start != null && p.yr === mY, true]],
    ['Joining fee', p => [p.start == null ? 'Not posted' : p.start ? money(p.start) : '$0', p.start === mS]],
    ['Distance', p => [p.d == null ? 'Virtual' : `${p.d.toFixed(1)} mi`, p.d === mD]],
    ['New patients', p => [p.acc === true ? 'Taking new patients' : p.acc === false ? 'Not taking' : 'Call to check']],
    ['Hours', p => [p.hours]], ['Reach your doctor', p => [p.talk]], ['Discounted', p => [p.disc]], ['Family pricing', p => [p.family]],
    ['Phone', p => [p.phone ? <a href={telHref(p.phone)}>{p.phone}</a> : 'Not listed']]
  ];
  return (
    <dialog ref={ref} className="modal" aria-labelledby="cmpH" onClick={backdrop}>
      <div className="mhead"><h2 id="cmpH">Compare practices</h2><button className="iconbtn" type="button" onClick={onClose} aria-label="Close"><Icon name="x" /></button></div>
      <div className="mbody">
        {open && <table className="ctab cmp" style={{ '--n': items.length } as React.CSSProperties}>
          <thead><tr><th />{items.map(p => <th key={p.id}>{p.name}<small>{p.city}</small></th>)}</tr></thead>
          <tbody>{rows.map(([label, f]) => <tr key={label}><th scope="row">{label}</th>{items.map(p => { const [v, best, big] = f(p); return <td key={p.id} className={`${big ? 'big' : ''}${best ? ' best' : ''}`}>{v}</td>; })}</tr>)}</tbody>
        </table>}
      </div>
    </dialog>
  );
}

/* ---------- add / update / report ---------- */
type Kind = 'add' | 'update' | 'report' | 'feature';
const ACC: Record<string, string> = { true: 'Yes', false: 'No', null: 'Not sure' };

function F({ id, label, value, req, wide, area, rows, ph, hint, options, type, im, ac }: {
  id: string; label: string; value?: string; req?: boolean; wide?: boolean; area?: boolean; rows?: number; ph?: string; hint?: string;
  options?: string[]; type?: string; im?: 'numeric' | 'tel' | 'email' | 'url'; ac?: string;
}) {
  if (options) return <label className={`f${wide ? ' wide' : ''}`}><span>{label}</span><select name={id} defaultValue={value}>{options.map(o => <option key={o}>{o}</option>)}</select></label>;
  if (area) return <label className="f wide"><span>{label}</span><textarea name={id} rows={rows || 3} placeholder={ph} defaultValue={value} />{hint && <small>{hint}</small>}</label>;
  return <label className={`f${wide ? ' wide' : ''}`}><span>{label}{!req && <i> optional</i>}</span><input name={id} defaultValue={value} type={type} inputMode={im} placeholder={ph} autoComplete={ac || 'off'} /></label>;
}

export function SubmitDialog({ kind, practice, onClose }: { kind: Kind | null; practice: Practice | null; onClose: () => void }) {
  const open = !!kind;
  const { ref, backdrop } = useModal(open, onClose);
  const [err, setErr] = useState('');
  const [state, setState] = useState<'form' | 'sending' | 'done'>('form');
  useEffect(() => { if (open) { setErr(''); setState('form'); } }, [open, kind, practice?.id]);

  const p = kind !== 'add' ? practice : null;
  const street = p && p.lat != null ? p.addr.split(',').slice(0, -2).join(',').trim() : '';
  const city = p && p.lat != null ? (p.addr.split(',').slice(-2, -1)[0] || '').trim() : '';
  const fees = p?.tiers ? p.tiers.map(t => (t[0] === 0 && t[1] >= 99) ? `Any age: ${t[2]}` : t[1] >= 99 ? `${t[0]}+: ${t[2]}` : `${t[0]}-${t[1]}: ${t[2]}`).join('\n') : '';
  const np = (v?: string | null) => (v && v !== 'Not posted' ? v : '');

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
    if (kind !== 'report' && !data.name) return setErr('Add the practice name.');
    if (kind === 'feature' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.contact || '')) return setErr('Add your email so we can reach you.');
    if (kind === 'feature' && (!data.street || !data.city || !data.state || !/^\d{5}/.test(data.zip || ''))) return setErr('Add the practice’s street address, city, state and ZIP so patients nearby see it.');
    if ((kind === 'add' || kind === 'update') && data.care_type === 'In person' && (!data.street || !data.city || !data.state || !/^\d{5}/.test(data.zip || ''))) {
      return setErr('Add the full street address, city, state and ZIP so we can put the practice on the map.');
    }
    setState('sending'); setErr('');
    try {
      const r = await fetch('/api/submissions', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...data, kind, practice_id: p?.id || practice?.id || '' }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || 'That didn’t go through. Try again.');
      setState('done');
    } catch (e) { setState('form'); setErr((e as Error).message); }
  }

  const title = kind === 'add' ? 'Add your practice' : kind === 'update' ? 'Update this listing' : kind === 'feature' ? 'Become a partner' : 'Report outdated info';
  return (
    <dialog ref={ref} className="modal sub" aria-labelledby="subH" onClick={backdrop}>
      <div className="mhead"><h2 id="subH">{title}</h2><button className="iconbtn" type="button" onClick={onClose} aria-label="Close"><Icon name="x" /></button></div>
      <div className="mbody">
        {open && state === 'done' ? (
          <div className="done"><Icon name="check" /><h3>{kind === 'report' ? 'Report sent. Thank you.' : kind === 'feature' ? 'Thanks. We’ll be in touch.' : 'Submitted for review'}</h3>
            <p>{kind === 'feature' ? 'We’ll email you within two business days to verify your listing and set up your dashboard.' : 'A person reviews every submission, usually within a few days.'}</p>
            <div className="mfoot"><button className="btn dark" type="button" onClick={onClose}>Done</button></div></div>
        ) : open && (
          <form onSubmit={submit} noValidate key={`${kind}-${practice?.id}`}>
            <input name="company_site" tabIndex={-1} autoComplete="off" className="hp" aria-hidden="true" />
            {kind === 'report' && practice ? <>
              <p className="lead">Tell us what’s out of date for <b>{practice.name}</b>. We check every report before changing a listing.</p>
              <div className="grid2">
                <F id="reason" label="What’s wrong?" wide options={['The price changed', 'They’re not taking new patients', 'They moved', 'They closed', 'The phone or website is wrong', 'It isn’t a DPC practice', 'Something else']} />
                <F id="details" label="Details" area ph="For example: the adult fee is now $79 a month." />
                <F id="contact" label="Your email (not published)" type="email" ac="email" wide />
              </div>
            </> : kind === 'feature' ? <>
              <p className="lead">Partners get screened patient requests sent straight to them, a Verified badge, a richer listing and a monthly report. Tell us where to reach you and we’ll call to talk through a plan that fits your practice.</p>
              <div className="grid2">
                <F id="name" label="Practice name" value={practice?.name} req wide ac="organization" />
                <F id="street" label="Street address and suite" req wide ac="address-line1" />
                <F id="city" label="City" req ac="address-level2" />
                <div className="pair"><F id="state" label="State" req ph="NC" ac="address-level1" /><F id="zip" label="ZIP" req im="numeric" ac="postal-code" /></div>
                <F id="website" label="Website" type="url" ph="https://" ac="url" wide />
                <F id="doctor" label="Your name" wide ac="name" />
                <F id="contact" label="Email" req type="email" ac="email" />
                <F id="phone" label="Phone" type="tel" ac="tel" />
                <F id="details" label="Anything we should know?" area ph="For example: we just opened and have 200 open spots, and we’d like employer clients too." />
              </div>
            </> : <>
              <p className="lead">{kind === 'add' ? 'Listing is free. Add as much as you can; prices and new-patient status help patients most.' : <>Update the details for <b>{p?.name}</b>. Change anything that’s wrong or missing.</>} A person reviews every submission before it goes live.</p>
              <div className="grid2">
                <F id="name" label="Practice name" value={p?.name} req wide ac="organization" />
                <F id="care_type" label="Care type" value={p?.mode === 'virtual' ? 'Virtual only' : 'In person'} options={['In person', 'Virtual only']} />
                <F id="accepting" label="Taking new patients?" value={p ? ACC[String(p.acc)] : 'Yes'} options={['Yes', 'No', 'Waitlist', 'Not sure']} />
                <F id="street" label="Street address and suite" value={street} req wide ac="address-line1" />
                <F id="city" label="City" value={city} req ac="address-level2" />
                <div className="pair"><F id="state" label="State" value={p?.state || ''} req ph="NC" ac="address-level1" /><F id="zip" label="ZIP" value={p?.zip || ''} req im="numeric" ac="postal-code" /></div>
                <F id="phone" label="Phone" value={p?.phone || ''} type="tel" ac="tel" />
                <F id="website" label="Website" value={p?.web || ''} type="url" ph="https://" ac="url" />
                <F id="fees" label="Monthly fee by age" value={fees} area rows={3} ph={'0-17: 30\n18-49: 59\n50+: 99'} hint="One line per age band. Use “Any age: 75” if it’s one price." />
                <F id="joining_fee" label="Joining fee ($)" value={p?.start != null ? String(p.start) : ''} im="numeric" ph="0" />
                <F id="hours" label="Hours" value={np(p?.hours)} ph="Mon–Fri 8am–5pm" />
                <F id="family" label="Family pricing" value={np(p?.family)} wide />
                <F id="doctor" label="Doctor or clinician" value={np(p?.doc)} wide />
                <F id="details" label="Anything else" area ph="What’s included, discounts on labs and medicine, how patients reach you…" />
                <F id="role" label="You are" wide options={['The practice owner or staff', 'A patient', 'Someone else']} />
                <F id="contact" label="Your email (not published)" type="email" ac="email" wide />
              </div>
            </>}
            {err && <p className="err" role="alert">{err}</p>}
            <div className="mfoot">
              <button className="btn" type="button" onClick={onClose}>Cancel</button>
              <button className="btn primary" type="submit" disabled={state === 'sending'}>{state === 'sending' ? 'Sending…' : kind === 'report' ? 'Send report' : kind === 'feature' ? 'Request a call back' : 'Submit for review'}</button>
            </div>
          </form>
        )}
      </div>
    </dialog>
  );
}

/* ---------- pitch to practices ---------- */
export function PracticeDialog({ open, onClose, onPick }: { open: boolean; onClose: () => void; onPick: (kind: 'add' | 'feature') => void }) {
  const { ref, backdrop } = useModal(open, onClose);
  return (
    <dialog ref={ref} className="modal pitch" aria-labelledby="pitchH" onClick={backdrop}>
      <div className="mhead"><h2 id="pitchH">Get new patients from DPC Finder</h2><button className="iconbtn" type="button" onClick={onClose} aria-label="Close"><Icon name="x" /></button></div>
      <div className="mbody">
        <p className="lead">People come here ready to join a direct primary care practice. They compare prices at their age, then ask for an intro call. Every listing is ranked the same way: nobody can pay to be shown first.</p>
        <div className="plans">
          <section className="plan">
            <h3>Free listing</h3>
            <p className="cost">$0</p>
            <ul>
              <li><Icon name="check" size="sm" />Show up on the map and in local searches</li>
              <li><Icon name="check" size="sm" />Post your prices so patients can compare</li>
              <li><Icon name="check" size="sm" />Tell patients you’re taking new members</li>
            </ul>
            <button className="btn" type="button" onClick={() => onPick('add')}>Add or claim your listing</button>
          </section>
          <section className="plan hot">
            <h3>Partner</h3>
            <p className="cost">Let’s talk</p>
            <ul>
              <li><Icon name="check" size="sm" />Screened requests the moment they’re sent: family size, distance, budget, HSA, start date</li>
              <li><Icon name="check" size="sm" />Intro-call booking, and a waitlist when you’re full</li>
              <li><Icon name="check" size="sm" />Monthly report: views, requests, booked calls, new members</li>
              <li><Icon name="check" size="sm" />Verified badge, photos, video, services and your full price list</li>
              <li><Icon name="check" size="sm" />Requests from local employers looking for a DPC benefit</li>
            </ul>
            <p className="fine">Plans are set up with each practice. Tell us about yours and we’ll get in touch.</p>
            <button className="btn primary" type="button" onClick={() => onPick('feature')}>Become a partner</button>
          </section>
        </div>
        <p className="fine">Already a partner? <a href="/clinic/login">Sign in to your dashboard</a>.</p>
      </div>
    </dialog>
  );
}
