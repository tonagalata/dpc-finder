(() => {
'use strict';

// A few known ZIP centers so common searches work instantly; any other US ZIP is looked up with OpenStreetMap Nominatim.
const ZIPS = {'27502':[35.72,-78.88],'27513':[35.80,-78.80],'27519':[35.81,-78.88],'27539':[35.67,-78.80],'27545':[35.79,-78.48],'27560':[35.86,-78.83],'27571':[35.92,-78.46],'27587':[35.98,-78.53],'27596':[36.02,-78.47],'27601':[35.77,-78.64],'27603':[35.71,-78.66],'27604':[35.82,-78.58],'27606':[35.76,-78.71],'27607':[35.80,-78.69],'27608':[35.81,-78.65],'27609':[35.84,-78.63],'27610':[35.75,-78.57],'27612':[35.85,-78.70],'27613':[35.92,-78.71],'27614':[35.94,-78.62],'27615':[35.89,-78.63],'27616':[35.87,-78.54],'27617':[35.91,-78.77],'27701':[36.00,-78.90],'27703':[35.96,-78.81],'27704':[36.04,-78.86],'27705':[36.02,-78.95],'27707':[35.96,-78.95],'27713':[35.91,-78.92],'27514':[35.93,-79.04],'27529':[35.65,-78.68]};
const STORE = 'dpc-finder-v1';

const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money = n => '$' + n.toLocaleString('en-US');
const miles = (a, b) => { const r = x => x * Math.PI / 180, dl = r(b[0]-a[0]), dg = r(b[1]-a[1]); const h = Math.sin(dl/2)**2 + Math.cos(r(a[0]))*Math.cos(r(b[0]))*Math.sin(dg/2)**2; return 3958.8 * 2 * Math.asin(Math.sqrt(h)); };
const feeFor = (p, age) => { if (!p.tiers) return null; const t = p.tiers.find(t => age >= t[0] && age <= t[1]); return t ? t[2] : 'na'; };
const tiersText = p => p.tiers ? p.tiers.map(t => (t[0] === 0 && t[1] >= 99 ? 'Any age' : t[1] >= 99 ? t[0] + '+' : t[0] + '–' + t[1]) + ': $' + t[2]).join(' · ') : 'Not posted';

let P = [], rows = [], origin = ZIPS['27609'], originLabel = '27609', sel = null, open = null, cmp = [], hidden = 0, reports = 0, fit = true;

// ---------- saved inputs ----------
try {
  const s = JSON.parse(localStorage.getItem(STORE) || '{}');
  for (const k of ['zip','age','rad','max','mode','sort']) if (s[k] != null) $(k).value = s[k];
  for (const k of ['acc','unk']) if (s[k] != null) $(k).checked = s[k];
  if (Array.isArray(s.cmp)) cmp = s.cmp.slice(0, 3);
  if (Array.isArray(s.origin)) { origin = s.origin; originLabel = s.originLabel || $('zip').value; }
} catch (e) {}
function save() {
  try { localStorage.setItem(STORE, JSON.stringify({zip:$('zip').value, age:$('age').value, rad:$('rad').value, max:$('max').value, mode:$('mode').value, sort:$('sort').value, acc:$('acc').checked, unk:$('unk').checked, cmp, origin, originLabel})); } catch (e) {}
}

// ---------- map ----------
const map = L.map('map', { scrollWheelZoom: false }).setView(origin, 10);
L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
  maxZoom: 19,
  attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
}).addTo(map);
map.on('click', () => map.scrollWheelZoom.enable());
const layer = L.layerGroup().addTo(map);
const markers = {};

