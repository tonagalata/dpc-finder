export type Tier = [minAge: number, maxAge: number, price: number];

export type Practice = {
  id: string;
  name: string;
  city: string;
  state: string | null;
  zip: string | null;
  addr: string;
  lat: number | null;
  lng: number | null;
  phone: string | null;
  web: string | null;
  tiers: Tier[] | null;
  start: number | null;
  startText: string;
  other: string;
  family: string;
  acc: boolean | null;
  mode: 'in' | 'virtual';
  hours: string;
  doc: string;
  since: number | null;
  ages: string;
  talk: string;
  disc: string;
  note: string | null;
  src: string;
  checked: string | null;
  listing: 'full' | 'basic';
  status: 'open' | 'closed' | 'unverified';
  statusChecked: string | null;
  statusSrc: string | null;
  statusNote: string | null;
  /** Date the practice confirmed it runs this listing (a partner); shows a Verified badge. */
  verified: string | null;
  /** Extras a verified practice manages from its dashboard. */
  photos: string[] | null;
  video: string | null;
  services: string[] | null;
  prices: [item: string, price: string][] | null;
  booking: string | null;
  /** Google Maps place ID, for the link to its Google reviews and the live reviews on its page. */
  gplace: string | null;
};

/** 'feature' is a practice asking to become a partner (the name is from when partners paid to be featured). */
export type SubmissionKind = 'add' | 'update' | 'report' | 'feature';

export type SubmissionData = Partial<Record<
  'name' | 'street' | 'city' | 'state' | 'zip' | 'phone' | 'website' | 'fees' | 'joining_fee' |
  'accepting' | 'care_type' | 'hours' | 'family' | 'doctor' | 'details' | 'role' | 'reason' |
  'talk' | 'disc' | 'ages' | 'other' | 'evidence' | 'sources', string>>;

export type Submission = {
  id: number;
  kind: SubmissionKind;
  practiceId: string | null;
  data: SubmissionData;
  contact: string | null;
  status: 'pending' | 'approved' | 'rejected';
  result: string | null;
  createdAt: string;
  reviewedAt: string | null;
};
