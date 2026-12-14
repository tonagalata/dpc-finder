/** US states (plus DC) and the URL slugs used by the location pages: /direct-primary-care/texas/austin */
export const STATES: Record<string, string> = {
  AL: 'Alabama', AK: 'Alaska', AZ: 'Arizona', AR: 'Arkansas', CA: 'California', CO: 'Colorado', CT: 'Connecticut',
  DE: 'Delaware', DC: 'District of Columbia', FL: 'Florida', GA: 'Georgia', HI: 'Hawaii', ID: 'Idaho', IL: 'Illinois',
  IN: 'Indiana', IA: 'Iowa', KS: 'Kansas', KY: 'Kentucky', LA: 'Louisiana', ME: 'Maine', MD: 'Maryland',
  MA: 'Massachusetts', MI: 'Michigan', MN: 'Minnesota', MS: 'Mississippi', MO: 'Missouri', MT: 'Montana',
  NE: 'Nebraska', NV: 'Nevada', NH: 'New Hampshire', NJ: 'New Jersey', NM: 'New Mexico', NY: 'New York',
  NC: 'North Carolina', ND: 'North Dakota', OH: 'Ohio', OK: 'Oklahoma', OR: 'Oregon', PA: 'Pennsylvania',
  RI: 'Rhode Island', SC: 'South Carolina', SD: 'South Dakota', TN: 'Tennessee', TX: 'Texas', UT: 'Utah',
  VT: 'Vermont', VA: 'Virginia', WA: 'Washington', WV: 'West Virginia', WI: 'Wisconsin', WY: 'Wyoming'
};

export const slugify = (s: string) =>
  s.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

export const stateName = (code: string | null | undefined) => (code && STATES[code.toUpperCase()]) || null;
export const stateSlug = (code: string) => slugify(STATES[code.toUpperCase()] ?? code);
export function stateFromSlug(slug: string): string | null {
  for (const code of Object.keys(STATES)) if (stateSlug(code) === slug) return code;
  return null;
}

const titleCase = (s: string) => s.toLowerCase().replace(/(^|[\s\-'.])([a-z])/g, (_, a, b) => a + b.toUpperCase());
/** The best way to write a city whose listings spell it differently ("AUSTIN", "Austin"): the most common
 *  mixed-case spelling, else title case. */
export function niceCity(variants: string[]): string {
  const counts = new Map<string, number>();
  for (const v of variants.map(v => v.trim()).filter(Boolean)) counts.set(v, (counts.get(v) ?? 0) + 1);
  const ranked = [...counts.entries()].sort((a, b) => b[1] - a[1]).map(e => e[0]);
  const mixed = ranked.find(v => v !== v.toUpperCase() && v !== v.toLowerCase());
  return mixed ?? titleCase(ranked[0] ?? '');
}

/** A city gets its own page once it has this many in-person practices. */
export const CITY_MIN = 3;

export const statePath = (code: string) => `/direct-primary-care/${stateSlug(code)}`;
export const cityPath = (code: string, city: string) => `${statePath(code)}/${slugify(city)}`;
