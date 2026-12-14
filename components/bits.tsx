import type { Enriched } from '@/lib/format';
import { Icon } from './Icon';

export function Tags({ p }: { p: Pick<Enriched, 'acc' | 'mode' | 'f' | 'status' | 'listing'> }) {
  return (
    <div className="tags">
      {p.status === 'unverified' && <span className="tag warn">{p.listing === 'basic' ? 'Details not checked yet' : 'Couldn’t confirm it’s open'}</span>}
      {p.acc === true ? <span className="tag ok"><Icon name="check" size="sm" />Taking new patients</span>
        : p.acc === false ? <span className="tag no">Not taking new patients</span>
        : <span className="tag">Call to check openings</span>}
      {p.mode === 'virtual' && <span className="tag">Virtual</span>}
      {typeof p.f === 'number' && p.f <= 150 && <span className="tag">HSA-eligible fee</span>}
    </div>
  );
}
