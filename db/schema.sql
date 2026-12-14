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

-- ---------- Sponsorships ----------
-- A sponsor account is a clinic business that pays per click. It can sponsor one or more practice listings.
CREATE TABLE IF NOT EXISTS accounts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  contact_name TEXT,
  contact_email TEXT,
  contact_phone TEXT,
  status TEXT NOT NULL DEFAULT 'active',     -- 'active' | 'paused' (by clinic) | 'suspended' (by admin)
  cpc_cents INTEGER NOT NULL DEFAULT 300,    -- price per billable click, set by admin
  budget_cents INTEGER NOT NULL DEFAULT 30000, -- monthly cap; ads stop when reached
  reach_miles INTEGER NOT NULL DEFAULT 25,   -- show as sponsored to searches within this distance
  tagline TEXT,                              -- short line shown on the sponsored result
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

-- Impressions, clicks and lead taps on sponsored listings
CREATE TABLE IF NOT EXISTS events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  account_id INTEGER NOT NULL,
  practice_id TEXT NOT NULL,
  type TEXT NOT NULL,          -- 'impression' | 'click' | 'call' | 'website' | 'directions' | 'lead'
  billable INTEGER NOT NULL DEFAULT 0,
  cost_cents INTEGER NOT NULL DEFAULT 0,
  visitor TEXT,                -- daily-rotating hash; never a raw IP
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS events_account_time ON events (account_id, created_at);
CREATE INDEX IF NOT EXISTS events_dedupe ON events (practice_id, visitor, type, created_at);

CREATE TABLE IF NOT EXISTS leads (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  account_id INTEGER NOT NULL,
  practice_id TEXT NOT NULL,
  name TEXT NOT NULL,
  email TEXT,
  phone TEXT,
  message TEXT,
  status TEXT NOT NULL DEFAULT 'new',   -- 'new' | 'contacted' | 'closed'
  visitor TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS leads_account ON leads (account_id, created_at);

-- An invoice is either the monthly bill for a sponsor's paid clicks (month is set) or one you write by hand.
CREATE TABLE IF NOT EXISTS invoices (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  number TEXT NOT NULL UNIQUE,         -- DPC-2026-0001
  account_id INTEGER,                  -- the sponsor billed, if any
  month TEXT,                          -- 'YYYY-MM' for monthly click invoices
  bill_name TEXT NOT NULL,
  bill_email TEXT,
  bill_address TEXT,
  issued_on TEXT NOT NULL,             -- YYYY-MM-DD
  due_on TEXT NOT NULL,
  clicks INTEGER NOT NULL DEFAULT 0,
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
