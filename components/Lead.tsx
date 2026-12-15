'use client';
import { useEffect, useRef, useState } from 'react';
import { track, type TrackType } from '@/lib/track';
import { BUDGET, COVERAGE, HOUSEHOLD, TIMES, TIMING } from '@/lib/screening';
import { Icon } from './Icon';

export type LeadPractice = { id: string; name: string; acc: boolean | null; booking?: string | null };
export type LeadKindChoice = 'call' | 'info' | 'waitlist';
type Answers = { household: string; people: string; age: string; zip: string; coverage: string; budget: string; timing: string };
const SAVED = 'dpc-request-v1';
const blank: Answers = { household: '', people: '', age: '', zip: '', coverage: '', budget: '', timing: '' };

/** One question as a row of tappable choices. */
function Choices<T extends Record<string, string>>({ name, legend, options, value, onChange }: { name: string; legend: string; options: T; value: string; onChange: (v: string) => void }) {
  return (
    <fieldset className="q">
      <legend>{legend}</legend>
      <div className="qopts">{Object.entries(options).map(([k, v]) => (
        <label key={k} className="qopt"><input type="radio" name={name} value={k} checked={value === k} onChange={() => onChange(k)} /><span>{v}</span></label>
      ))}</div>
    </fieldset>
  );
}

/**
 * The request form on every listing: a few screening questions, then contact details. Goes only to this practice.
 * Answers are remembered on this device, so asking a second practice takes seconds.
 */
