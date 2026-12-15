import type { Account } from '@/lib/partners';

const d = (c?: number) => (c == null ? '' : (c / 100).toFixed(2));

type Prefill = { name?: string; contactName?: string; contactEmail?: string; contactPhone?: string; notes?: string };

/** Starting values for a new partner's agreement. Change them to whatever you agree with the practice. */
export const DEFAULT_PRICES = { planCents: 0, leadCents: 2500, employerLeadCents: 20000 };


export default function PartnerForm({ a, action, submit, prefill, hidden, children }: {
  a?: Account | null; action: (f: FormData) => Promise<void>; submit: string; prefill?: Prefill; hidden?: Record<string, string>; children?: React.ReactNode;
}) {
  return (
    <form action={action} className="grid2 card">
      {a && <input type="hidden" name="id" value={a.id} />}
      {hidden && Object.entries(hidden).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      {children}
      <label className="f wide"><span>Practice business name</span><input name="name" defaultValue={a?.name ?? prefill?.name} required /></label>
      <label className="f"><span>Contact name <i>optional</i></span><input name="contact_name" defaultValue={a?.contactName ?? prefill?.contactName ?? ''} /></label>
      <label className="f"><span>Contact email <i>optional</i></span><input name="contact_email" type="email" defaultValue={a?.contactEmail ?? prefill?.contactEmail ?? ''} /><small>Gets invoices, request emails and monthly reports.</small></label>
      <label className="f"><span>Contact phone <i>optional</i></span><input name="contact_phone" type="tel" defaultValue={a?.contactPhone ?? prefill?.contactPhone ?? ''} /></label>
      <label className="f"><span>Status</span><select name="status" defaultValue={a?.status ?? 'active'}>
        <option value="active">Active</option><option value="suspended">On hold (requests come to you instead, nothing billed)</option></select></label>
      <fieldset className="wide agree"><legend>Agreement</legend>
        <p className="where">Agree prices with the practice directly. They’re never shown on the site or in the practice’s dashboard, and each month’s invoice shows one total.</p>
        <label className="f"><span>How they pay</span><select name="billing" defaultValue={a?.billing ?? 'flat'}>
          <option value="flat">Flat monthly fee</option><option value="request">Per request</option></select></label>
        <label className="f"><span>Monthly fee ($)</span><input name="plan" inputMode="decimal" defaultValue={d(a?.planCents ?? DEFAULT_PRICES.planCents)} /><small>Flat: the whole bill. Per request: an optional base fee on top. 0 for none.</small></label>
        <label className="f"><span>Per patient request ($)</span><input name="lead" inputMode="decimal" defaultValue={d(a?.leadCents ?? DEFAULT_PRICES.leadCents)} /><small>Per request only. Intro calls and questions; waitlist sign-ups are always free.</small></label>
        <label className="f"><span>Per employer request ($)</span><input name="employer_lead" inputMode="decimal" defaultValue={d(a?.employerLeadCents ?? DEFAULT_PRICES.employerLeadCents)} /><small>Per request only.</small></label>
      </fieldset>
      <label className="f chk"><input type="checkbox" name="notify" value="1" defaultChecked={a?.notify ?? true} /> Email them each new request</label>
      <label className="f wide"><span>Private notes <i>optional</i></span><textarea name="notes" rows={2} defaultValue={a?.notes ?? prefill?.notes ?? ''} /></label>
      <div className="mfoot wide"><button className="btn primary" type="submit">{submit}</button></div>
    </form>
  );
}
