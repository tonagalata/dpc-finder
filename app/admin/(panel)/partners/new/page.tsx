import Link from 'next/link';
import { requireAdmin } from '@/lib/auth';
import { getPractice, getSubmission } from '@/lib/db';
import { matchListings } from '@/lib/partners';
import { createPartner } from '@/app/admin/(panel)/partners/actions';
import PartnerForm from '@/app/admin/(panel)/partners/PartnerForm';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'New partner', robots: { index: false } };

export default async function NewPartner({ searchParams }: { searchParams: Promise<{ msg?: string; request?: string }> }) {
  await requireAdmin();
  const { msg, request } = await searchParams;
  const req = request ? await getSubmission(Number(request)) : null;
  const usable = req && req.kind === 'feature' && req.status === 'pending' ? req : null;
  const d = usable?.data ?? {};
  const own = usable?.practiceId ? await getPractice(usable.practiceId) : null;
  const matches = usable ? await matchListings(d) : [];
  const options = [...(own ? [{ id: own.id, name: own.name, addr: own.addr, status: own.status, partner: null }] : []), ...matches.filter(m => m.id !== own?.id)];
  const canAdd = !!(d.name && d.street && d.city && d.state && /^\d{5}/.test(d.zip || ''));
  const pick = options.find(o => !o.partner)?.id ?? (canAdd ? 'new' : '');

  return (
    <>
      <p className="crumb"><Link href="/admin/partners">Partners</Link></p>
      <h1>New partner</h1>
      {usable ? <p className="where">From request #{usable.id}, sent {usable.createdAt} UTC. Set the prices you’ve agreed with the practice.</p>
        : <p className="where">Set the prices you’ve agreed with the practice. You’ll link its listing and invite its staff next.</p>}
      {request && !usable && <p className="notice" role="status">Request #{request} was already handled, so nothing is pre-filled.</p>}
      {msg && <p className="err" role="alert">{msg}</p>}
      <PartnerForm action={createPartner} submit={usable ? 'Create partner from request' : 'Create partner'}
        hidden={usable ? { request: String(usable.id) } : undefined}
        prefill={usable ? {
          name: d.name, contactName: d.doctor, contactEmail: usable.contact ?? '', contactPhone: d.phone,
          notes: [`Request #${usable.id}: ${[d.city, d.state].filter(Boolean).join(', ')}`, d.details].filter(Boolean).join('\n')
        } : undefined}>
        {usable && <fieldset className="wide pickl"><legend>Their listing</legend>
          {options.map(o => (
            <label key={o.id} className="chk"><input type="radio" name="practice_id" value={o.id} defaultChecked={o.id === pick} disabled={!!o.partner} />
              <span><b>{o.name}</b> <small>{o.addr}{o.status !== 'open' ? ` · ${o.status}` : ''}{o.partner ? ` · already run by ${o.partner}` : ''}</small></span></label>))}
          {canAdd && <label className="chk"><input type="radio" name="practice_id" value="new" defaultChecked={pick === 'new'} />
            <span><b>Add it as a new listing</b> <small>{d.street}, {d.city}, {d.state} {d.zip}{d.phone ? ` · ${d.phone}` : ''}</small></span></label>}
          <label className="chk"><input type="radio" name="practice_id" value="" defaultChecked={!pick} />
            <span>{options.length ? 'None of these. I’ll link it after.' : 'No matching listing found. I’ll link it after.'}</span></label>
          {!options.length && !canAdd && <small>The request has no street address, so it can’t be put on the map yet. Ask the clinic for it, or add the practice from the site’s “Add your practice” form, then link it from the partner page.</small>}
        </fieldset>}
      </PartnerForm>
    </>
  );
}
