'use client';
import { useEffect, useState } from 'react';

/**
 * Select-all, quick selections and the bulk buttons for the review table. The checkboxes live in the table rows
 * (name="ids", form="bulk"); this keeps the count in step with them.
 */
export default function BulkBar({ researched }: { researched: number }) {
  const [n, setN] = useState(0);
  const [total, setTotal] = useState(0);
  const boxes = () => [...document.querySelectorAll<HTMLInputElement>('input[name=ids][form=bulk]')];
  useEffect(() => {
    const sync = () => { const b = boxes(); setN(b.filter(x => x.checked).length); setTotal(b.length); };
    sync();
    document.addEventListener('change', sync);
    return () => document.removeEventListener('change', sync);
  }, []);
  const pick = (f: (b: HTMLInputElement) => boolean) => { for (const b of boxes()) b.checked = f(b); document.dispatchEvent(new Event('change')); };

  return (
    <div className={`bulkbar${n ? ' on' : ''}`} role="region" aria-label="Bulk actions">
      <label className="chk"><input type="checkbox" checked={total > 0 && n === total} ref={el => { if (el) el.indeterminate = n > 0 && n < total; }}
        onChange={e => pick(() => e.target.checked)} aria-label="Select all" /><span>{n ? `${n} selected` : 'Select'}</span></label>
      {!n && researched > 0 && <button type="button" className="linkbtn" onClick={() => pick(b => b.dataset.src === 'research' && b.dataset.kind === 'update')}>Select the {researched} researched updates</button>}
      {n > 0 && <>
        <button className="btn primary sm" type="submit" form="bulk" name="op" value="approve">Publish {n}</button>
        <span className="rejgrp"><input form="bulk" name="why" placeholder="Reason (optional)" aria-label="Reason for rejecting" />
          <button className="btn sm" type="submit" form="bulk" name="op" value="reject">Reject {n}</button></span>
        <button type="button" className="linkbtn" onClick={() => pick(() => false)}>Clear</button>
      </>}
    </div>
  );
}
