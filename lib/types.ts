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
  /** Present when the listing is a live sponsored placement */
  sponsor?: { tagline: string | null; reach: number } | null;
};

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
