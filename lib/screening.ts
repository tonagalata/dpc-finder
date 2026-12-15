/**
 * The questions a patient answers before a request goes to a practice, and how answers read back.
 * Shared by the request form, the API, the practice dashboard and the emails.
 */
export const KINDS = { call: 'Book a free intro call', info: 'Ask a question', waitlist: 'Join the waitlist', employer: 'Employer request' } as const;
export type LeadKind = keyof typeof KINDS;

export const HOUSEHOLD = { me: 'Just me', couple: 'Me and a partner', family: 'My family' } as const;
export const COVERAGE = {
  hsa: 'HSA, or a high-deductible plan with one', hdhp: 'High-deductible plan, no HSA', insured: 'Other insurance',
  medicare: 'Medicare', none: 'No insurance', unsure: 'Not sure'
} as const;
export const BUDGET = { u75: 'Under $75 a month', '75': '$75–$125 a month', '125': '$125–$200 a month', '200': 'Over $200 a month', unsure: 'Not sure yet' } as const;
export const TIMING = { now: 'This month', soon: 'In 1–3 months', later: 'Just researching' } as const;
export const TIMES = ['Weekday mornings', 'Weekday afternoons', 'Weekday evenings', 'Saturdays'] as const;

export const STATUSES = { new: 'New', contacted: 'Contacted', booked: 'Intro call booked', joined: 'Joined', closed: 'Not a fit', invalid: 'Spam or fake' } as const;
export type LeadStatus = keyof typeof STATUSES;

/* Employers (/employers) */
export const EMPLOYEES = { '1': '1–9', '10': '10–24', '25': '25–49', '50': '50–99', '100': '100 or more' } as const;
export const COVERED = { employees: 'Employees only', families: 'Employees and their families' } as const;
export const EMP_BUDGET = { u50: 'Under $50 per employee a month', '50': '$50–$100 per employee', '100': 'Over $100 per employee', unsure: 'Not sure yet' } as const;
export const EMP_TIMING = { now: 'Within a month', soon: 'In 1–3 months', renewal: 'At our next plan renewal', later: 'Just researching' } as const;
export const EMP_CURRENT = { group: 'A group health plan', ichra: 'An ICHRA or QSEHRA', none: 'No health benefits yet', other: 'Something else' } as const;

const pick = <T extends Record<string, string>>(m: T, v: string | null | undefined) => (v && v in m ? m[v as keyof T] : null);
export const label = { kind: (v?: string | null) => pick(KINDS, v), household: (v?: string | null) => pick(HOUSEHOLD, v), coverage: (v?: string | null) => pick(COVERAGE, v),
  budget: (v?: string | null) => pick(BUDGET, v), timing: (v?: string | null) => pick(TIMING, v), status: (v?: string | null) => pick(STATUSES, v) };
export const isKey = <T extends Record<string, string>>(m: T, v: unknown): v is keyof T => typeof v === 'string' && v in m;

export type Screened = {
  kind: string; household: string | null; people: number | null; age: number | null; zip: string | null; miles: number | null;
  coverage: string | null; budget: string | null; timing: string | null; quoted: number | null;
};

/** “Family of 4 · 6 mi away · Wants to start this month · Has an HSA · Saw $89/mo”: what a practice reads first. */
export function summary(l: Screened): string[] {
  const who = l.household === 'family' ? `Family of ${l.people && l.people > 1 ? l.people : 'several'}` : l.household === 'couple' ? 'Couple' : l.household === 'me' ? `One adult${l.age != null ? ` (${l.age})` : ''}` : null;
  const out = [who];
  if (l.household === 'family' && l.age != null) out.push(`Adult ${l.age}`);
  out.push(l.miles != null ? `${l.miles < 10 ? l.miles.toFixed(1) : Math.round(l.miles)} mi away` : l.zip ? `ZIP ${l.zip}` : null);
  out.push(l.timing === 'now' ? 'Wants to start this month' : l.timing === 'soon' ? 'Starting in 1–3 months' : l.timing === 'later' ? 'Researching' : null);
  out.push(l.coverage === 'hsa' ? 'Has an HSA' : l.coverage === 'hdhp' ? 'High-deductible plan' : l.coverage === 'medicare' ? 'On Medicare' : l.coverage === 'none' ? 'Uninsured' : l.coverage === 'insured' ? 'Has insurance' : null);
  out.push(l.budget && l.budget !== 'unsure' ? `Budget ${pick(BUDGET, l.budget)!.replace(' a month', '/mo')}` : null);
  out.push(l.quoted != null ? `Saw your $${l.quoted}/mo price` : null);
  return out.filter((x): x is string => !!x);
}

/** YouTube or Vimeo link → privacy-friendly embed URL, or null if it isn't one. */
export function videoEmbed(url: string | null | undefined): string | null {
  if (!url) return null;
  let u: URL;
  try { u = new URL(url); } catch { return null; }
  const host = u.hostname.replace(/^www\.|^m\./, '');
  let id: string | null = null;
  if (host === 'youtu.be') id = u.pathname.slice(1);
  else if (host === 'youtube.com' || host === 'youtube-nocookie.com') id = u.searchParams.get('v') || /^\/(?:embed|shorts|live)\/([\w-]+)/.exec(u.pathname)?.[1] || null;
  if (id && /^[\w-]{6,20}$/.test(id)) return `https://www.youtube-nocookie.com/embed/${id}`;
  if (host === 'vimeo.com' || host === 'player.vimeo.com') {
    const v = /(\d{6,12})/.exec(u.pathname)?.[1];
    if (v) return `https://player.vimeo.com/video/${v}?dnt=1`;
  }
  return null;
}
