import type { Enriched } from '@/lib/format';
import { Icon } from './Icon';

export function Tags({ p }: { p: Pick<Enriched, 'acc' | 'mode' | 'f' | 'status' | 'listing' | 'verified'> }) {
  return (
    <div className="tags">
      {p.verified && <span className="tag ver" title="The practice confirmed it runs this listing and keeps it up to date"><Icon name="check" size="sm" />Verified</span>}
      {p.status === 'unverified' && !p.verified && <span className="tag warn">{p.listing === 'basic' ? 'Details not checked yet' : 'Couldn’t confirm it’s open'}</span>}
      {p.acc === true ? <span className="tag ok"><Icon name="check" size="sm" />Taking new patients</span>
        : p.acc === false ? <span className="tag no">Full: waitlist open</span>
        : <span className="tag">Call to check openings</span>}
      {p.mode === 'virtual' && <span className="tag">Virtual</span>}
      {typeof p.f === 'number' && p.f <= 150 && <span className="tag">HSA-eligible fee</span>}
    </div>
  );
}
