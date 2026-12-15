import { EVENT_TYPES, recordEvents, visitorOf, type EventType } from '@/lib/leads';

// Counts listing views and taps on Call, Website, Directions and the booking link, for the practices' monthly reports.
// Accepts JSON or a sendBeacon body.
export async function POST(req: Request) {
  let body: unknown;
  try { body = JSON.parse(await req.text()); } catch { return new Response(null, { status: 204 }); }
  const list = Array.isArray((body as { events?: unknown }).events) ? (body as { events: unknown[] }).events : [];
  const events = list
    .map(e => e as { type?: string; practiceId?: string })
    .filter((e): e is { type: EventType; practiceId: string } => EVENT_TYPES.includes(e.type as EventType) && typeof e.practiceId === 'string' && e.practiceId.length < 120);
  const { visitor, bot } = visitorOf(req);
  await recordEvents(events, visitor, bot);
  return new Response(null, { status: 204 });
}