export function LeadDialog({ practice, kind: startKind = 'call', prefill, onClose }: {
  practice: LeadPractice | null; kind?: LeadKindChoice; prefill?: { zip?: string; age?: number }; onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [step, setStep] = useState<'about' | 'contact' | 'sending' | 'done'>('about');
  const [kind, setKind] = useState<LeadKindChoice>(startKind);
  const [a, setA] = useState<Answers>(blank);
  const [times, setTimes] = useState<string[]>([]);
  const [booking, setBooking] = useState<string | null>(null);
  const [err, setErr] = useState('');

  useEffect(() => {
    const d = ref.current; if (!d) return;
    if (practice && !d.open) {
      let saved: Partial<Answers> = {};
      try { saved = JSON.parse(localStorage.getItem(SAVED) || '{}'); } catch { /* private mode */ }
      setA({ ...blank, ...saved, ...(prefill?.zip ? { zip: prefill.zip } : {}), ...(prefill?.age != null ? { age: String(prefill.age) } : {}) });
      setKind(practice.acc === false ? 'waitlist' : startKind === 'waitlist' ? 'call' : startKind);
      setStep('about'); setErr(''); setTimes([]); setBooking(null);
      d.showModal();
    }
    if (!practice && d.open) d.close();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [practice]);
  useEffect(() => { const d = ref.current; const h = () => onClose(); d?.addEventListener('close', h); return () => d?.removeEventListener('close', h); }, [onClose]);
  useEffect(() => { ref.current?.querySelector('.mbody')?.scrollTo(0, 0); }, [step]);

  const set = (k: keyof Answers) => (v: string) => setA(x => ({ ...x, [k]: v }));
  const full = practice?.acc === false;

  function next(e: React.FormEvent) {
    e.preventDefault();
    if (!a.household) return setErr('Choose who would be joining.');
    if (!a.timing) return setErr('Choose when you’d like to start.');
    if (a.zip && !/^\d{5}$/.test(a.zip)) return setErr('Check your ZIP code.');
    try { localStorage.setItem(SAVED, JSON.stringify(a)); } catch { /* ignore */ }
    setErr(''); setStep('contact');
  }

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
    if (!data.name?.trim()) return setErr('Add your name.');
    if (!data.email?.trim() && !data.phone?.trim()) return setErr('Add an email or phone number so the practice can reach you.');
    setStep('sending'); setErr('');
    try {
      const r = await fetch('/api/leads', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...a, ...data, kind, times, practice_id: practice!.id }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || 'That didn’t go through. Try again.');
      setBooking(j.booking || null); setStep('done');
    } catch (e) { setStep('contact'); setErr((e as Error).message); }
  }

  const title = kind === 'waitlist' ? 'Join the waitlist' : kind === 'call' ? 'Book a free intro call' : 'Ask a question';
  return (
    <dialog ref={ref} className="modal sub" aria-labelledby="leadH" onClick={e => { if (e.target === ref.current) onClose(); }}>
      <div className="mhead"><h2 id="leadH">{title}</h2><button className="iconbtn" type="button" onClick={onClose} aria-label="Close"><Icon name="x" /></button></div>
      <div className="mbody">
        {practice && (step === 'done' ? (
          <div className="done"><Icon name="check" />
            <h3>{kind === 'waitlist' ? `You’re on ${practice.name}’s waitlist` : `Sent to ${practice.name}`}</h3>
            <p>{kind === 'waitlist' ? 'The practice will contact you when a spot opens.' : booking ? 'You can pick a time for your intro call on their calendar now, or wait for them to contact you.' : 'The practice will contact you directly, usually within a business day or two.'} DPC Finder doesn’t share your details with anyone else.</p>
            <div className="mfoot">
              {booking && <a className="btn primary" href={booking} target="_blank" rel="noopener" onClick={() => track([{ type: 'booking', practiceId: practice.id }])}><Icon name="clock" />Pick a time</a>}
              <button className={`btn ${booking ? '' : 'dark'}`} type="button" onClick={onClose}>Done</button>
            </div></div>
        ) : step === 'about' ? (
          <form onSubmit={next} noValidate>
            <ol className="formsteps" aria-label="Steps"><li aria-current="step">About you</li><li>How to reach you</li></ol>
            {full ? <p className="lead"><b>{practice.name}</b> isn’t taking new patients right now. Join the waitlist and they’ll contact you when a spot opens.</p>
              : <div className="seg kindseg" role="radiogroup" aria-label="What would you like?">
                {(['call', 'info'] as const).map(k => <button key={k} type="button" role="radio" aria-checked={kind === k} onClick={() => setKind(k)}>{k === 'call' ? 'Free intro call' : 'Ask a question'}</button>)}
              </div>}
            {!full && <p className="lead">{kind === 'call' ? <>Most DPC doctors offer a short, free call or visit to meet you before you join. </> : null}A few quick questions help <b>{practice.name}</b> answer you properly.</p>}
            <Choices name="household" legend="Who would be joining?" options={HOUSEHOLD} value={a.household} onChange={set('household')} />
            {a.household === 'family' && <label className="f nar"><span>How many people?</span><input inputMode="numeric" value={a.people} onChange={e => set('people')(e.target.value.replace(/\D/g, '').slice(0, 2))} placeholder="4" /></label>}
            <div className="grid2 q">
              <label className="f"><span>Your age <i>optional</i></span><input inputMode="numeric" value={a.age} onChange={e => set('age')(e.target.value.replace(/\D/g, '').slice(0, 3))} /></label>
              <label className="f"><span>Your ZIP code <i>optional</i></span><input inputMode="numeric" autoComplete="postal-code" value={a.zip} onChange={e => set('zip')(e.target.value.replace(/\D/g, '').slice(0, 5))} /></label>
            </div>
            <Choices name="timing" legend="When would you like to start?" options={TIMING} value={a.timing} onChange={set('timing')} />
            <Choices name="coverage" legend="Health coverage today (optional)" options={COVERAGE} value={a.coverage} onChange={set('coverage')} />
            <Choices name="budget" legend="Monthly budget for the membership (optional)" options={BUDGET} value={a.budget} onChange={set('budget')} />
            {err && <p className="err" role="alert">{err}</p>}
            <div className="mfoot"><button className="btn" type="button" onClick={onClose}>Cancel</button><button className="btn primary" type="submit">Next</button></div>
          </form>
        ) : (
          <form onSubmit={submit} noValidate>
            <input name="company_site" tabIndex={-1} autoComplete="off" className="hp" aria-hidden="true" />
            <ol className="formsteps" aria-label="Steps"><li>About you</li><li aria-current="step">How to reach you</li></ol>
            <div className="grid2">
              <label className="f wide"><span>Your name</span><input name="name" autoComplete="name" required autoFocus /></label>
              <label className="f"><span>Email</span><input name="email" type="email" autoComplete="email" /></label>
              <label className="f"><span>Phone</span><input name="phone" type="tel" autoComplete="tel" /></label>
            </div>
            {kind === 'call' && <fieldset className="q"><legend>Best times to call you (optional)</legend>
              <div className="qopts">{TIMES.map(t => <label key={t} className="qopt"><input type="checkbox" checked={times.includes(t)} onChange={e => setTimes(l => e.target.checked ? [...l, t] : l.filter(x => x !== t))} /><span>{t}</span></label>)}</div></fieldset>}
            <label className="f q"><span>{kind === 'info' ? 'Your question' : 'Anything they should know?'} <i>optional</i></span><textarea name="message" rows={3} placeholder={kind === 'info' ? 'For example: Do you see kids? Which labs are included?' : 'For example: I have type 2 diabetes and want a doctor I can text.'} /></label>
            <p className="fine">Your answers and contact details go only to {practice.name}, so they can reply. DPC Finder never sells them. Don’t include anything you wouldn’t want in an email.</p>
            {err && <p className="err" role="alert">{err}</p>}
            <div className="mfoot"><button className="btn" type="button" onClick={() => { setErr(''); setStep('about'); }}>Back</button>
              <button className="btn primary" type="submit" disabled={step === 'sending'}>{step === 'sending' ? 'Sending…' : kind === 'waitlist' ? 'Join the waitlist' : kind === 'call' ? 'Request an intro call' : 'Send question'}</button></div>
          </form>
        ))}
      </div>
    </dialog>
  );
}

/** A link that counts toward the practice's report (calls, website visits, directions). */
export function TrackedLink({ practiceId, type, ...a }: React.AnchorHTMLAttributes<HTMLAnchorElement> & { practiceId: string; type: TrackType }) {
  return <a {...a} onClick={e => { track([{ type, practiceId }]); a.onClick?.(e); }} />;
}

/** Request buttons + dialog for server-rendered practice pages. */
export function LeadButtons({ practice }: { practice: LeadPractice }) {
  const [open, setOpen] = useState<LeadKindChoice | null>(null);
  return <>
    {practice.acc === false
      ? <button className="btn primary" type="button" onClick={() => setOpen('waitlist')}><Icon name="clock" />Join the waitlist</button>
      : <>
        <button className="btn primary" type="button" onClick={() => setOpen('call')}><Icon name="phone" />Book a free intro call</button>
        <button className="btn dark" type="button" onClick={() => setOpen('info')}><Icon name="chat" />Ask a question</button>
      </>}
    <LeadDialog practice={open ? practice : null} kind={open ?? 'call'} onClose={() => setOpen(null)} />
  </>;
}

/** Counts one view of a server-rendered practice page (a client beacon, because the page itself is cached). */
export function ViewBeacon({ practiceId }: { practiceId: string }) {
  useEffect(() => { track([{ type: 'view', practiceId }]); }, [practiceId]);
  return null;
}
