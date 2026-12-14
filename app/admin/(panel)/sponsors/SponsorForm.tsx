import type { Account } from '@/lib/sponsors';

const d = (c?: number) => (c == null ? '' : (c / 100).toFixed(2));

type Prefill = { name?: string; contactName?: string; contactEmail?: string; contactPhone?: string; notes?: string };

export default function SponsorForm({ a, action, submit, prefill, hidden, children }: {
  a?: Account | null; action: (f: FormData) => Promise<void>; submit: string; prefill?: Prefill; hidden?: Record<string, string>; children?: React.ReactNode;
}) {
  return (
    <form action={action} className="grid2 card">
      {a && <input type="hidden" name="id" value={a.id} />}
      {hidden && Object.entries(hidden).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      {children}
      <label className="f wide"><span>Clinic name</span><input name="name" defaultValue={a?.name ?? prefill?.name} required /></label>
      <label className="f"><span>Contact name <i>optional</i></span><input name="contact_name" defaultValue={a?.contactName ?? prefill?.contactName ?? ''} /></label>
      <label className="f"><span>Contact email <i>optional</i></span><input name="contact_email" type="email" defaultValue={a?.contactEmail ?? prefill?.contactEmail ?? ''} /></label>
      <label className="f"><span>Contact phone <i>optional</i></span><input name="contact_phone" type="tel" defaultValue={a?.contactPhone ?? prefill?.contactPhone ?? ''} /></label>
      <label className="f"><span>Status</span><select name="status" defaultValue={a?.status ?? 'active'}>
        <option value="active">Live</option><option value="paused">Paused</option><option value="suspended">Suspended (clinic can’t restart it)</option></select></label>
      <label className="f"><span>Price per click ($)</span><input name="cpc" inputMode="decimal" defaultValue={d(a?.cpcCents ?? 300)} required /></label>
      <label className="f"><span>Monthly budget ($)</span><input name="budget" inputMode="decimal" defaultValue={d(a?.budgetCents ?? 30000)} required /><small>Sponsored placement stops for the month when it’s reached. The clinic can change this.</small></label>
      <label className="f"><span>Reach (miles)</span><input name="reach" inputMode="numeric" defaultValue={a?.reachMiles ?? 25} /><small>Shown as sponsored to searches within this distance (max 100).</small></label>
      <label className="f wide"><span>Tagline <i>optional</i></span><input name="tagline" maxLength={90} defaultValue={a?.tagline ?? ''} placeholder="Same-day visits, text your doctor, $0 copays" /><small>Up to 90 characters, shown under the name. The clinic can edit it.</small></label>
      <label className="f wide"><span>Private notes <i>optional</i></span><textarea name="notes" rows={2} defaultValue={a?.notes ?? prefill?.notes ?? ''} /></label>
      <div className="mfoot wide"><button className="btn primary" type="submit">{submit}</button></div>
    </form>
  );
}