function drawMap() {
  layer.clearLayers();
  for (const k in markers) delete markers[k];
  const r = +$('rad').value * 1609.34;
  const ring = L.circle(origin, { radius: r, color: '#ff6b4a', weight: 1.5, dashArray: '6 5', fillOpacity: 0.05 }).addTo(layer);
  L.marker(origin, { icon: L.divIcon({ className: '', html: '<div class="you"></div>', iconSize: [18, 18], iconAnchor: [9, 9] }), title: 'You' })
    .bindTooltip('You (' + esc(originLabel) + ')').addTo(layer);
  rows.forEach((p, i) => {
    if (p.lat == null) return;
    const cls = 'pin' + (p.id === sel ? ' on' : p.acc === false ? ' no' : '');
    const m = L.marker([p.lat, p.lng], {
      icon: L.divIcon({ className: '', html: `<div class="${cls}"><span></span><b>${i + 1}</b></div>`, iconSize: [30, 38], iconAnchor: [15, 38], popupAnchor: [0, -34] }),
      title: p.name, keyboard: true, zIndexOffset: p.id === sel ? 1000 : 0
    }).addTo(layer);
    const price = typeof p.f === 'number' ? '$' + p.f + '/mo' : 'Call for price';
    m.bindPopup(`<b>${esc(p.name)}</b><br>${esc(price)} · ${p.d.toFixed(1)} mi${p.phone ? '<br>' + esc(p.phone) : ''}`);
    m.on('click', () => pick(p.id, true, false));
    markers[p.id] = m;
  });
  if (fit) {
    const pts = rows.filter(p => p.lat != null).map(p => [p.lat, p.lng]);
    const bounds = pts.length ? L.latLngBounds([origin, ...pts]) : ring.getBounds();
    map.fitBounds(bounds, { padding: [40, 40], maxZoom: 13 });
    fit = false;
  }
}

// ---------- data ----------
function enrich(p) {
  const f = feeFor(p, age());
  return { ...p, f, d: p.lat == null ? null : miles(origin, [p.lat, p.lng]), yr: typeof f === 'number' ? f * 12 + (p.start || 0) : null };
}
function age() { const a = parseInt($('age').value, 10); return isNaN(a) ? 40 : Math.max(0, Math.min(110, a)); }

function run() {
  const r = +$('rad').value, max = +$('max').value, mode = $('mode').value, acc = $('acc').checked, unk = $('unk').checked;
  $('maxv').textContent = '$' + max;
  hidden = 0;
  rows = P.map(enrich).filter(p => {
    if (mode !== 'all' && p.mode !== mode) return false;
    if (acc && p.acc !== true) return false;
    if (p.d != null && p.d > r) return false;
    if (p.f === 'na') { hidden++; return false; }
    if (p.f == null ? !unk : p.f > max) return false;
    return true;
  });
  const s = $('sort').value, key = p => s === 'price' ? (p.f ?? 1e4) : s === 'year' ? (p.yr ?? 1e6) : (p.d ?? 999);
  rows.sort((a, b) => key(a) - key(b) || ((a.d ?? 999) - (b.d ?? 999)));
  if (sel && !rows.some(p => p.id === sel)) sel = null;
  save(); list(); drawMap(); compare();
}

