'use client';
import dynamic from 'next/dynamic';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { enrich, money, type Enriched } from '@/lib/format';
import type { Practice } from '@/lib/types';
import { Icon, Logo } from './Icon';
import { Tags } from './bits';
import Detail from './Detail';
import { CompareDialog, PracticeDialog, SubmitDialog } from './Dialogs';
import { LeadDialog } from './Lead';
import { track } from '@/lib/track';

const MapView = dynamic(() => import('./MapView'), { ssr: false, loading: () => <div id="map" /> });
type Point = [id: string, lat: number, lng: number, name: string, city: string];

const STORE = 'dpc-finder-v3';
const DISTS = [5, 10, 25, 50, 100];
const SORTS = { dist: 'Closest first', price: 'Lowest monthly fee', year: 'Lowest first-year cost' } as const;
type Sort = keyof typeof SORTS;
type Mode = 'all' | 'in' | 'virtual';
type Settings = {
  zip: string; age: number; rad: number; max: number; mode: Mode; acc: boolean; unk: boolean; sort: Sort;
  origin: [number, number] | null; label: string; st: string; cmp: string[];
};
const DEFAULTS: Settings = { zip: '', age: 40, rad: 25, max: 100, mode: 'all', acc: false, unk: true, sort: 'dist', origin: null, label: '', st: '', cmp: [] };
const NOUN: Record<Mode, [string, string]> = { all: ['practice', 'practices'], in: ['in-person practice', 'in-person practices'], virtual: ['virtual practice', 'virtual practices'] };

type Start = { zip?: string; age?: number; practices?: boolean };

