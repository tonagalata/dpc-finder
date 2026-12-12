(() => {
'use strict';

/* ---------- constants ---------- */
const ZIPS = {'27502':[35.72,-78.88],'27513':[35.80,-78.80],'27519':[35.81,-78.88],'27539':[35.67,-78.80],'27545':[35.79,-78.48],'27560':[35.86,-78.83],'27571':[35.92,-78.46],'27587':[35.98,-78.53],'27596':[36.02,-78.47],'27601':[35.77,-78.64],'27603':[35.71,-78.66],'27604':[35.82,-78.58],'27606':[35.76,-78.71],'27607':[35.80,-78.69],'27608':[35.81,-78.65],'27609':[35.84,-78.63],'27610':[35.75,-78.57],'27612':[35.85,-78.70],'27613':[35.92,-78.71],'27614':[35.94,-78.62],'27615':[35.89,-78.63],'27616':[35.87,-78.54],'27617':[35.91,-78.77],'27701':[36.00,-78.90],'27703':[35.96,-78.81],'27704':[36.04,-78.86],'27705':[36.02,-78.95],'27707':[35.96,-78.95],'27713':[35.91,-78.92],'27514':[35.93,-79.04],'27529':[35.65,-78.68]};
const STORE = 'dpc-finder-v2';
const DISTS = [5, 10, 25, 50];
const SORTS = { dist: 'Closest first', price: 'Lowest monthly fee', year: 'Lowest first-year cost' };
const MODES = { all: 'practices', in: 'in-person practices', virtual: 'virtual practices' };

/* ---------- helpers ---------- */
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money = n => '$' + Number(n).toLocaleString('en-US');
const icon = (n, cls = '') => `<svg class="ic ${cls}" aria-hidden="true"><use href="#i-${n}"/></svg>`;
const miles = (a, b) => { const r = x => x * Math.PI / 180, dl = r(b[0]-a[0]), dg = r(b[1]-a[1]); const h = Math.sin(dl/2)**2 + Math.cos(r(a[0]))*Math.cos(r(b[0]))*Math.sin(dg/2)**2; return 3958.8 * 2 * Math.asin(Math.sqrt(h)); };
const tierFor = (p, age) => p.tiers ? p.tiers.find(t => age >= t[0] && age <= t[1]) || null : undefined;
const tierLabel = t => (t[0] === 0 && t[1] >= 99) ? 'Any age' : t[1] >= 99 ? `Ages ${t[0]}+` : `Ages ${t[0]}–${t[1]}`;
const isMobile = () => matchMedia('(max-width:860px)').matches;

/* ---------- state ---------- */
const S = { zip: '27609', age: 40, rad: 25, max: 100, mode: 'all', acc: false, unk: true, sort: 'dist', origin: ZIPS['27609'], label: '27609', cmp: [] };
try { Object.assign(S, JSON.parse(localStorage.getItem(STORE) || '{}')); } catch (e) {}
const save = () => { try { localStorage.setItem(STORE, JSON.stringify(S)); } catch (e) {} };

let P = [], rows = [], hidden = 0, closedN = 0, detail = null, hot = null, fit = true;
const markers = {};

/* ---------- derived ---------- */
function enrich(p) {
  const t = tierFor(p, S.age);
  const f = t === undefined ? null : t ? t[2] : 'na';
  return { ...p, f, d: p.lat == null ? null : miles(S.origin, [p.lat, p.lng]), yr: typeof f === 'number' ? f * 12 + (p.start || 0) : null };
}
function compute() {
  hidden = 0; closedN = 0;
  rows = P.map(enrich).filter(p => {
    if (p.status === 'closed') { if (p.d == null || p.d <= S.rad) closedN++; return false; }
    if (S.mode !== 'all' && p.mode !== S.mode) return false;
    if (S.acc && p.acc !== true) return false;
    if (p.d != null && p.d > S.rad) return false;
    if (p.f === 'na') { hidden++; return false; }
    if (p.f == null ? !S.unk : p.f > S.max) return false;
    return true;
  });
  const k = p => S.sort === 'price' ? (p.f ?? 1e4) : S.sort === 'year' ? (p.yr ?? 1e6) : (p.d ?? 999);
  rows.sort((a, b) => k(a) - k(b) || ((a.d ?? 999) - (b.d ?? 999)));
}

/* ---------- map ---------- */
const map = L.map('map', { zoomControl: false, scrollWheelZoom: true }).setView(S.origin, 11);
L.control.zoom({ position: 'bottomright' }).addTo(map);

/* Basemap: OpenFreeMap vector tiles (free, no key), recolored to the app palette.
   Falls back to standard OpenStreetMap raster tiles if WebGL or the plugin isn't available. */
const ATTR = '<a href="https://openfreemap.org" target="_blank" rel="noopener">OpenFreeMap</a> &copy; <a href="https://www.openmaptiles.org/" target="_blank" rel="noopener">OpenMapTiles</a> Data from <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>';
const darkMQ = matchMedia('(prefers-color-scheme: dark)');
const PALETTE = {
  light: { bg: '#F5F6FA', water: '#D3E2F6', green: '#E3EEE6', bldg: '#E8EAF1', road: '#FFFFFF', casing: '#DCDFEA', major: '#FBE0EA', majorCasing: '#F2C4D4', rail: '#D2D5E2', bound: '#C3C7DA', text: '#5A6080', place: '#2A2E52', halo: '#FFFFFF' },
  dark:  { bg: '#0F1124', water: '#17213F', green: '#12252A', bldg: '#171B36', road: '#262B50', casing: '#0F1124', major: '#4A2141', majorCasing: '#2C1630', rail: '#262B50', bound: '#3A3F6E', text: '#9AA0C3', place: '#D8DBF0', halo: '#0F1124' }
};
function recolor(gl) {
  const C = PALETTE[darkMQ.matches ? 'dark' : 'light'];
  const style = gl.getStyle && gl.getStyle(); if (!style) return;
  for (const l of style.layers) {
    const sl = l['source-layer'] || '', id = l.id;
    const set = (k, v) => { try { gl.setPaintProperty(id, k, v); } catch (e) {} };
    if (l.type === 'background') set('background-color', C.bg);
    else if (sl === 'water' && l.type === 'fill') { set('fill-color', C.water); set('fill-outline-color', C.water); }
    else if (sl === 'waterway' && l.type === 'line') set('line-color', C.water);
    else if ((sl === 'park' || sl === 'landcover') && l.type === 'fill') { set('fill-color', C.green); set('fill-opacity', 1); }
    else if (sl === 'landuse' && l.type === 'fill') set('fill-color', C.bg);
    else if (sl === 'building' && l.type.startsWith('fill')) { set(l.type === 'fill' ? 'fill-color' : 'fill-extrusion-color', C.bldg); if (l.type === 'fill') set('fill-outline-color', C.bldg); }
    else if (sl === 'transportation' && l.type === 'line') {
      const major = /motorway|trunk|primary/.test(id), casing = /casing|outline/.test(id);
      set('line-color', /rail|transit/.test(id) ? C.rail : casing ? (major ? C.majorCasing : C.casing) : (major ? C.major : C.road));
    }
    else if (sl === 'aeroway' && l.type === 'fill') set('fill-color', C.bldg);
    else if (sl === 'boundary' && l.type === 'line') set('line-color', C.bound);
    else if (l.type === 'symbol') {
      set('text-color', sl === 'place' ? C.place : C.text);
      set('text-halo-color', C.halo); set('text-halo-width', 1.4);
      if (sl === 'poi') { try { gl.setLayoutProperty(id, 'visibility', 'none'); } catch (e) {} }
    }
  }
}
let fallbackDone = false;
(function addBasemap() {
  try {
    if (!L.maplibreGL || !window.maplibregl) throw new Error('vector map unavailable');
    const glLayer = L.maplibreGL({ style: 'https://tiles.openfreemap.org/styles/positron' }).addTo(map);
    map.attributionControl.addAttribution(ATTR);
    const gl = glLayer.getMaplibreMap();
    gl.on('style.load', () => recolor(gl));
    gl.on('error', e => { if (!fallbackDone && e && e.error && /style/i.test(String(e.error.message))) rasterFallback(); });
    darkMQ.addEventListener('change', () => recolor(gl));
  } catch (e) { rasterFallback(); }
})();
function rasterFallback() {
  if (fallbackDone) return; fallbackDone = true;
  document.documentElement.classList.add('raster-map');
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' }).addTo(map);
}
const layer = L.layerGroup().addTo(map);

function pinHtml(p) {
  const cls = ['tagpin', typeof p.f === 'number' ? '' : 'dim', p.id === detail ? 'on' : p.id === hot ? 'hot' : ''].join(' ');
  return `<div class="mk"><span class="${cls}">${typeof p.f === 'number' ? '$' + p.f : 'Call'}</span></div>`;
}
function drawMap() {
  layer.clearLayers();
  for (const k in markers) delete markers[k];
  const ring = L.circle(S.origin, { radius: S.rad * 1609.34, color: '#E0336F', weight: 1.5, opacity: .55, dashArray: '2 6', fillColor: '#E0336F', fillOpacity: .035, interactive: false }).addTo(layer);
  L.marker(S.origin, { icon: L.divIcon({ className: '', html: '<div class="you"></div>', iconSize: null }), interactive: false, keyboard: false }).addTo(layer);
  rows.forEach(p => {
    if (p.lat == null) return;
    const m = L.marker([p.lat, p.lng], { icon: L.divIcon({ className: '', html: pinHtml(p), iconSize: null }), title: p.name, riseOnHover: true, zIndexOffset: p.id === detail ? 2000 : 0 }).addTo(layer);
    m.on('click', () => openDetail(p.id, true));
    m.on('mouseover', () => setHot(p.id, 'map'));
    m.on('mouseout', () => setHot(null, 'map'));
    markers[p.id] = m;
  });
  if (fit) {
    const pts = rows.filter(p => p.lat != null).map(p => [p.lat, p.lng]);
    map.fitBounds(pts.length ? L.latLngBounds([S.origin, ...pts]) : ring.getBounds(), { padding: [60, 60], maxZoom: 13 });
    fit = false;
  }
}
function refreshPin(id) {
  const m = markers[id], p = rows.find(r => r.id === id);
  if (!m || !p) return;
  m.setIcon(L.divIcon({ className: '', html: pinHtml(p), iconSize: null }));
  m.setZIndexOffset(id === detail ? 2000 : id === hot ? 1000 : 0);
}
function setHot(id, from) {
  const prev = hot; hot = id;
  if (prev) { refreshPin(prev); document.querySelector(`.item[data-id="${CSS.escape(prev)}"]`)?.classList.remove('hot'); }
  if (id) {
    refreshPin(id);
    if (from === 'map') document.querySelector(`.item[data-id="${CSS.escape(id)}"]`)?.classList.add('hot');
  }
}

/* ---------- list ---------- */
function tags(p) {
  const t = [];
  if (p.status === 'unverified') t.push('<span class="tag warn">Couldn’t confirm it’s open</span>');
  if (p.acc === true) t.push(`<span class="tag ok">${icon('check','sm')}Taking new patients</span>`);
  else if (p.acc === false) t.push('<span class="tag no">Not taking new patients</span>');
  else t.push('<span class="tag">Call to check openings</span>');
  if (p.mode === 'virtual') t.push('<span class="tag">Virtual</span>');
  if (typeof p.f === 'number' && p.f <= 150) t.push('<span class="tag">HSA-eligible fee</span>');
  return t.join('');
}
function renderList() {
  const n = rows.length;
  $('count').textContent = n ? `${n} ${n === 1 ? MODES[S.mode].replace(/s$/, '') : MODES[S.mode]} near ${S.label}` : `No matches near ${S.label}`;
  $('sub').textContent = n
    ? `Prices for age ${S.age}, within ${S.rad} miles.` + (hidden ? ` ${hidden} more ${hidden === 1 ? 'doesn’t' : 'don’t'} see patients your age.` : '') + (closedN ? ` Hiding ${closedN} permanently closed.` : '')
    : 'Direct primary care: one flat monthly fee for your doctor, no insurance billing.';
  if (!n) {
    $('list').innerHTML = `<li class="empty"><h2>Nothing matches yet</h2><p>Widen the distance, raise the price limit, or show practices that don’t post prices.</p><button class="btn dark" type="button" id="reset">Reset filters</button></li>`;
    return;
  }
  $('list').innerHTML = rows.map(p => {
    const num = typeof p.f === 'number', on = S.cmp.includes(p.id);
    return `<li class="item${p.id === hot ? ' hot' : ''}" data-id="${esc(p.id)}" tabindex="0" aria-label="${esc(p.name)}">
      <div><h2>${esc(p.name)}</h2><div class="where">${esc(p.city)}, ${p.d == null ? 'virtual' : p.d.toFixed(1) + ' mi away'}</div></div>
      <div class="price${num ? '' : ' call'}">${num ? `<b>$${p.f}</b><span>per month</span>` : '<b>Call for price</b>'}</div>
      <div class="tags">${tags(p)}</div>
      <div class="line2">${p.start != null ? `<span>Joining fee <b>${p.start ? money(p.start) : 'none'}</b></span>` : ''}${p.yr != null ? `<span>First year <b>${money(p.yr)}${p.start == null ? '+' : ''}</b></span>` : ''}</div>
      <button class="cmpbox" type="button" data-cmp="${esc(p.id)}" aria-pressed="${on}">${on ? icon('check','sm') + 'Comparing' : icon('plus','sm') + 'Compare'}</button>
    </li>`;
  }).join('');
}

/* ---------- detail ---------- */
function openDetail(id, fromMap) {
  const prev = detail; detail = id;
  if (prev) refreshPin(prev);
  refreshPin(id);
  const p = rows.find(r => r.id === id) || enrich(P.find(r => r.id === id));
  if (!p) return;
  const m = markers[id];
  if (m && !fromMap) map.panTo(m.getLatLng(), { animate: true });
  const num = typeof p.f === 'number', t = tierFor(p, S.age), on = S.cmp.includes(p.id);
  const dir = 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(p.name + ' ' + p.addr);
  const join = p.start || 0, yearFee = num ? p.f * 12 : 0, total = join + yearFee;
  const hero = num ? `
    <div class="hero">
      <div class="big"><b>$${p.f}</b><span>a month at age ${S.age}</span></div>
      <div class="bar" role="img" aria-label="First year ${money(total)}: joining fee ${money(join)} plus ${money(yearFee)} in monthly fees">${join ? `<i class="join" style="flex:${join}"></i>` : ''}<i style="flex:${yearFee}"></i></div>
      <div class="legend"><span><span class="dot join"></span>Joining <b>${p.start == null ? 'not posted' : join ? money(join) : '$0'}</b></span><span><span class="dot"></span>12 months <b>${money(yearFee)}</b></span><span>First year <b>${money(total)}</b></span></div>
    </div>` : `
    <div class="hero"><div class="big"><b style="font-size:28px">Call for price</b></div><p>This practice doesn’t post its fees. Ask about the monthly fee, any joining fee and the minimum term.</p></div>`;
  const tiers = p.tiers ? `<div class="tiers">${p.tiers.map(x => `<div class="tier${t && x === t ? ' me' : ''}"><span>${tierLabel(x)}${t && x === t ? ' (you)' : ''}</span><span>$${x[2]}/mo</span></div>`).join('')}</div>` : '<p class="where">Not posted.</p>';
  const kv = [
    ['clock', 'Hours', p.hours], ['chat', 'Reach your doctor', p.talk], ['tag', 'Discounted for members', p.disc],
    ['user', 'Doctor', p.doc + (p.since ? `, practicing here since ${p.since}` : '')], ['user', 'Ages seen', p.ages],
    ['plus', 'Other fees', p.other], ['user', 'Family pricing', p.family], ['dir', 'Address', p.addr]
  ].filter(r => r[2] && r[2] !== 'Not posted');
  $('drawer').innerHTML = `
    <div class="dhead"><button class="back" type="button" data-close-detail>${icon('back')}All results</button><button class="iconbtn" type="button" data-close-detail aria-label="Close">${icon('x')}</button></div>
    <div class="dbody">
      <h2>${esc(p.name)}</h2>
      <div class="where">${esc(p.city)}, ${p.d == null ? 'virtual care' : p.d.toFixed(1) + ' mi from ' + esc(S.label)}</div>
      <div class="tags">${tags(p)}</div>
      ${p.status === 'unverified' ? `<div class="alert"><b>Check it’s still open.</b> ${esc(p.statusNote || '')}</div>` : ''}
      ${hero}
      <div class="actions">
        ${p.phone ? `<a class="btn primary wide" href="tel:${esc(p.phone.replace(/\D/g, ''))}">${icon('phone')}Call ${esc(p.phone)}</a>` : ''}
        ${p.web ? `<a class="btn" href="${esc(p.web)}" target="_blank" rel="noopener">${icon('web')}Website</a>` : ''}
        ${p.lat != null ? `<a class="btn" href="${esc(dir)}" target="_blank" rel="noopener">${icon('dir')}Directions</a>` : ''}
        <button class="btn ${p.web && p.lat != null ? 'wide' : ''}" type="button" data-cmp="${esc(p.id)}" aria-pressed="${on}">${on ? icon('check') + 'Comparing' : icon('plus') + 'Add to compare'}</button>
      </div>
      <section class="sec"><h3>Monthly fee by age</h3>${tiers}</section>
      ${kv.length ? `<section class="sec"><h3>Good to know</h3><div class="kv">${kv.map(([i, k, v]) => `<div>${icon(i)}<span><b>${k}</b>${esc(v)}</span></div>`).join('')}</div></section>` : ''}
      ${p.note ? `<section class="sec"><h3>Note</h3><p class="where">${esc(p.note)}</p></section>` : ''}
      <section class="sec"><h3>Ask before you join</h3><ul class="ask"><li>Is it month to month, or is there a minimum term?</li><li>Which labs, tests and generic drugs are included?</li><li>Can you help me find cash prices for imaging and specialists?</li><li>How fast can I get a same-day visit?</li></ul></section>
      <section class="sec"><h3>Something wrong here?</h3><div id="repBox"><button class="btn" type="button" id="repOpen">${icon('flag')}Report outdated info</button></div>
        <p class="src">${p.status === 'open' ? `Listed as open on Google Maps, checked ${esc(p.statusChecked)}. ` : ''}Prices from ${esc(p.src)}, checked ${esc(p.checked || '')}. Not confirmed with the practice.</p></section>
    </div>`;
  $('drawer').hidden = false;
  $('drawer').scrollTop = 0;
  $('app').classList.add('sheet');
  $('drawer').querySelector('.back').focus({ preventScroll: true });
}
function closeDetail() {
  if (!detail) return;
  const id = detail; detail = null;
  refreshPin(id);
  $('drawer').hidden = true;
  $('app').classList.remove('sheet');
  document.querySelector(`.item[data-id="${CSS.escape(id)}"]`)?.focus({ preventScroll: false });
}

/* ---------- compare ---------- */
function toggleCmp(id) {
  if (S.cmp.includes(id)) S.cmp = S.cmp.filter(x => x !== id);
  else { if (S.cmp.length >= 3) { toast('You can compare up to 3. Remove one first.'); return; } S.cmp.push(id); }
  save(); renderList(); renderTray();
  if (detail === id) openDetail(id, true);
}
function renderTray() {
  const ps = S.cmp.map(id => P.find(p => p.id === id)).filter(Boolean);
  $('tray').hidden = !ps.length;
  $('trayBtn').hidden = ps.length < 2;
  $('trayN').textContent = ps.length;
  $('tray').innerHTML = ps.length ? `<div class="chips">${ps.map(p => `<button class="chip" type="button" data-uncmp="${esc(p.id)}" aria-label="Remove ${esc(p.name)}">${esc(p.name)}${icon('x')}</button>`).join('')}</div><button class="go" type="button" id="cmpGo" ${ps.length < 2 ? 'disabled' : ''}>${ps.length < 2 ? 'Add one more' : 'Compare ' + ps.length}</button>` : '';
}
function openCompare() {
  const ps = S.cmp.map(id => P.find(p => p.id === id)).filter(Boolean).map(enrich);
  if (ps.length < 2) return;
  const lo = f => { const v = ps.map(f).filter(x => typeof x === 'number'); return v.length > 1 ? Math.min(...v) : null; };
  const mF = lo(p => p.f), mY = lo(p => p.start == null ? null : p.yr), mS = lo(p => p.start), mD = lo(p => p.d);
  const R = [
    [`Monthly at ${S.age}`, p => [typeof p.f === 'number' ? '$' + p.f : p.f === 'na' ? 'Doesn’t see your age' : 'Call', p.f === mF, true]],
    ['First year', p => [p.yr == null ? '—' : money(p.yr) + (p.start == null ? '<small style="font-size:13px;font-weight:500"> + joining fee</small>' : ''), p.start != null && p.yr === mY, true]],
    ['Joining fee', p => [p.start == null ? 'Not posted' : p.start ? money(p.start) : '$0', p.start === mS]],
    ['Distance', p => [p.d == null ? 'Virtual' : p.d.toFixed(1) + ' mi', p.d === mD]],
    ['New patients', p => [p.acc === true ? 'Taking new patients' : p.acc === false ? 'Not taking' : 'Call to check']],
    ['Hours', p => [esc(p.hours)]],
    ['Reach your doctor', p => [esc(p.talk)]],
    ['Discounted', p => [esc(p.disc)]],
    ['Family pricing', p => [esc(p.family)]],
    ['Phone', p => [p.phone ? `<a href="tel:${esc(p.phone.replace(/\D/g, ''))}">${esc(p.phone)}</a>` : 'Not listed']]
  ];
  $('cmpBody').innerHTML = `<table class="ctab"><thead><tr><th></th>${ps.map(p => `<th>${esc(p.name)}<small>${esc(p.city)}</small></th>`).join('')}</tr></thead><tbody>${R.map(([l, f]) => `<tr><th scope="row">${l}</th>${ps.map(p => { const [v, best, big] = f(p); return `<td class="${big ? 'big' : ''}${best ? ' best' : ''}">${v}</td>`; }).join('')}</tr>`).join('')}</tbody></table>`;
  $('cmpDlg').showModal();
}

/* ---------- pills + popovers ---------- */
function renderPills() {
  $('pDist').textContent = `Within ${S.rad} mi`;
  $('pPrice').textContent = S.max >= 150 ? 'Any price' : `Up to $${S.max}/mo`;
  $('pSort').textContent = SORTS[S.sort];
  $('pAcc').setAttribute('aria-pressed', S.acc);
  $('pUnk').setAttribute('aria-pressed', S.unk);
  document.querySelectorAll('.seg [data-mode]').forEach(b => b.setAttribute('aria-checked', b.dataset.mode === S.mode));
  if (document.activeElement !== $('zip')) $('zip').value = S.label === 'your location' ? '' : S.zip;
  $('zip').placeholder = S.label === 'your location' ? 'Your location' : 'ZIP code';
  if (document.activeElement !== $('age')) $('age').value = S.age;
}
let popFor = null;
function openPop(btn) {
  const kind = btn.dataset.pop;
  if (popFor === btn) { closePop(); return; }
  closePop();
  popFor = btn; btn.setAttribute('aria-expanded', 'true');
  const pop = $('pop');
  if (kind === 'dist') pop.innerHTML = `<h3>Distance from ${esc(S.label)}</h3><div class="opts" role="radiogroup">${DISTS.map(d => `<button class="opt" type="button" role="radio" data-set="rad" data-val="${d}" aria-checked="${S.rad === d}">Within ${d} miles${icon('check')}</button>`).join('')}</div>`;
  if (kind === 'sort') pop.innerHTML = `<h3>Sort results</h3><div class="opts" role="radiogroup">${Object.entries(SORTS).map(([k, v]) => `<button class="opt" type="button" role="radio" data-set="sort" data-val="${k}" aria-checked="${S.sort === k}">${v}${icon('check')}</button>`).join('')}</div>`;
  if (kind === 'price') {
    const fees = P.map(enrich).filter(p => typeof p.f === 'number' && (p.d == null || p.d <= S.rad)).map(p => p.f);
    const bins = []; for (let v = 30; v < 150; v += 10) bins.push([v, fees.filter(f => f >= v && f < v + 10).length]);
    const top = Math.max(1, ...bins.map(b => b[1]));
    pop.innerHTML = `<h3>Monthly fee at age ${S.age}</h3><div class="range">
      <output id="maxOut">${S.max >= 150 ? 'Any price' : '$' + S.max + ' <small>or less</small>'}</output>
      <div class="hist" aria-hidden="true">${bins.map(([v, c]) => `<i class="${v < S.max ? 'in' : ''}" style="height:${8 + c / top * 32}px"></i>`).join('')}</div>
      <input type="range" id="maxIn" min="30" max="150" step="5" value="${S.max}" aria-label="Maximum monthly fee">
      <div class="ends"><span>$30</span><span>$150+</span></div></div>`;
    $('maxIn').addEventListener('input', e => {
      S.max = +e.target.value;
      $('maxOut').innerHTML = S.max >= 150 ? 'Any price' : '$' + S.max + ' <small>or less</small>';
      pop.querySelectorAll('.hist i').forEach((el, i) => el.classList.toggle('in', bins[i][0] < S.max));
      update();
    });
  }
  pop.hidden = false;
  const r = btn.getBoundingClientRect(), w = pop.offsetWidth;
  pop.style.top = (r.bottom + 8) + 'px';
  pop.style.left = Math.max(12, Math.min(r.left, innerWidth - w - 12)) + 'px';
  pop.querySelector('[aria-checked=true],input')?.focus();
}
function closePop() {
  if (!popFor) return;
  popFor.setAttribute('aria-expanded', 'false');
  $('pop').hidden = true; popFor = null;
}

/* ---------- location ---------- */
let zipTimer;
async function setZip(zip) {
  if (ZIPS[zip]) { Object.assign(S, { zip, origin: ZIPS[zip], label: zip }); fit = true; update(); return; }
  try {
    const r = await fetch('https://nominatim.openstreetmap.org/search?format=json&limit=1&country=us&postalcode=' + encodeURIComponent(zip));
    const j = await r.json();
    if (!j.length) throw 0;
    Object.assign(S, { zip, origin: [+j[0].lat, +j[0].lon], label: zip }); fit = true; update();
  } catch (e) { toast(`We couldn’t find ZIP ${zip}. Check it and try again.`); }
}
function locate() {
  if (!navigator.geolocation) { toast('Your browser can’t share your location. Enter a ZIP code instead.'); return; }
  $('loc').classList.add('busy');
  navigator.geolocation.getCurrentPosition(
    pos => { $('loc').classList.remove('busy'); Object.assign(S, { origin: [pos.coords.latitude, pos.coords.longitude], label: 'your location' }); fit = true; update(); },
    () => { $('loc').classList.remove('busy'); toast('Location is off. Enter a ZIP code instead.'); },
    { timeout: 10000 }
  );
}

/* ---------- misc ---------- */
let toastT;
function toast(msg) { const t = $('toast'); t.textContent = msg; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => t.hidden = true, 2800); }
function update() {
  compute(); save(); renderPills(); renderList(); drawMap(); renderTray();
  if (detail && !rows.some(r => r.id === detail)) closeDetail();
}
function setView(v) {
  $('app').classList.toggle('map', v === 'map');
  $('viewTog').innerHTML = v === 'map' ? icon('list') + '<span>List</span>' : icon('map') + '<span>Map</span>';
  if (v === 'map') setTimeout(() => map.invalidateSize(), 50);
}

/* ---------- events ---------- */
$('search').addEventListener('submit', e => e.preventDefault());
$('zip').addEventListener('input', e => {
  const z = e.target.value.replace(/\D/g, '').slice(0, 5); e.target.value = z;
  clearTimeout(zipTimer);
  if (z.length === 5) zipTimer = setTimeout(() => setZip(z), 450);
});
$('age').addEventListener('input', e => { const a = parseInt(e.target.value, 10); if (!isNaN(a) && a >= 0 && a <= 110) { S.age = a; update(); if (detail) openDetail(detail, true); } });
$('loc').addEventListener('click', locate);
$('pAcc').addEventListener('click', () => { S.acc = !S.acc; update(); });
$('pUnk').addEventListener('click', () => { S.unk = !S.unk; update(); });
document.querySelectorAll('.seg [data-mode]').forEach(b => b.addEventListener('click', () => { S.mode = b.dataset.mode; fit = true; update(); }));
document.querySelectorAll('[data-pop]').forEach(b => b.addEventListener('click', e => { e.stopPropagation(); openPop(b); }));
$('pop').addEventListener('click', e => {
  e.stopPropagation();
  const o = e.target.closest('[data-set]'); if (!o) return;
  S[o.dataset.set] = o.dataset.set === 'rad' ? +o.dataset.val : o.dataset.val;
  if (o.dataset.set === 'rad') fit = true;
  closePop(); update();
});
document.addEventListener('click', e => { if (popFor && !e.target.closest('#pop')) closePop(); });
addEventListener('resize', closePop);
$('list').addEventListener('click', e => {
  const c = e.target.closest('[data-cmp]'); if (c) { e.stopPropagation(); toggleCmp(c.dataset.cmp); return; }
  if (e.target.closest('#reset')) { Object.assign(S, { rad: 50, max: 150, acc: false, unk: true, mode: 'all' }); fit = true; update(); return; }
  const it = e.target.closest('.item'); if (it) openDetail(it.dataset.id);
});
$('list').addEventListener('keydown', e => { const it = e.target.closest('.item'); if (it && e.target === it && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); openDetail(it.dataset.id); } });
$('list').addEventListener('mouseover', e => { const it = e.target.closest('.item'); if (it && it.dataset.id !== hot) setHot(it.dataset.id, 'list'); });
$('list').addEventListener('mouseleave', () => setHot(null, 'list'));
$('drawer').addEventListener('click', e => {
  if (e.target.closest('[data-close-detail]')) { closeDetail(); return; }
  const c = e.target.closest('[data-cmp]'); if (c) { toggleCmp(c.dataset.cmp); return; }
  if (e.target.closest('#repOpen')) {
    $('repBox').innerHTML = `<form class="report" id="repForm"><label for="repWhy">What’s out of date?</label><select id="repWhy"><option>The price changed</option><option>They’re not taking new patients</option><option>They moved or closed</option><option>The phone or address is wrong</option><option>Something else</option></select><input id="repNote" placeholder="Details (optional)"><button class="btn dark" type="submit">Send report</button></form>`;
    $('repWhy').focus();
  }
});
$('drawer').addEventListener('submit', e => {
  e.preventDefault();
  // Connect this to a form service or your own API to collect reports.
  $('repBox').innerHTML = '<p class="where">Thanks. Your report is saved in this browser only until reporting is connected.</p>';
  toast('Report noted');
});
$('tray').addEventListener('click', e => {
  const x = e.target.closest('[data-uncmp]'); if (x) { toggleCmp(x.dataset.uncmp); return; }
  if (e.target.closest('#cmpGo')) openCompare();
});
$('trayBtn').addEventListener('click', openCompare);
$('cmpDlg').addEventListener('click', e => { if (e.target === $('cmpDlg') || e.target.closest('[data-close]')) $('cmpDlg').close(); });
$('viewTog').addEventListener('click', () => setView($('app').classList.contains('map') ? 'list' : 'map'));
document.addEventListener('keydown', e => {
  if (e.key !== 'Escape') return;
  if (popFor) { const b = popFor; closePop(); b.focus(); }
  else if (detail && !$('cmpDlg').open) closeDetail();
});

/* ---------- start ---------- */
renderPills();
$('list').innerHTML = '<li class="skel"></li><li class="skel"></li><li class="skel"></li>';
fetch('data/practices.json')
  .then(r => { if (!r.ok) throw new Error(r.status); return r.json(); })
  .then(d => { P = d; S.cmp = S.cmp.filter(id => P.some(p => p.id === id)); update(); })
  .catch(() => {
    $('count').textContent = 'Practices didn’t load';
    $('list').innerHTML = '<li class="empty"><h2>Run it from a server</h2><p>Opening index.html straight from your files blocks the data. Run <b>python3 -m http.server</b> in this folder, then open localhost:8000.</p></li>';
  });
})();