// ---------- list ----------
function chip(p) {
  return p.acc === true ? '<span class="chip yes">Accepting new patients</span>' : p.acc === false ? '<span class="chip no">Not accepting new patients</span>' : '<span class="chip">Availability unknown</span>';
}
function list() {
  $('count').textContent = rows.length + (rows.length === 1 ? ' practice' : ' practices') + ' near ' + originLabel;
  $('sub').textContent = 'Prices shown for age ' + age() + '.' + (hidden ? ' ' + hidden + (hidden === 1 ? ' practice doesn’t' : ' practices don’t') + ' see patients your age.' : '');
  if (!rows.length) { $('list').innerHTML = '<div class="empty">No practices match. Try a larger distance, a higher price limit, or include practices that don’t post prices.</div>'; return; }
  $('list').innerHTML = rows.map((p, i) => {
    const id = esc(p.id), on = cmp.includes(p.id), num = typeof p.f === 'number';
    const dir = 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(p.name + ' ' + p.addr);
    return `<article class="card${p.id === sel ? ' on' : ''}" data-id="${id}" id="c-${id}">
  <div class="top"><span class="num">${i + 1}</span><div class="nm"><h3>${esc(p.name)}</h3><div class="meta">${p.d == null ? 'Virtual' : p.d.toFixed(1) + ' mi'} · ${esc(p.city)}</div></div>
  <div class="fee">${num ? '$' + p.f : 'Call'}<small>${num ? 'per month' : 'for price'}</small></div></div>
  <div class="row">${chip(p)}${num && p.f <= 150 ? '<span class="chip">HSA-payable</span>' : ''}${p.mode === 'virtual' ? '<span class="chip">Virtual</span>' : ''}</div>
  <div class="facts"><div>One-time fee<b>${p.start == null ? 'Not posted' : p.start === 0 ? '$0' : money(p.start)}</b></div><div>First year<b>${p.yr == null ? '—' : money(p.yr)}</b></div><div>Hours<b class="sm">${esc(p.hours)}</b></div></div>
  <div class="acts">${p.phone ? `<a class="btn pri" href="tel:${esc(p.phone.replace(/\D/g, ''))}">Call ${esc(p.phone)}</a>` : ''}${p.web ? `<a class="btn" href="${esc(p.web)}" target="_blank" rel="noopener">Website</a>` : ''}${p.lat != null ? `<a class="btn" href="${esc(dir)}" target="_blank" rel="noopener">Directions</a>` : ''}<button type="button" class="btn${on ? ' sel' : ''}" data-cmp="${id}">${on ? 'Comparing ✓' : 'Compare'}</button></div>
  <details${p.id === open ? ' open' : ''}><summary>All details</summary>
  <dl><dt>Address</dt><dd>${esc(p.addr)}</dd><dt>Prices by age</dt><dd>${esc(tiersText(p))}</dd><dt>Family pricing</dt><dd>${esc(p.family)}</dd><dt>One-time fees</dt><dd>${esc(p.startText)}</dd><dt>Other fees</dt><dd>${esc(p.other)}</dd><dt>Ages seen</dt><dd>${esc(p.ages)}</dd><dt>Reach your doctor</dt><dd>${esc(p.talk)}</dd><dt>Discounted</dt><dd>${esc(p.disc)}</dd><dt>Doctor</dt><dd>${esc(p.doc)}${p.since ? ' · open since ' + esc(p.since) : ''}</dd><dt>Minimum term</dt><dd>Not posted: ask before joining</dd>${p.note ? `<dt>Note</dt><dd>${esc(p.note)}</dd>` : ''}<dt>Source</dt><dd>${esc(p.src)}, checked ${esc(p.checked || '')}</dd></dl>
  <button class="btn" type="button" data-rep="${id}">Report outdated info</button><div id="r-${id}"></div></details></article>`;
  }).join('');
}

// ---------- compare ----------
function compare() {
  const ps = cmp.map(id => P.find(p => p.id === id)).filter(Boolean).map(enrich);
  $('cmpb').hidden = !ps.length;
  if (!ps.length) { $('cmp').innerHTML = ''; return; }
  const lo = f => { const v = ps.map(f).filter(x => typeof x === 'number'); return v.length > 1 ? Math.min(...v) : null; };
  const mF = lo(p => p.f), mY = lo(p => p.yr), mS = lo(p => p.start);
  const cell = (v, best, label) => `<td data-l="${esc(label)}"${best ? ' class="best"' : ''}>${v}</td>`;
  const R = [
    ['Monthly (age ' + age() + ')', p => [typeof p.f === 'number' ? '$' + p.f : p.f === 'na' ? 'Doesn’t see your age' : 'Call', p.f === mF]],
    ['One-time fee', p => [p.start == null ? 'Not posted' : money(p.start), p.start === mS]],
    ['First-year cost', p => [p.yr == null ? '—' : money(p.yr), p.yr === mY]],
    ['Distance', p => [p.d == null ? 'Virtual' : p.d.toFixed(1) + ' mi']],
    ['New patients', p => [p.acc === true ? 'Yes' : p.acc === false ? 'No' : 'Unknown']],
    ['Hours', p => [esc(p.hours)]],
    ['Reach your doctor', p => [esc(p.talk)]],
    ['Discounted', p => [esc(p.disc)]],
    ['Family pricing', p => [esc(p.family)]],
    ['Phone', p => [p.phone ? esc(p.phone) : 'Not listed']]
  ];
  $('cmp').innerHTML = `<table class="stack"><thead><tr><th></th>${ps.map(p => `<th>${esc(p.name)}</th>`).join('')}</tr></thead><tbody>${R.map(([l, f]) => `<tr><th scope="row">${l}</th>${ps.map((p, i) => { const [v, b] = f(p); return cell(v, b, ps[i].name); }).join('')}</tr>`).join('')}</tbody></table><p style="margin-top:12px"><button type="button" class="btn" id="clr">Clear comparison</button></p>`;
}

