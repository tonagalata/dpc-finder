-- DPC Finder schema (Turso / libSQL / SQLite)
CREATE TABLE IF NOT EXISTS practices (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  city TEXT,
  state TEXT,
  zip TEXT,
  addr TEXT,
  lat REAL,
  lng REAL,
  phone TEXT,
  web TEXT,
  tiers TEXT,              -- JSON: [[minAge, maxAge, monthlyPrice], ...]
  start INTEGER,           -- one-time joining fee in dollars
  start_text TEXT,
  other TEXT,
  family TEXT,
  acc INTEGER,             -- 1 taking new patients, 0 not, NULL unknown
  mode TEXT NOT NULL DEFAULT 'in',   -- 'in' | 'virtual'
  hours TEXT,
  doc TEXT,
  since INTEGER,
  ages TEXT,
  talk TEXT,
  disc TEXT,
  note TEXT,
  src TEXT,
  checked TEXT,
  listing TEXT NOT NULL DEFAULT 'basic',  -- 'full' | 'basic'
  status TEXT NOT NULL DEFAULT 'unverified', -- 'open' | 'closed' | 'unverified'
  status_checked TEXT,
  status_src TEXT,
  status_note TEXT,
  npi TEXT,
  osm TEXT,
  taxonomy TEXT,
  confidence TEXT,
  -- Listing extras a partner practice manages from its dashboard. Imports and submissions never touch them.
  verified TEXT,           -- date the practice confirmed it runs this listing (shows a Verified badge)
  photos TEXT,             -- JSON: ["https://…", …]
  video TEXT,              -- YouTube or Vimeo link
  services TEXT,           -- JSON: ["Same-day visits", …]
  prices TEXT,             -- JSON: [["Lipid panel", "$8"], …]
  booking TEXT,            -- link to book an intro call (Calendly and the like)
  -- Google Maps place ID (npm run google:match). The only Google data we store: Google's terms allow keeping
  -- place IDs, but not ratings or reviews, so those are fetched live when a practice page shows them.
  gplace TEXT,             -- place ID, or '' when no confident match was found
  gplace_at TEXT,          -- when the match was last looked up
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS practices_geo ON practices (lat, lng);
CREATE INDEX IF NOT EXISTS practices_state ON practices (state);
CREATE INDEX IF NOT EXISTS practices_status ON practices (status);
CREATE UNIQUE INDEX IF NOT EXISTS practices_npi ON practices (npi) WHERE npi IS NOT NULL;

CREATE TABLE IF NOT EXISTS submissions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kind TEXT NOT NULL,          -- 'add' | 'update' | 'report'
  practice_id TEXT,
  data TEXT NOT NULL,          -- JSON of the submitted fields
  contact TEXT,                -- submitter email, never published
  status TEXT NOT NULL DEFAULT 'pending', -- 'pending' | 'approved' | 'rejected'
  result TEXT,
  ip_hash TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  reviewed_at TEXT
);
CREATE INDEX IF NOT EXISTS submissions_status ON submissions (status, created_at);
CREATE INDEX IF NOT EXISTS submissions_ip ON submissions (ip_hash, created_at);

-- ---------- Partner practices ----------
-- A partner account is a practice business that receives patient requests (leads) and pays per request.
-- It can manage one or more practice listings.
CREATE TABLE IF NOT EXISTS accounts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  contact_name TEXT,
  contact_email TEXT,
  contact_phone TEXT,
  status TEXT NOT NULL DEFAULT 'active',     -- 'active' | 'suspended' (requests go to the admin instead, nothing is billed)
  -- Prices are agreed with each partner offline and never shown on the site; invoices show one line a month.
  billing TEXT NOT NULL DEFAULT 'flat',      -- 'flat' (plan_cents a month) | 'request' (plan_cents plus each billable request)
  plan_cents INTEGER NOT NULL DEFAULT 0,     -- agreed monthly fee (flat), or an optional base fee (request)
  lead_cents INTEGER NOT NULL DEFAULT 0,     -- 'request' billing: each patient request (info or intro call; waitlist sign-ups are free)
  employer_lead_cents INTEGER NOT NULL DEFAULT 0, -- 'request' billing: each employer request sent to them
  notify INTEGER NOT NULL DEFAULT 1,         -- email the account when a request arrives
  notes TEXT,                                -- admin-only
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS account_practices (
  account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  practice_id TEXT NOT NULL,
  PRIMARY KEY (account_id, practice_id)
);
CREATE UNIQUE INDEX IF NOT EXISTS account_practices_one_sponsor ON account_practices (practice_id);

CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  email TEXT NOT NULL UNIQUE COLLATE NOCASE,
  name TEXT,
  password_hash TEXT,          -- scrypt; NULL until the invite is accepted
  invite_hash TEXT,            -- sha256 of the invite token
  invite_expires TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  last_login TEXT
);
CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires TEXT NOT NULL
);

-- What visitors do on every listing, for the practices' monthly reports. Partner or not.
CREATE TABLE IF NOT EXISTS events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  practice_id TEXT NOT NULL,
  type TEXT NOT NULL,          -- 'view' | 'call' | 'website' | 'directions' | 'booking'
  visitor TEXT,                -- daily-rotating hash; never a raw IP
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS events_practice_time ON events (practice_id, created_at);
CREATE INDEX IF NOT EXISTS events_dedupe ON events (practice_id, visitor, type, created_at);

-- Screened requests from patients (and employer requests routed to a practice).
CREATE TABLE IF NOT EXISTS leads (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  practice_id TEXT NOT NULL,
  account_id INTEGER,          -- the partner it was delivered to; NULL when the listing has no partner (the admin passes it on)
  kind TEXT NOT NULL DEFAULT 'info', -- 'info' | 'call' (intro call) | 'waitlist' | 'employer'
  name TEXT NOT NULL,
  email TEXT,
  phone TEXT,
  zip TEXT,
  household TEXT,              -- 'me' | 'couple' | 'family'
  people INTEGER,
  age INTEGER,
  budget TEXT,
  coverage TEXT,
  timing TEXT,
  times TEXT,                  -- best times for an intro call
  miles REAL,                  -- from their ZIP to the practice
  quoted INTEGER,              -- the monthly fee DPC Finder showed them, at their age
  message TEXT,
  employer_id INTEGER,         -- employer_requests.id for employer leads
  status TEXT NOT NULL DEFAULT 'new', -- 'new' | 'contacted' | 'booked' | 'joined' | 'closed' | 'invalid'
  price_cents INTEGER NOT NULL DEFAULT 0,
  billable INTEGER NOT NULL DEFAULT 0,
  forwarded_to TEXT,           -- unclaimed listings: where the admin sent it
  forwarded_at TEXT,
  visitor TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT
);
CREATE INDEX IF NOT EXISTS leads_account_time ON leads (account_id, created_at);
CREATE INDEX IF NOT EXISTS leads_practice_time ON leads (practice_id, created_at);
CREATE INDEX IF NOT EXISTS leads_visitor ON leads (visitor, created_at);

-- Small businesses looking for a DPC benefit for their staff (/employers).
CREATE TABLE IF NOT EXISTS employer_requests (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  company TEXT NOT NULL,
  contact_name TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT,
  zip TEXT NOT NULL,
  lat REAL,
  lng REAL,
  state TEXT,
  employees INTEGER,
  covered TEXT,                -- 'employees' | 'families'
  budget TEXT,
  timing TEXT,
  current TEXT,                -- what they offer today
  message TEXT,
  status TEXT NOT NULL DEFAULT 'new', -- 'new' | 'sent' | 'closed'
  visitor TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS employer_requests_status ON employer_requests (status, created_at);

-- Monthly reports emailed to partners, so a month is never sent twice by accident.
CREATE TABLE IF NOT EXISTS reports (
  account_id INTEGER NOT NULL,
  month TEXT NOT NULL,
  sent_to TEXT,
  sent_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (account_id, month)
);

-- An invoice is either a partner's monthly bill for requests (month is set) or one you write by hand.
CREATE TABLE IF NOT EXISTS invoices (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  number TEXT NOT NULL UNIQUE,         -- DPC-2026-0001
  account_id INTEGER,                  -- the partner billed, if any
  month TEXT,                          -- 'YYYY-MM' for monthly request invoices
  bill_name TEXT NOT NULL,
  bill_email TEXT,
  bill_address TEXT,
  issued_on TEXT NOT NULL,             -- YYYY-MM-DD
  due_on TEXT NOT NULL,
  clicks INTEGER NOT NULL DEFAULT 0,   -- monthly invoices: number of billed requests (named for the old pay-per-click model)
  amount_cents INTEGER NOT NULL DEFAULT 0, -- total of the line items
  status TEXT NOT NULL DEFAULT 'open', -- 'open' (draft) | 'sent' | 'paid' | 'void'
  notes TEXT,                          -- shown on the invoice
  pay_note TEXT,                       -- how to pay, shown on the invoice
  paid_note TEXT,                      -- admin-only: check number, transfer reference
  token TEXT NOT NULL UNIQUE,          -- for the clinic's view link
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  sent_at TEXT,
  paid_at TEXT
);
CREATE UNIQUE INDEX IF NOT EXISTS invoices_month ON invoices (account_id, month) WHERE month IS NOT NULL;
CREATE INDEX IF NOT EXISTS invoices_account ON invoices (account_id);
CREATE TABLE IF NOT EXISTS invoice_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  invoice_id INTEGER NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
  position INTEGER NOT NULL DEFAULT 0,
  description TEXT NOT NULL,
  qty REAL NOT NULL DEFAULT 1,
  unit_cents INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS invoice_items_invoice ON invoice_items (invoice_id, position);

-- ---------- Admin security ----------
-- Admin sign-in sessions. Only a hash of the cookie token is stored.
CREATE TABLE IF NOT EXISTS admin_sessions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  token_hash TEXT NOT NULL UNIQUE,
  ip TEXT,
  ua TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  last_seen TEXT NOT NULL DEFAULT (datetime('now')),
  expires TEXT NOT NULL
);
-- Sign-ins (successful, failed, blocked) and every change made in the admin dashboard.
CREATE TABLE IF NOT EXISTS admin_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  action TEXT NOT NULL,
  detail TEXT,
  ip TEXT,
  ua TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS admin_log_time ON admin_log (created_at);
