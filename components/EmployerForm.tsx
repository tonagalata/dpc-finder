'use client';
import { useState } from 'react';
import { COVERED, EMP_BUDGET, EMP_CURRENT, EMP_TIMING, EMPLOYEES } from '@/lib/screening';
import { Icon } from './Icon';

const Select = ({ name, label, options, req }: { name: string; label: string; options: Record<string, string>; req?: boolean }) => (
  <label className="f"><span>{label}{!req && <i> optional</i>}</span>
    <select name={name} defaultValue=""><option value="" disabled={req}>{req ? 'Choose…' : '—'}</option>{Object.entries(options).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
);

/** The employer request form on /employers. */
export default function EmployerForm() {
  const [state, setState] = useState<'form' | 'sending' | 'done'>('form');
  const [err, setErr] = useState('');

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
    if (!data.company?.trim()) return setErr('Add your company’s name.');
    if (!data.employees) return setErr('Choose how many employees you have.');
    if (!/^\d{5}$/.test(data.zip || '')) return setErr('Add the ZIP code where most of your staff work.');
    if (!data.contact_name?.trim()) return setErr('Add your name.');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email || '')) return setErr('Add your work email.');
    setState('sending'); setErr('');
    try {
      const r = await fetch('/api/employers', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || 'That didn’t go through. Try again.');
      setState('done');
    } catch (e) { setState('form'); setErr((e as Error).message); }
  }

  if (state === 'done') return (
    <div className="card done"><Icon name="check" /><h3>Thanks. We’ll be in touch.</h3>
      <p>Within two business days we’ll introduce you to direct primary care practices near your team that work with employers. There’s no cost to you for the introduction.</p></div>
  );
  return (
    <form className="card empform" onSubmit={submit} noValidate>
      <input name="company_site" tabIndex={-1} autoComplete="off" className="hp" aria-hidden="true" />
      <div className="grid2">
        <label className="f wide"><span>Company name</span><input name="company" autoComplete="organization" required /></label>
        <Select name="employees" label="Employees" options={EMPLOYEES} req />
        <label className="f"><span>ZIP where most of them work</span><input name="zip" inputMode="numeric" maxLength={5} autoComplete="postal-code" required /></label>
        <Select name="covered" label="Who would it cover?" options={COVERED} />
        <Select name="timing" label="When would you start?" options={EMP_TIMING} />
        <Select name="budget" label="Budget" options={EMP_BUDGET} />
        <Select name="current" label="What you offer today" options={EMP_CURRENT} />
        <label className="f wide"><span>Your name</span><input name="contact_name" autoComplete="name" required /></label>
        <label className="f"><span>Work email</span><input name="email" type="email" autoComplete="email" required /></label>
        <label className="f"><span>Phone <i>optional</i></span><input name="phone" type="tel" autoComplete="tel" /></label>
        <label className="f wide"><span>Anything else? <i>optional</i></span><textarea name="message" rows={3} placeholder="For example: we have two locations, and about half our staff have families." /></label>
      </div>
      <p className="fine">We share these details only with the direct primary care practices we introduce you to.</p>
      {err && <p className="err" role="alert">{err}</p>}
      <div className="mfoot"><button className="btn primary" type="submit" disabled={state === 'sending'}>{state === 'sending' ? 'Sending…' : 'Find practices for my team'}</button></div>
    </form>
  );
}
