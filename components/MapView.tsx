'use client';
import { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import 'maplibre-gl/dist/maplibre-gl.css';
import { maplibreGL } from '@maplibre/maplibre-gl-leaflet';
import type { Map as GLMap } from 'maplibre-gl';
import type { Enriched } from '@/lib/format';

// The lower 48 fit on first load; panning is kept to the US (Alaska and Hawaii included).
const US_FIT = L.latLngBounds([24.4, -125], [49.4, -66.9]);
const US_LIMIT = L.latLngBounds([14, -179], [72, -50]);
export type Point = [id: string, lat: number, lng: number, name: string, city: string];
const ATTR = '<a href="https://openfreemap.org" target="_blank" rel="noopener">OpenFreeMap</a> &copy; <a href="https://www.openmaptiles.org/" target="_blank" rel="noopener">OpenMapTiles</a> Data from <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>';
const PALETTE = {
  light: { bg: '#F5F6FA', water: '#D3E2F6', green: '#E3EEE6', bldg: '#E8EAF1', road: '#FFFFFF', casing: '#DCDFEA', major: '#FBE0EA', majorCasing: '#F2C4D4', rail: '#D2D5E2', bound: '#C3C7DA', text: '#5A6080', place: '#2A2E52', halo: '#FFFFFF' },
  dark: { bg: '#0F1124', water: '#17213F', green: '#12252A', bldg: '#171B36', road: '#262B50', casing: '#0F1124', major: '#4A2141', majorCasing: '#2C1630', rail: '#262B50', bound: '#3A3F6E', text: '#9AA0C3', place: '#D8DBF0', halo: '#0F1124' }
};

function recolor(gl: GLMap, dark: boolean) {
  const C = PALETTE[dark ? 'dark' : 'light'];
  const style = gl.getStyle(); if (!style) return;
  for (const l of style.layers) {
    const sl = ('source-layer' in l ? l['source-layer'] : '') || '', id = l.id;
    const set = (k: string, v: unknown) => { try { gl.setPaintProperty(id, k, v); } catch { /* layer lacks property */ } };
    if (l.type === 'background') set('background-color', C.bg);
    else if (sl === 'water' && l.type === 'fill') { set('fill-color', C.water); set('fill-outline-color', C.water); }
    else if (sl === 'waterway' && l.type === 'line') set('line-color', C.water);
    else if ((sl === 'park' || sl === 'landcover') && l.type === 'fill') { set('fill-color', C.green); set('fill-opacity', 1); }
    else if (sl === 'landuse' && l.type === 'fill') set('fill-color', C.bg);
    else if (sl === 'building' && (l.type === 'fill' || l.type === 'fill-extrusion')) { set(l.type === 'fill' ? 'fill-color' : 'fill-extrusion-color', C.bldg); if (l.type === 'fill') set('fill-outline-color', C.bldg); }
    else if (sl === 'transportation' && l.type === 'line') {
      const major = /motorway|trunk|primary/.test(id), casing = /casing|outline/.test(id);
      set('line-color', /rail|transit/.test(id) ? C.rail : casing ? (major ? C.majorCasing : C.casing) : (major ? C.major : C.road));
    }
    else if (sl === 'aeroway' && l.type === 'fill') set('fill-color', C.bldg);
    else if (sl === 'boundary' && l.type === 'line') set('line-color', C.bound);
    else if (l.type === 'symbol') {
      set('text-color', sl === 'place' ? C.place : C.text); set('text-halo-color', C.halo); set('text-halo-width', 1.4);
      if (sl === 'poi') { try { gl.setLayoutProperty(id, 'visibility', 'none'); } catch { /* ignore */ } }
    }
  }
}

const esc = (s: string) => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
function pinHtml(p: Enriched, cls: string, sp = false) {
  return `<div class="mk"><span class="tagpin ${cls}${sp ? ' sp' : ''}">${sp ? '<i aria-hidden="true">★</i>' : ''}${typeof p.f === 'number' ? '$' + p.f : 'Call'}</span></div>`;
}

type Props = {
  origin: [number, number] | null; rad: number; rows: Enriched[]; sponsoredIds: string[]; points: Point[];
  onDot: (p: Point) => void;
  selected: string | null; hot: string | null; fitKey: number; visible: boolean;
  onPick: (id: string) => void; onHot: (id: string | null) => void;
};

export default function MapView({ origin, rad, rows, sponsoredIds, points, onDot, selected, hot, fitKey, visible, onPick, onHot }: Props) {
  const el = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layer = useRef<L.LayerGroup | null>(null);
  const markers = useRef<Map<string, { m: L.Marker; p: Enriched }>>(new Map());
  const cb = useRef({ onPick, onHot, onDot }); cb.current = { onPick, onHot, onDot };
  const dots = useRef<L.LayerGroup | null>(null);
  const renderer = useRef<L.Canvas | null>(null);
  const lastFit = useRef(-1);
  const spRef = useRef(new Set<string>()); spRef.current = new Set(sponsoredIds);
  // On phones the map is hidden behind the list (zero size). Leaflet can't work out a zoom for a zero-size map and
  // fails with NaN coordinates, so a move asked for while hidden waits here until the map is shown.
  const pending = useRef<{ b: L.LatLngBoundsExpression; o: L.FitBoundsOptions } | null>(null);
  const fit = (map: L.Map, b: L.LatLngBoundsExpression, o: L.FitBoundsOptions & { duration?: number }) => {
    const { x, y } = map.getSize();
    if (!x || !y) { pending.current = { b, o: { padding: o.padding, maxZoom: o.maxZoom } }; return; }
    pending.current = null;
    map.flyToBounds(b, o);
  };

  // Create the map once.
  useEffect(() => {
    if (!el.current || mapRef.current) return;
    const map = L.map(el.current, { zoomControl: false, minZoom: 3, maxBounds: US_LIMIT, maxBoundsViscosity: 0.8, worldCopyJump: false });
    if (map.getSize().x && map.getSize().y) map.fitBounds(US_FIT); else { map.setView([39.5, -98.35], 4); pending.current = { b: US_FIT, o: {} }; }
    L.control.zoom({ position: 'bottomright' }).addTo(map);
    let fallback = false;
    const raster = () => {
      if (fallback) return; fallback = true;
      el.current?.classList.add('raster-map');
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' }).addTo(map);
    };
    try {
      const gl = maplibreGL({ style: 'https://tiles.openfreemap.org/styles/positron' }).addTo(map);
      map.attributionControl.addAttribution(ATTR);
      const glMap = gl.getMaplibreMap();
      glMap.on('style.load', () => recolor(glMap, false));
      glMap.on('error', (e: { error?: Error }) => { if (/style/i.test(String(e?.error?.message))) raster(); });
    } catch { raster(); }
    renderer.current = L.canvas({ padding: 0.3 });
    dots.current = L.layerGroup().addTo(map);
    layer.current = L.layerGroup().addTo(map);
    mapRef.current = map;
    // A new map starts on the US view, so the next draw must zoom again (React can remount in development).
    lastFit.current = -1;
    return () => { map.remove(); mapRef.current = null; };
  }, []);

  // Keep Leaflet's size right when the map panel is shown (phones toggle list/map).
  // Then center the search circle (or make the move that waited while it was hidden).
  // The US limit (maxBounds) is lifted meanwhile: a zoomed-out view resized from 0x0 can poke past it, and Leaflet's
  // animated pan back inside would land after this fit and shove the circle off by half the screen.
  const here = useRef({ origin, rad }); here.current = { origin, rad };
  const recenter = useRef(() => {});
  recenter.current = () => {
    const map = mapRef.current; if (!map) return;
    map.setMaxBounds(undefined as unknown as L.LatLngBoundsExpression);
    map.stop();
    map.invalidateSize({ animate: false });
    const { x, y } = map.getSize();
    if (x && y) {
      const { origin: o, rad: r } = here.current, want = pending.current;
      pending.current = null;
      if (o) map.fitBounds(L.latLng(o).toBounds(r * 2 * 1609.34), { padding: [24, 24], maxZoom: 13, animate: false });
      else if (want) map.fitBounds(want.b, { ...want.o, animate: false });
    }
    map.setMaxBounds(US_LIMIT);
  };
  useEffect(() => {
    if (!visible) return;
    const t = setTimeout(() => recenter.current(), 30);
    return () => clearTimeout(t);
  }, [visible]);
  // Rotating the phone (a width change) re-centers too. Height-only changes (the browser bar sliding) don't,
  // so the map doesn't jump while someone is panning it.
  useEffect(() => {
    const map = mapRef.current; if (!map) return;
    let t = 0;
    const onResize = (e: L.ResizeEvent) => {
      if (e.oldSize.x === e.newSize.x || !e.newSize.x || !e.newSize.y) return;
      clearTimeout(t); t = window.setTimeout(() => recenter.current(), 120);
    };
    map.on('resize', onResize);
    return () => { map.off('resize', onResize); clearTimeout(t); };
  }, []);

  // Draw origin, radius and pins.
  useEffect(() => {
    const map = mapRef.current, g = layer.current; if (!map || !g) return;
    g.clearLayers(); markers.current.clear();
    if (!origin) { if (lastFit.current !== fitKey) { fit(map, US_FIT, { duration: 0.8 }); lastFit.current = fitKey; } return; }
    const ring = L.circle(origin, { radius: rad * 1609.34, color: '#E0336F', weight: 1.5, opacity: .55, dashArray: '2 6', fillColor: '#E0336F', fillOpacity: .035, interactive: false }).addTo(g);
    L.marker(origin, { icon: L.divIcon({ className: '', html: '<div class="you"></div>', iconSize: undefined }), interactive: false, keyboard: false }).addTo(g);
    for (const p of rows) {
      if (p.lat == null || p.lng == null) continue;
      const m = L.marker([p.lat, p.lng], { icon: L.divIcon({ className: '', html: pinHtml(p, '', spRef.current.has(p.id)), iconSize: undefined }), title: spRef.current.has(p.id) ? `Sponsored: ${p.name}` : p.name, riseOnHover: true, zIndexOffset: spRef.current.has(p.id) ? 500 : 0 }).addTo(g);
      m.on('click', () => cb.current.onPick(p.id));
      m.on('mouseover', () => cb.current.onHot(p.id));
      m.on('mouseout', () => cb.current.onHot(null));
      markers.current.set(p.id, { m, p });
    }
    if (lastFit.current !== fitKey) {
      // Zoom in from the US view so the search radius fills the map.
      map.stop();
      fit(map, L.latLng(origin).toBounds(rad * 2 * 1609.34), { padding: [24, 24], maxZoom: 13, duration: matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 1.1 });
      lastFit.current = fitKey;
    }
  }, [origin, rad, rows, fitKey]);

  // Every practice in the country as a small dot (drawn on canvas so thousands stay fast).
  // Practices already shown as price pins are skipped.
  useEffect(() => {
    const g = dots.current, r = renderer.current; if (!g || !r) return;
    g.clearLayers();
    const pinned = new Set(rows.map(p => p.id));
    for (const pt of points) {
      if (pinned.has(pt[0])) continue;
      L.circleMarker([pt[1], pt[2]], { renderer: r, radius: 5, weight: 1.5, color: '#FFFFFF', fillColor: '#E0336F', fillOpacity: 0.9 })
        .bindTooltip(`${pt[3]}${pt[4] ? ', ' + pt[4] : ''}`, { direction: 'top', offset: [0, -4] })
        .on('click', () => cb.current.onDot(pt))
        .addTo(g);
    }
  }, [points, rows]);

  // Highlight selected / hovered pins without redrawing.
  useEffect(() => {
    markers.current.forEach(({ m, p }, id) => {
      const cls = id === selected ? 'on' : id === hot ? 'hot' : typeof p.f === 'number' ? '' : 'dim';
      const sp = spRef.current.has(id);
      m.setIcon(L.divIcon({ className: '', html: pinHtml(p, cls, sp), iconSize: undefined }));
      m.setZIndexOffset(id === selected ? 2000 : id === hot ? 1000 : sp ? 500 : 0);
    });
  }, [selected, hot, rows]);

  // Pan to a newly selected practice.
  useEffect(() => {
    const e = selected ? markers.current.get(selected) : null;
    if (e && mapRef.current && !mapRef.current.getBounds().pad(-0.1).contains(e.m.getLatLng())) mapRef.current.panTo(e.m.getLatLng());
  }, [selected]);

  return <div ref={el} id="map" role="region" aria-label="Map of practices" />;
}
