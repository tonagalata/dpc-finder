import Link from 'next/link';
import { requireAdmin } from '@/lib/auth';
import { getPractice, getSubmission } from '@/lib/db';
import { matchListings } from '@/lib/sponsors';
import { createSponsor } from '@/app/admin/(panel)/sponsors/actions';
import SponsorForm from '@/app/admin/(panel)/sponsors/SponsorForm';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'New sponsor', robots: { index: false } };

export default async function NewSponsor({ searchParams }: { searchParams: Promise<{ msg?: string; request?: string }> }) {
  await requireAdmin();
  const { msg, request } = await searchParams;
  const req = request ? await getSubmission(Number(request)) : null;
  const usable = req && req.kind === 'feature' && req.status === 'pending' ? req : null;
  const d = usable?.data ?? {};
  const own = usable?.practiceId ? await getPractice(usable.practiceId) : null;
  const matches = usable ? await matchListings(d) : [];
  const options = [...(own ? [{ id: own.id, name: own.name, addr: own.addr, status: own.status, sponsor: null }] : []), ...matches.filter(m => m.id !== own?.id)];
  const canAdd = !!(d.name && d.street && d.city && d.state && /^\d{5}/.test(d.zip || ''));
  const pick = options.find(o => !o.sponsor)?.id ?? (canAdd ? 'new' : '');

  return (
    <>
      <p className="crumb"><Link href="/admin/sponsors">Sponsors</Link></p>
      <h1>New sponsor</h1>
      {usable ? <p className="where">From request #{usable.id}, sent {usable.createdAt} UTC. Set the price and budget you’ve agreed with the clinic.</p>
        : <p className="where">Set the price and budget you’ve agreed with the clinic. You’ll link its listing and invite its staff next.</p>}
      {request && !usable && <p className="notice" role="status">Request #{request} was already handled, so nothing is pre-filled.</p>}
      {msg && <p className="err" role="alert">{msg}</p>}
      <SponsorForm action={createSponsor} submit={usable ? 'Create sponsor from request' : 'Create sponsor'}
        hidden={usable ? { request: String(usable.id) } : undefined}
        prefill={usable ? {
          name: d.name, contactName: d.doctor, contactEmail: usable.contact ?? '', contactPhone: d.phone,
          notes: [`Request #${usable.id}: ${[d.city, d.state].filter(Boolean).join(', ')}`, d.details].filter(Boolean).join('\n')
        } : undefined}>
        {usable && <fieldset className="wide pickl"><legend>Listing to sponsor</legend>
          {options.map(o => (
            <label key={o.id} className="chk"><input type="radio" name="practice_id" value={o.id} defaultChecked={o.id === pick} disabled={!!o.sponsor} />
              <span><b>{o.name}</b> <small>{o.addr}{o.status !== 'open' ? ` · ${o.status}` : ''}{o.sponsor ? ` · already sponsored by ${o.sponsor}` : ''}</small></span></label>))}
          {canAdd && <label className="chk"><input type="radio" name="practice_id" value="new" defaultChecked={pick === 'new'} />
            <span><b>Add it as a new listing</b> <small>{d.street}, {d.city}, {d.state} {d.zip}{d.phone ? ` · ${d.phone}` : ''}</small></span></label>}
          <label className="chk"><input type="radio" name="practice_id" value="" defaultChecked={!pick} />
            <span>{options.length ? 'None of these. I’ll link it after.' : 'No matching listing found. I’ll link it after.'}</span></label>
          {!options.length && !canAdd && <small>The request has no street address, so it can’t be put on the map yet. Ask the clinic for it, or add the practice from the site’s “Add your practice” form, then link it from the sponsor page.</small>}
        </fieldset>}
      </SponsorForm>
    </>
  );
}