export default function Finder({ stats, initial, start = {} }: { stats: { total: number; states: number }; initial: Practice | null; start?: Start }) {
  const [S, setS] = useState<Settings>(DEFAULTS);
  const [ready, setReady] = useState(false);
  const [data, setData] = useState<Practice[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [detail, setDetail] = useState<string | null>(null);
  const [hot, setHot] = useState<string | null>(null);
  const [pop, setPop] = useState<{ kind: 'dist' | 'price' | 'sort'; x: number; y: number } | null>(null);
  const [cmpOpen, setCmpOpen] = useState(false);
  const [submit, setSubmit] = useState<{ kind: 'add' | 'update' | 'report' | 'feature'; p: Practice | null } | null>(null);
  const [pitch, setPitch] = useState(false);
  const [toast, setToast] = useState('');
  const [view, setView] = useState<'list' | 'map'>('list');
  const [fitKey, setFitKey] = useState(0);
  const [zipText, setZipText] = useState('');
  const [locating, setLocating] = useState(false);
  const cache = useRef(new Map<string, Practice>());
  const [lead, setLead] = useState<Practice | null>(null);
  const seen = useRef(new Set<string>());
  const [points, setPoints] = useState<Point[]>([]);
  const [pendingDetail, setPendingDetail] = useState<string | null>(null);

  const set = useCallback((patch: Partial<Settings>, refit = false) => { setS(s => ({ ...s, ...patch })); if (refit) setFitKey(k => k + 1); }, []);
  const say = useCallback((m: string) => { setToast(m); setTimeout(() => setToast(t => (t === m ? '' : t)), 2800); }, []);

  // Restore saved settings, or start at a practice from a shared link (/find?p=id),
  // or at a ZIP code and age from the home page search (/find?zip=…&age=…).
  useEffect(() => {
    let saved: Partial<Settings> = {};
    try { saved = JSON.parse(localStorage.getItem(STORE) || '{}'); } catch { /* private mode */ }
    const next = { ...DEFAULTS, ...saved };
    if (start.age != null) next.age = start.age;
    if (initial?.lat != null && initial.lng != null) { next.origin = [initial.lat, initial.lng]; next.label = initial.city; next.zip = initial.zip || ''; next.st = initial.state || ''; }
    setS(next); setZipText(next.label === 'your location' || !next.zip ? '' : next.zip);
    if (initial) { cache.current.set(initial.id, initial); setDetail(initial.id); }
    else if (start.zip) { setZipText(start.zip); lookupZip(start.zip); }
    if (start.practices) setPitch(true);
    setReady(true); setFitKey(k => k + 1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initial, start.zip, start.age, start.practices]);
  useEffect(() => { if (ready) try { localStorage.setItem(STORE, JSON.stringify(S)); } catch { /* ignore */ } }, [S, ready]);

  // All practice locations for the nationwide map.
  useEffect(() => {
    fetch('/api/points').then(r => r.json()).then(j => setPoints(j.points || [])).catch(() => {});
  }, []);

  // Open a practice picked from the nationwide map once its area has loaded.
  useEffect(() => {
    if (pendingDetail && data?.some(p => p.id === pendingDetail)) { setDetail(pendingDetail); setPendingDetail(null); }
  }, [data, pendingDetail]);

  // Load practices around the search point (always 100 miles; filters run in the browser).
  const originKey = S.origin ? S.origin.map(n => n.toFixed(3)).join(',') : '';
  useEffect(() => {
    if (!S.origin) { setData(null); return; }
    const ctl = new AbortController();
    setLoading(true);
    fetch(`/api/practices?lat=${S.origin[0]}&lng=${S.origin[1]}&rad=100${S.st ? `&st=${S.st}` : ''}`, { signal: ctl.signal })
      .then(r => r.json())
      .then(j => { const list: Practice[] = j.practices || []; list.forEach(p => cache.current.set(p.id, p)); setData(list); })
      .catch(e => { if ((e as Error).name !== 'AbortError') say('Couldn’t load practices. Check your connection.'); })
      .finally(() => setLoading(false));
    return () => ctl.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [originKey]);

  const { rows, sponsored, hidden, closedN, unconf } = useMemo(() => {
    if (!S.origin || !data) return { rows: [] as Enriched[], sponsored: [] as Enriched[], hidden: 0, closedN: 0, unconf: 0 };
    let hidden = 0, closedN = 0, unconf = 0;
    const all = data.map(p => enrich(p, S.age, S.origin));
    // Up to two sponsored listings: within the sponsor's reach and matching the visitor's filters.
    const sponsored = all.filter(p => p.sponsor && p.status !== 'closed' && p.f !== 'na' && (p.d == null || p.d <= p.sponsor.reach) &&
      (S.mode === 'all' || p.mode === S.mode) && (!S.acc || p.acc === true) && (p.f == null ? S.unk : p.f <= S.max))
      .sort((a, b) => (a.d ?? 999) - (b.d ?? 999)).slice(0, 2);
    const spIds = new Set(sponsored.map(p => p.id));
    const rows = all.filter(p => {
      if (spIds.has(p.id)) return false;
      if (p.d != null && p.d > S.rad) return false;
      if (p.status === 'closed') { closedN++; return false; }
      if (S.mode !== 'all' && p.mode !== S.mode) return false;
      if (p.f === 'na') { hidden++; return false; }
      if (p.f == null ? !S.unk : p.f > S.max) return false;
      // Most listings haven't told us whether they're taking patients; count those so the filter can say what it hid.
      if (S.acc && p.acc !== true) { if (p.acc == null) unconf++; return false; }
      return true;
    });
    const k = (p: Enriched) => S.sort === 'price' ? (typeof p.f === 'number' ? p.f : 1e4) : S.sort === 'year' ? (p.yr ?? 1e6) : (p.d ?? 999);
    // Practices that post a price come before "Call for price" ones; within each group, the chosen order applies.
    const unpriced = (p: Enriched) => (typeof p.f === 'number' ? 0 : 1);
    rows.sort((a, b) => unpriced(a) - unpriced(b) || k(a) - k(b) || ((a.d ?? 999) - (b.d ?? 999)));
    return { rows, sponsored, hidden, closedN, unconf };
  }, [data, S.origin, S.age, S.rad, S.mode, S.acc, S.unk, S.max, S.sort]);

  const shown = useMemo(() => [...sponsored, ...rows], [sponsored, rows]);
  const detailP = useMemo(() => {
    if (!detail) return null;
    const hit = shown.find(r => r.id === detail);
    const base = hit ? null : cache.current.get(detail);
    return hit ?? (base ? enrich(base, S.age, S.origin) : null);
  }, [detail, shown, S.age, S.origin]);

  // Count each sponsored listing once per search area as an impression.
  useEffect(() => {
    if (!S.origin) return;
    const fresh = sponsored.filter(p => !seen.current.has(p.id + originKey));
    fresh.forEach(p => seen.current.add(p.id + originKey));
    track(fresh.map(p => ({ type: 'impression' as const, practiceId: p.id })));
  }, [sponsored, originKey, S.origin]);
  const cmpItems = useMemo(() => S.cmp.map(id => cache.current.get(id)).filter((p): p is Practice => !!p).map(p => enrich(p, S.age, S.origin)), [S.cmp, S.age, S.origin, data]);

  /* ---------- actions ---------- */
  // "Clear" resets the filters and the searched place (ZIP code or location), back to the start screen.
  const FILTERS = ['rad', 'max', 'mode', 'acc', 'unk', 'sort'] as const;
  const filtered = FILTERS.some(k => S[k] !== DEFAULTS[k]) || !!S.origin || !!zipText;
  const clearFilters = () => {
    set({ rad: DEFAULTS.rad, max: DEFAULTS.max, mode: DEFAULTS.mode, acc: DEFAULTS.acc, unk: DEFAULTS.unk, sort: DEFAULTS.sort,
      origin: null, label: '', zip: '', st: '' }, true);
    setZipText(''); setDetail(null); setPendingDetail(null); setPop(null);
  };
  const toggleCmp = (id: string) => setS(s => {
    if (s.cmp.includes(id)) return { ...s, cmp: s.cmp.filter(x => x !== id) };
    if (s.cmp.length >= 3) { say('You can compare up to 3. Remove one first.'); return s; }
    return { ...s, cmp: [...s.cmp, id] };
  });
  const openDetail = (id: string) => {
    setDetail(id); setPop(null);
    if (sponsored.some(p => p.id === id)) track([{ type: 'click', practiceId: id }]);
  };
  const closeDetail = () => setDetail(null);

  async function lookupZip(zip: string) {
    try {
      const r = await fetch(`/api/zip/${zip}`); const j = await r.json();
      if (!r.ok) throw new Error(j.error);
      set({ zip, origin: [j.lat, j.lng], label: zip, st: j.state || '' }, true); setDetail(null);
    } catch (e) { say((e as Error).message || `We couldn’t find ZIP ${zip}.`); }
  }
  function locate() {
    if (!navigator.geolocation) return say('Your browser can’t share your location. Enter a ZIP code instead.');
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      pos => { setLocating(false); setZipText(''); set({ origin: [pos.coords.latitude, pos.coords.longitude], label: 'your location', zip: '', st: '' }, true); setDetail(null); },
      () => { setLocating(false); say('Location is off. Enter a ZIP code instead.'); },
      { timeout: 10000 }
    );
  }
  async function share(p: Practice) {
    const url = `${location.origin}/practice/${p.id}`;
    try { await navigator.clipboard.writeText(url); say('Link copied'); } catch { say(url); }
  }
  function openPop(kind: 'dist' | 'price' | 'sort', e: React.MouseEvent<HTMLButtonElement>) {
    if (pop?.kind === kind) return setPop(null);
    const r = e.currentTarget.getBoundingClientRect();
    setPop({ kind, x: Math.max(12, Math.min(r.left, window.innerWidth - 352)), y: r.bottom + 8 });
  }

  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key !== 'Escape') return; if (pop) setPop(null); else if (detail && !cmpOpen && !submit && !lead) closeDetail(); };
    const c = (e: MouseEvent) => { if (pop && !(e.target as Element).closest('.pop,[data-pop]')) setPop(null); };
    const r = () => setPop(null);
    addEventListener('keydown', k); addEventListener('click', c); addEventListener('resize', r);
    return () => { removeEventListener('keydown', k); removeEventListener('click', c); removeEventListener('resize', r); };
  }, [pop, detail, cmpOpen, submit, lead]);

  /* ---------- render ---------- */
  const priceBins = useMemo(() => {
    if (!data || !S.origin) return [];
    const fees = data.map(p => enrich(p, S.age, S.origin)).filter(p => typeof p.f === 'number' && (p.d == null || p.d <= S.rad) && p.status !== 'closed').map(p => p.f as number);
    const bins: [number, number][] = []; for (let v = 30; v < 150; v += 10) bins.push([v, fees.filter(f => f >= v && f < v + 10).length]);
    return bins;
  }, [data, S.origin, S.age, S.rad]);
  const top = Math.max(1, ...priceBins.map(b => b[1]));
  const item = (p: Enriched, sp: boolean) => {
    const num = typeof p.f === 'number', on = S.cmp.includes(p.id);
    return (
      <li key={p.id} className={`item${p.id === hot ? ' hot' : ''}${sp ? ' sponsored' : ''}`} tabIndex={0} aria-label={sp ? `Sponsored: ${p.name}` : p.name}
        onClick={e => { if (!(e.target as Element).closest('button')) openDetail(p.id); }}
        onKeyDown={e => { if ((e.key === 'Enter' || e.key === ' ') && e.target === e.currentTarget) { e.preventDefault(); openDetail(p.id); } }}
        onMouseEnter={() => setHot(p.id)}>
        <div><h2>{p.name}</h2>{sp && p.sponsor?.tagline && <p className="tagline">{p.sponsor.tagline}</p>}<div className="where">{p.city}, {p.d == null ? 'virtual' : `${p.d.toFixed(1)} mi away`}</div></div>
        <div className={`price${num ? '' : ' call'}`}>{num ? <><b>${p.f}</b><span>per month</span></> : <b>Call for price</b>}</div>
        <Tags p={p} />
        <div className="line2">
          {p.start != null && <span>Joining fee <b>{p.start ? money(p.start) : 'none'}</b></span>}
          {p.yr != null && <span>First year <b>{money(p.yr)}{p.start == null ? '+' : ''}</b></span>}
        </div>
        <button className="cmpbox" type="button" aria-pressed={on} onClick={() => toggleCmp(p.id)}><Icon name={on ? 'check' : 'plus'} size="sm" />{on ? 'Comparing' : 'Compare'}</button>
      </li>
    );
  };
  const n = rows.length + sponsored.length;
  const nVirtual = [...sponsored, ...rows].filter(p => p.d == null).length, nNear = n - nVirtual;
  const where = nVirtual && S.mode !== 'virtual' ? ` ${nNear} within ${S.rad} miles, ${nVirtual} virtual${S.st ? ` (licensed in ${S.st})` : ''}.` : S.mode === 'virtual' ? '' : ` Within ${S.rad} miles.`;
  const showUnconf = <button className="linkbtn" type="button" onClick={() => set({ acc: false })}>Show them</button>;

  return (
    <div className={`app${view === 'map' ? ' map' : ''}${detail ? ' sheet' : ''}`}>
      <header className="top">
        <a className="brand" href="/" aria-label="DPC Finder home"><Logo /><span>DPC Finder</span></a>
        <form className="search" role="search" onSubmit={e => { e.preventDefault(); if (/^\d{5}$/.test(zipText)) lookupZip(zipText); }}>
          <label className="fld zip"><span>Near</span>
            <input value={zipText} inputMode="numeric" maxLength={5} placeholder={S.label === 'your location' ? 'Your location' : 'ZIP code'} aria-label="ZIP code"
              onChange={e => { const z = e.target.value.replace(/\D/g, '').slice(0, 5); setZipText(z); if (z.length === 5 && z !== S.zip) lookupZip(z); }} />
          </label>
          <button type="button" className={`locate${locating ? ' busy' : ''}`} onClick={locate} aria-label="Use my location" title="Use my location"><Icon name="loc" /></button>
          <label className="fld age"><span>Your age</span>
            <input type="number" inputMode="numeric" min={0} max={110} value={S.age} aria-label="Your age"
              onChange={e => { const a = parseInt(e.target.value, 10); if (!isNaN(a) && a >= 0 && a <= 110) set({ age: a }); }} />
          </label>
        </form>
        {S.cmp.length >= 2 && <button className="tray-btn" type="button" onClick={() => setCmpOpen(true)}>{S.cmp.length} to compare</button>}
        <button className="pro-btn" type="button" onClick={() => setPitch(true)}><Icon name="megaphone" /><span><b>For practices</b><small>Get found by new patients</small></span></button>
      </header>

      <nav className="pills" aria-label="Filters">
        <button className="pill" type="button" data-pop aria-expanded={pop?.kind === 'dist'} onClick={e => openPop('dist', e)}>Within {S.rad} mi<Icon name="down" size="sm" /></button>
        <button className="pill" type="button" data-pop aria-expanded={pop?.kind === 'price'} onClick={e => openPop('price', e)}>{S.max >= 150 ? 'Any price' : `Up to $${S.max}/mo`}<Icon name="down" size="sm" /></button>
        <button className="pill tog" type="button" aria-pressed={S.acc} onClick={() => set({ acc: !S.acc })}>Taking new patients</button>
        <div className="seg" role="radiogroup" aria-label="Care type">
          {(['all', 'in', 'virtual'] as Mode[]).map(m => <button key={m} type="button" role="radio" aria-checked={S.mode === m} onClick={() => set({ mode: m }, true)}>{m === 'all' ? 'All' : m === 'in' ? 'In person' : 'Virtual'}</button>)}
        </div>
        <button className="pill tog" type="button" aria-pressed={S.unk} onClick={() => set({ unk: !S.unk })}>Show unpriced</button>
        <button className="pill" type="button" data-pop aria-expanded={pop?.kind === 'sort'} onClick={e => openPop('sort', e)}>{SORTS[S.sort]}<Icon name="down" size="sm" /></button>
        {filtered && <button className="pill clear" type="button" onClick={clearFilters}><Icon name="x" size="sm" />Clear</button>}
      </nav>

      {pop && (
        <div className="pop" role="dialog" style={{ left: pop.x, top: pop.y }}>
          {pop.kind === 'dist' && <><h3>Distance from {S.label || 'you'}</h3><div className="opts" role="radiogroup">
            {DISTS.map(d => <button key={d} className="opt" type="button" role="radio" aria-checked={S.rad === d} onClick={() => { set({ rad: d }, true); setPop(null); }}>Within {d} miles<Icon name="check" /></button>)}</div></>}
          {pop.kind === 'sort' && <><h3>Sort results</h3><div className="opts" role="radiogroup">
            {(Object.keys(SORTS) as Sort[]).map(k => <button key={k} className="opt" type="button" role="radio" aria-checked={S.sort === k} onClick={() => { set({ sort: k }); setPop(null); }}>{SORTS[k]}<Icon name="check" /></button>)}</div></>}
          {pop.kind === 'price' && <><h3>Monthly fee at age {S.age}</h3><div className="range">
            <output>{S.max >= 150 ? 'Any price' : <>${S.max} <small>or less</small></>}</output>
            <div className="hist" aria-hidden="true">{priceBins.map(([v, c]) => <i key={v} className={v < S.max ? 'in' : ''} style={{ height: 8 + (c / top) * 32 }} />)}</div>
            <input type="range" min={30} max={150} step={5} value={S.max} aria-label="Maximum monthly fee" autoFocus onChange={e => set({ max: +e.target.value })} />
            <div className="ends"><span>$30</span><span>$150+</span></div></div></>}
        </div>
      )}

      <main className="body">
        <section className="side" aria-label="Results">
          <div className="sum">
            <h1>{!S.origin ? 'Find direct primary care near you' : n ? `${n} ${NOUN[S.mode][n === 1 ? 0 : 1]} near ${S.label}` : loading ? `Searching near ${S.label}…` : `No matches near ${S.label}`}</h1>
            <p>{!S.origin || !n ? 'One flat monthly fee for your doctor, no insurance billing.' + (!S.origin ? ' Enter your ZIP code above, or pick a practice on the map, to see what you’d pay at your age.' : '')
              : `Prices for age ${S.age}.` + where + (hidden ? ` ${hidden} more ${hidden === 1 ? 'doesn’t' : 'don’t'} see patients your age.` : '') + (closedN ? ` Hiding ${closedN} permanently closed.` : '')}</p>
            {S.origin && data && unconf > 0 && <p className="note">Hiding {unconf} {unconf === 1 ? 'practice that hasn’t' : 'practices that haven’t'} said whether {unconf === 1 ? 'it’s' : 'they’re'} taking new patients. {showUnconf}</p>}
          </div>
          <ol className="list" aria-live="polite" onMouseLeave={() => setHot(null)}>
            {!S.origin ? (
              <li className="empty start"><h2>Where are you looking?</h2>
                <p>{stats.total ? `${stats.total.toLocaleString('en-US')} practices${stats.states > 1 ? ` in ${stats.states} states` : ''} so far, and growing.` : ''}</p>
                <button className="btn primary" type="button" onClick={locate}><Icon name="loc" />Use my location</button></li>
            ) : loading && !data ? <><li className="skel" /><li className="skel" /><li className="skel" /></>
            : !n ? (
              <li className="empty"><h2>Nothing matches yet</h2><p>{S.acc && unconf ? `${unconf} nearby ${unconf === 1 ? 'practice hasn’t' : 'practices haven’t'} said whether they’re taking new patients. Turn off “Taking new patients” to see them, then call to check.` : 'Widen the distance, raise the price limit, or show practices that don’t post prices.'}</p>
                <button className="btn dark" type="button" onClick={() => set({ rad: 100, max: 150, acc: false, unk: true, mode: 'all' }, true)}>Reset filters</button></li>
            ) : <>
              {sponsored.length > 0 && (
                <li className="spgroup" aria-label={`Sponsored ${sponsored.length === 1 ? 'listing' : 'listings'}`}>
                  <div className="sphead"><span className="spon">Sponsored</span><span className="spwhy">Paid placement, nearby and matching your filters</span></div>
                  <ol>{sponsored.map(p => item(p, true))}</ol>
                </li>)}
              {rows.map(p => item(p, false))}
            </>}
          </ol>
          <footer className="foot">
            <p className="addline">Run a direct primary care practice? <button className="linkbtn" type="button" onClick={() => setPitch(true)}>Get found by new patients</button>: listing is free, or get featured at the top of local searches.</p>
            <p><strong>DPC isn’t insurance.</strong> It covers primary care only, not the ER, hospital stays, surgery, specialists or imaging, and it doesn’t count as coverage for special enrollment. Most members pair it with an insurance plan.</p>
            <p>New to DPC? Read <a href="/blog/what-is-direct-primary-care">what it covers</a>, <a href="/blog/direct-primary-care-cost">what it costs by age</a> and <a href="/blog">more guides</a>.</p>
            <p>Listings come from public records (the NPI Registry and OpenStreetMap), public directory listings, practice websites and the practices themselves. Listings marked “details not checked yet” were found automatically. Confirm prices before you join.</p>
          </footer>
        </section>

        {detailP && (
          <aside className="drawer" aria-label="Practice details">
            <Detail p={detailP} age={S.age} label={S.label} comparing={S.cmp.includes(detailP.id)}
              onClose={closeDetail} onCompare={() => toggleCmp(detailP.id)} onShare={() => share(detailP)}
              onSubmit={kind => setSubmit({ kind, p: detailP })} onLead={() => setLead(detailP)} />
          </aside>
        )}

        <section className="mapw" aria-label="Map">
          {ready && <MapView origin={S.origin} rad={S.rad} rows={shown} sponsoredIds={sponsored.map(p => p.id)} points={points}
            onDot={pt => { setZipText(''); set({ origin: [pt[1], pt[2]], label: pt[4] || pt[3], zip: '', st: '' }, true); setPendingDetail(pt[0]); }} selected={detail} hot={hot} fitKey={fitKey} visible={view === 'map'}
            onPick={id => { openDetail(id); }} onHot={setHot} />}
        </section>
      </main>

      <button className="viewtog" type="button" onClick={() => setView(v => (v === 'map' ? 'list' : 'map'))}>
        <Icon name={view === 'map' ? 'list' : 'map'} /><span>{view === 'map' ? 'List' : 'Map'}</span>
      </button>

      {cmpItems.length > 0 && (
        <div className="tray">
          <div className="chips">{cmpItems.map(p => <button key={p.id} className="chip" type="button" onClick={() => toggleCmp(p.id)} aria-label={`Remove ${p.name}`}>{p.name}<Icon name="x" /></button>)}</div>
          <button className="go" type="button" disabled={cmpItems.length < 2} onClick={() => setCmpOpen(true)}>{cmpItems.length < 2 ? 'Add one more' : `Compare ${cmpItems.length}`}</button>
        </div>
      )}

      <CompareDialog open={cmpOpen} items={cmpItems} age={S.age} onClose={() => setCmpOpen(false)} />
      <PracticeDialog open={pitch} onClose={() => setPitch(false)} onPick={kind => { setPitch(false); setSubmit({ kind, p: null }); }} />
      <SubmitDialog kind={submit?.kind ?? null} practice={submit?.p ?? null} onClose={() => setSubmit(null)} />
      <LeadDialog practice={lead} onClose={() => setLead(null)} />
      {toast && <div className="toast" role="status">{toast}</div>}
    </div>
  );
}
