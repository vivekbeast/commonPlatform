-- Server-side sessions (token hashes only) and scheduled emails.
-- The app also creates these on first use (src/lib/sessions.ts ensureAppSchema).
CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,            -- SHA-256 of the session token
  user_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  last_seen_at TEXT NOT NULL,
  user_agent TEXT,
  ip TEXT
);
CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);

CREATE TABLE IF NOT EXISTS scheduled_emails (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  founder_id TEXT NOT NULL,
  founder_name TEXT NOT NULL,
  startup_name TEXT NOT NULL,
  to_email TEXT NOT NULL,
  test_recipient TEXT NOT NULL,
  subject TEXT NOT NULL,
  body TEXT NOT NULL,
  send_at TEXT NOT NULL,
  status TEXT NOT NULL,           -- scheduled | sending | sent-test | due | failed | cancelled
  note TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_sched_due ON scheduled_emails(status, send_at);
CREATE INDEX IF NOT EXISTS idx_sched_user ON scheduled_emails(user_id, send_at);

-- Mailbox verification results (written by /api/verify-email and the edge cron).
CREATE TABLE IF NOT EXISTS email_verifications (
  founder_id TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  status TEXT NOT NULL,           -- verified | risky | invalid | unknown
  detail TEXT NOT NULL,
  method TEXT NOT NULL,           -- reacher | zerobounce | hunter | mx-only
  checked_at TEXT NOT NULL
);

-- Old anonymous "guest" data from the previous version (shared between visitors).
DELETE FROM candidate_profiles WHERE id = 'guest' OR id LIKE 'anon-%';
DELETE FROM outreach_records WHERE user_id = 'guest' OR user_id LIKE 'anon-%';
