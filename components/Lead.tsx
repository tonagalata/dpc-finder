'use client';
import { useEffect, useRef, useState } from 'react';
import { track, type TrackType } from '@/lib/track';
import { Icon } from './Icon';

/** "Request info" dialog for sponsored practices. */
export function LeadDialog({ practice, onClose }: { practice: { id: string; name: string } | null; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [state, setState] = useState<'form' | 'sending' | 'done'>('form');
  const [err, setErr] = useState('');
  useEffect(() => {
    const d = ref.current; if (!d) return;
    if (practice && !d.open) { setState('form'); setErr(''); d.showModal(); }
    if (!practice && d.open) d.close();
  }, [practice]);
  useEffect(() => { const d = ref.current; const h = () => onClose(); d?.addEventListener('close', h); return () => d?.removeEventListener('close', h); }, [onClose]);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
    if (!data.name?.trim()) return setErr('Add your name.');
    if (!data.email?.trim() && !data.phone?.trim()) return setErr('Add an email or phone number so the practice can reach you.');
    setState('sending'); setErr('');
    try {
      const r = await fetch('/api/leads', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...data, practice_id: practice!.id }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || 'That didn’t go through. Try again.');
      setState('done');
    } catch (e) { setState('form'); setErr((e as Error).message); }
  }

  return (
    <dialog ref={ref} className="modal sub" aria-labelledby="leadH" onClick={e => { if (e.target === ref.current) onClose(); }}>
      <div className="mhead"><h2 id="leadH">Request info</h2><button className="iconbtn" type="button" onClick={onClose} aria-label="Close"><Icon name="x" /></button></div>
      <div className="mbody">
        {practice && (state === 'done' ? (
          <div className="done"><Icon name="check" /><h3>Sent to {practice.name}</h3><p>The practice will contact you directly. DPC Finder doesn’t share your details with anyone else.</p>
            <div className="mfoot"><button className="btn dark" type="button" onClick={onClose}>Done</button></div></div>
        ) : (
          <form onSubmit={submit} noValidate>
            <input name="company_site" tabIndex={-1} autoComplete="off" className="hp" aria-hidden="true" />
            <p className="lead">Ask <b>{practice.name}</b> about membership, prices or openings. Your details go only to this practice.</p>
            <div className="grid2">
              <label className="f wide"><span>Your name</span><input name="name" autoComplete="name" required /></label>
              <label className="f"><span>Email</span><input name="email" type="email" autoComplete="email" /></label>
              <label className="f"><span>Phone</span><input name="phone" type="tel" autoComplete="tel" /></label>
              <label className="f wide"><span>Message <i>optional</i></span><textarea name="message" rows={4} placeholder="For example: Is there room for a family of four? Do you see kids?" /></label>
            </div>
            {err && <p className="err" role="alert">{err}</p>}
            <div className="mfoot"><button className="btn" type="button" onClick={onClose}>Cancel</button>
              <button className="btn primary" type="submit" disabled={state === 'sending'}>{state === 'sending' ? 'Sending…' : 'Send request'}</button></div>
          </form>
        ))}
      </div>
    </dialog>
  );
}

/** A link that records a lead tap (call, website, directions) for sponsored practices. */
export function TrackedLink({ practiceId, type, sponsored, ...a }: React.AnchorHTMLAttributes<HTMLAnchorElement> & { practiceId: string; type: TrackType; sponsored: boolean }) {
  return <a {...a} onClick={e => { if (sponsored) track([{ type, practiceId }]); a.onClick?.(e); }} />;
}

/** Request-info button + dialog, for server-rendered practice pages. */
export function LeadButton({ practice }: { practice: { id: string; name: string } }) {
  const [open, setOpen] = useState(false);
  return <>
    <button className="btn primary" type="button" onClick={() => setOpen(true)}><Icon name="chat" />Request info</button>
    <LeadDialog practice={open ? practice : null} onClose={() => setOpen(false)} />
  </>;
}
