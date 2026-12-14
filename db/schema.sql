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

CREATE TABLE IF NOT EXISTS invoices (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  account_id INTEGER NOT NULL,
  month TEXT NOT NULL,          -- 'YYYY-MM'
  clicks INTEGER NOT NULL,
  amount_cents INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'open', -- 'open' | 'sent' | 'paid' | 'void'
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  sent_at TEXT,
  paid_at TEXT,
  UNIQUE (account_id, month)
);