CREATE INDEX IF NOT EXISTS admin_log_ip ON admin_log (action, ip, created_at);

-- ---------- Email ----------
-- One conversation per thread. Mail sent to any @dpcfinder.org address arrives through the inbound webhook.
CREATE TABLE IF NOT EXISTS email_threads (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  subject TEXT NOT NULL,
  mailbox TEXT NOT NULL,               -- 'hello' | 'billing' | another local part
  contact TEXT,                        -- the other party's address
  contact_name TEXT,
  account_id INTEGER,
  invoice_id INTEGER,
  folder TEXT NOT NULL DEFAULT 'inbox', -- 'inbox' | 'archive' | 'spam'
  unread INTEGER NOT NULL DEFAULT 0,
  last_at TEXT NOT NULL DEFAULT (datetime('now')),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS email_threads_folder ON email_threads (folder, last_at);
CREATE TABLE IF NOT EXISTS emails (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  thread_id INTEGER NOT NULL REFERENCES email_threads(id) ON DELETE CASCADE,
  direction TEXT NOT NULL,             -- 'in' | 'out'
  from_addr TEXT NOT NULL,
  from_name TEXT,
  to_addr TEXT NOT NULL,
  cc TEXT,
  subject TEXT NOT NULL,
  text_body TEXT,
  html_body TEXT,
  message_id TEXT,
  in_reply_to TEXT,
  status TEXT NOT NULL,                -- 'received' | 'sent' | 'failed'
  error TEXT,
  invoice_id INTEGER,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS emails_thread ON emails (thread_id, id);
CREATE INDEX IF NOT EXISTS emails_message ON emails (message_id);
CREATE INDEX IF NOT EXISTS emails_invoice ON emails (invoice_id);
CREATE TABLE IF NOT EXISTS email_attachments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email_id INTEGER NOT NULL REFERENCES emails(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  type TEXT,
  size INTEGER NOT NULL,
  content BLOB                         -- NULL when too large to keep
);
CREATE INDEX IF NOT EXISTS email_attachments_email ON email_attachments (email_id);

-- Request counters for scraping protection (proxy.ts). Keys hold a bucket and a salted IP hash, never a raw IP.
CREATE TABLE IF NOT EXISTS rate_limits (
  key TEXT PRIMARY KEY,
  n INTEGER NOT NULL DEFAULT 0,
  reset_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS rate_limits_reset ON rate_limits (reset_at);

-- Google API requests sent by scripts, per month, so a script can stop at a monthly limit (npm run google:match).
CREATE TABLE IF NOT EXISTS google_usage (
  month TEXT NOT NULL,      -- 'YYYY-MM' (UTC)
  kind TEXT NOT NULL,       -- 'match'
  requests INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (month, kind)
);
