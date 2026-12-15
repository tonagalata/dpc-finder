'use client';
import { useActionState, useMemo, useState } from 'react';
import Link from 'next/link';
import { saveInvoice } from '@/app/admin/(panel)/invoices/actions';

type Item = { key: number; description: string; qty: string; unit: string };
type Partner = { id: number; name: string; email: string | null; contact: string | null; leadCents: number };
export type EditorInvoice = {
  id?: number; number?: string; accountId: number | null; billName: string; billEmail: string; billAddress: string;
  issuedOn: string; dueOn: string; notes: string; payNote: string; items: { description: string; qty: number; unitCents: number }[]; sent?: boolean;
};

const money = (c: number) => (c < 0 ? '−' : '') + '$' + Math.abs(c / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const cents = (qty: string, unit: string) => {
  const q = parseFloat(qty), u = parseFloat(unit.replace(/[^\d.-]/g, ''));
  return Number.isFinite(q) && Number.isFinite(u) ? Math.round(q * Math.round(u * 100)) : 0;
};
const addDays = (d: string, n: number) => (/^\d{4}-\d{2}-\d{2}$/.test(d) ? new Date(Date.parse(d + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10) : d);
let seq = 1;

export default function InvoiceEditor({ inv, partners, cancel }: { inv: EditorInvoice; partners: Partner[]; cancel: string }) {
  const [err, action, pending] = useActionState(saveInvoice, null);
  const [items, setItems] = useState<Item[]>(() => (inv.items.length ? inv.items : [{ description: '', qty: 1, unitCents: 0 }])
    .map(i => ({ key: seq++, description: i.description, qty: String(i.qty), unit: i.unitCents ? (i.unitCents / 100).toFixed(2) : '' })));
  const [acct, setAcct] = useState(inv.accountId ? String(inv.accountId) : '');
  const [bill, setBill] = useState({ name: inv.billName, email: inv.billEmail, address: inv.billAddress });
  const [dates, setDates] = useState({ issued: inv.issuedOn, due: inv.dueOn });
  const total = useMemo(() => items.reduce((t, i) => t + cents(i.qty, i.unit), 0), [items]);

  const set = (key: number, patch: Partial<Item>) => setItems(list => list.map(i => (i.key === key ? { ...i, ...patch } : i)));
  const move = (key: number, by: number) => setItems(list => {
    const i = list.findIndex(x => x.key === key), j = i + by;
    if (j < 0 || j >= list.length) return list;
    const out = [...list]; [out[i], out[j]] = [out[j], out[i]]; return out;
  });
  function pickPartner(v: string) {
    setAcct(v);
    const s = partners.find(x => String(x.id) === v);
    // Fill the bill-to from the partner, without overwriting anything you've already typed.
    if (s) setBill(b => ({ name: b.name || s.name, email: b.email || s.email || '', address: b.address || (s.contact ? `Attn: ${s.contact}` : '') }));
  }
  const sp = partners.find(x => String(x.id) === acct);

  return (
    <form action={action} className="inved">
      {inv.id && <input type="hidden" name="id" value={inv.id} />}
      {inv.sent && <p className="notice" role="status">This invoice was already sent. After saving, send it again so they have the latest version.</p>}
      <section className="card grid2">
        <h2 className="wide">Bill to</h2>
        <label className="f wide"><span>Partner <i>optional</i></span>
          <select name="account_id" value={acct} onChange={e => pickPartner(e.target.value)}>
            <option value="">Not a partner</option>
            {partners.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select><small>Links the invoice to the partner, so it shows in their dashboard under Billing.</small></label>
        <label className="f"><span>Name or business</span><input name="bill_name" value={bill.name} onChange={e => setBill({ ...bill, name: e.target.value })} required maxLength={200} /></label>
        <label className="f"><span>Email <i>optional</i></span><input name="bill_email" type="email" value={bill.email} onChange={e => setBill({ ...bill, email: e.target.value })} placeholder="owner@clinic.com" /></label>
        <label className="f wide"><span>Address <i>optional</i></span><textarea name="bill_address" rows={2} value={bill.address} onChange={e => setBill({ ...bill, address: e.target.value })} placeholder={'Attn: Dr. Lee\n123 Main St, Raleigh, NC 27601'} /></label>
        <label className="f"><span>Issued</span><input name="issued_on" type="date" value={dates.issued} required
          onChange={e => setDates(d => ({ issued: e.target.value, due: d.due <= d.issued || !d.due ? addDays(e.target.value, 15) : d.due }))} /></label>
        <label className="f"><span>Due</span><input name="due_on" type="date" value={dates.due} min={dates.issued} required onChange={e => setDates({ ...dates, due: e.target.value })} />
          <span className="quick">{[0, 15, 30].map(n => <button key={n} type="button" className="linkbtn" onClick={() => setDates(d => ({ ...d, due: addDays(d.issued, n) }))}>{n ? `Net ${n}` : 'On receipt'}</button>)}</span></label>
      </section>

      <section className="card">
        <h2>Lines</h2>
        <div className="tw"><table className="ctab lines">
          <thead><tr><th>Description</th><th className="n">Qty</th><th className="n">Price ($)</th><th className="n">Amount</th><th><span className="vh">Arrange</span></th></tr></thead>
          <tbody>{items.map((it, n) => (
            <tr key={it.key}>
              <td><input name="item_desc" value={it.description} onChange={e => set(it.key, { description: e.target.value })} aria-label={`Line ${n + 1} description`} placeholder="Patient requests delivered, December 2026" maxLength={300} /></td>
              <td className="n" data-l="Qty"><input name="item_qty" value={it.qty} onChange={e => set(it.key, { qty: e.target.value })} inputMode="decimal" aria-label={`Line ${n + 1} quantity`} /></td>
              <td className="n" data-l="Price ($)"><input name="item_unit" value={it.unit} onChange={e => set(it.key, { unit: e.target.value })} inputMode="decimal" aria-label={`Line ${n + 1} price`} placeholder="0.00" /></td>
              <td className="n amt" data-l="Amount">{money(cents(it.qty, it.unit))}</td>
              <td className="arr">
                <button type="button" className="iconbtn sm" onClick={() => move(it.key, -1)} disabled={n === 0} aria-label={`Move line ${n + 1} up`}>↑</button>
                <button type="button" className="iconbtn sm" onClick={() => move(it.key, 1)} disabled={n === items.length - 1} aria-label={`Move line ${n + 1} down`}>↓</button>
                <button type="button" className="iconbtn sm" onClick={() => setItems(l => l.length > 1 ? l.filter(x => x.key !== it.key) : l)} disabled={items.length === 1} aria-label={`Remove line ${n + 1}`}>×</button>
              </td>
            </tr>))}</tbody>
          <tfoot><tr><th colSpan={3}>Total</th><td className="n amt"><b>{money(total)}</b></td><td /></tr></tfoot>
        </table></div>
        <div className="row">
          <button type="button" className="btn" onClick={() => setItems(l => [...l, { key: seq++, description: '', qty: '1', unit: '' }])}>Add a line</button>
          {sp && sp.leadCents > 0 && <button type="button" className="btn" onClick={() => setItems(l => [...l.filter(x => x.description || x.unit), { key: seq++, description: 'Patient requests delivered', qty: '1', unit: (sp.leadCents / 100).toFixed(2) }])}>Add requests at {money(sp.leadCents)}</button>}
          <button type="button" className="btn" onClick={() => setItems(l => [...l, { key: seq++, description: 'Discount', qty: '1', unit: '-' }])}>Add a discount</button>
        </div>
      </section>

      <section className="card grid2">
        <h2 className="wide">Notes</h2>
        <label className="f wide"><span>Note on the invoice <i>optional</i></span><textarea name="notes" rows={2} defaultValue={inv.notes} placeholder="Thanks for being a DPC Finder partner." /></label>
        <label className="f wide"><span>How to pay</span><textarea name="pay_note" rows={2} defaultValue={inv.payNote} /><small>Shown on the invoice and in the email. It’s remembered for the next invoice.</small></label>
      </section>

      {err && <p className="err" role="alert">{err}</p>}
      <div className="mfoot">
        <Link className="btn" href={cancel}>Cancel</Link>
        <button className="btn primary" type="submit" disabled={pending}>{pending ? 'Saving…' : inv.id ? 'Save changes' : 'Create draft'}</button>
      </div>
    </form>
  );
}