// ---------- location ----------
let zipTimer = null;
async function setZip(zip) {
  if (ZIPS[zip]) { origin = ZIPS[zip]; originLabel = zip; $('msg').textContent = ''; fit = true; run(); return; }
  $('msg').textContent = 'Looking up ' + zip + '…';
  try {
    const res = await fetch('https://nominatim.openstreetmap.org/search?format=json&limit=1&country=us&postalcode=' + encodeURIComponent(zip));
    const j = await res.json();
    if (!j.length) throw new Error('none');
    origin = [+j[0].lat, +j[0].lon]; originLabel = zip; $('msg').textContent = ''; fit = true; run();
  } catch (e) {
    $('msg').textContent = 'Couldn’t find ZIP ' + zip + '. Still showing results near ' + originLabel + '.';
  }
}
$('zip').addEventListener('input', () => {
  const z = $('zip').value.trim();
  clearTimeout(zipTimer);
  if (/^\d{5}$/.test(z)) zipTimer = setTimeout(() => setZip(z), 600);
});
$('loc').addEventListener('click', () => {
  if (!navigator.geolocation) { $('msg').textContent = 'Your browser can’t share your location.'; return; }
  $('msg').textContent = 'Finding your location…';
  navigator.geolocation.getCurrentPosition(
    pos => { origin = [pos.coords.latitude, pos.coords.longitude]; originLabel = 'your location'; $('msg').textContent = ''; fit = true; run(); },
    () => { $('msg').textContent = 'Location not shared. Enter a ZIP code instead.'; },
    { timeout: 10000 }
  );
});

// ---------- events ----------
function pick(id, scroll, pan = true) {
  sel = id; open = id; list(); drawMap();
  const p = rows.find(r => r.id === id);
  if (pan && p && p.lat != null) map.panTo([p.lat, p.lng]);
  if (markers[id]) markers[id].openPopup();
  if (scroll) { const c = $('c-' + id); if (c) c.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); }
}
$('f').addEventListener('submit', e => e.preventDefault());
['age','max','mode','sort','acc','unk'].forEach(k => $(k).addEventListener('input', run));
$('rad').addEventListener('input', () => { fit = true; run(); });
$('cmpb').addEventListener('click', e => { if (e.target.id === 'clr') { cmp = []; save(); list(); compare(); } });
$('list').addEventListener('click', e => {
  const c1 = e.target.closest('[data-cmp]');
  if (c1) {
    const id = c1.dataset.cmp;
    if (cmp.includes(id)) cmp = cmp.filter(x => x !== id); else { if (cmp.length >= 3) cmp.shift(); cmp.push(id); }
    save(); list(); compare();
    if (cmp.includes(id)) $('cmpb').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    return;
  }
  const b = e.target.closest('[data-rep]');
  if (b) {
    const id = esc(b.dataset.rep);
    $('r-' + b.dataset.rep).innerHTML = `<form class="rep" data-f="${id}"><label for="why-${id}">What’s wrong?</label><select id="why-${id}"><option>Price changed</option><option>Not accepting new patients</option><option>Moved or closed</option><option>Wrong phone or address</option><option>Other</option></select><input id="note-${id}" type="text" placeholder="Details (optional)"><button class="btn pri" type="submit">Send report</button></form>`;
    return;
  }
  if (e.target.closest('details,a,form,button')) return;
  const c = e.target.closest('.card');
  if (c && c.dataset.id !== sel) pick(c.dataset.id, false);
});
$('list').addEventListener('submit', e => {
  e.preventDefault();
  const f = e.target.closest('[data-f]'); if (!f) return;
  reports++;
  // TODO: send to a real endpoint (e.g. a Google Form, Formspree or your own API).
  f.outerHTML = '<p class="rep">Thanks for the report. (Reports aren’t sent anywhere yet.)</p>';
  $('reps').textContent = 'Reports this visit: ' + reports + '.';
});
$('list').addEventListener('toggle', e => { const c = e.target.closest('.card'); if (c && e.target.open) open = c.dataset.id; }, true);

// ---------- start ----------
fetch('data/practices.json')
  .then(r => { if (!r.ok) throw new Error(r.status); return r.json(); })
  .then(data => { P = data; cmp = cmp.filter(id => P.some(p => p.id === id)); run(); })
  .catch(() => { $('count').textContent = 'Couldn’t load practices'; $('sub').textContent = 'If you opened index.html straight from disk, run a local server instead (see README).'; });
})();
