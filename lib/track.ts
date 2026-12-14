'use client';
export type TrackType = 'impression' | 'click' | 'call' | 'website' | 'directions';

/** Fire-and-forget event for sponsored listings; survives navigation (calls, outbound links). */
export function track(events: { type: TrackType; practiceId: string }[]) {
  if (!events.length || typeof window === 'undefined') return;
  const body = JSON.stringify({ events });
  try {
    if (navigator.sendBeacon && navigator.sendBeacon('/api/track', new Blob([body], { type: 'application/json' }))) return;
  } catch { /* fall through */ }
  fetch('/api/track', { method: 'POST', body, keepalive: true, headers: { 'Content-Type': 'application/json' } }).catch(() => {});
}
