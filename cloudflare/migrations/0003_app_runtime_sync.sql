-- CommonGround 2.0 Full-Stack Next.js Runtime Parity Migration for Cloudflare D1
-- Preserves existing companies/people/contact_points/opportunities and adds full Next.js app parity + Google OAuth support.

CREATE TABLE IF NOT EXISTS founders (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  role TEXT NOT NULL,
  startup_id TEXT NOT NULL,
  startup_name TEXT NOT NULL,
  domain TEXT NOT NULL,
  website TEXT NOT NULL,
  city TEXT NOT NULL,
  stage TEXT NOT NULL,
  sector TEXT NOT NULL,
  team_size_estimate TEXT NOT NULL,
  one_liner TEXT NOT NULL,
  why_work_here TEXT NOT NULL,
  recent_milestone TEXT NOT NULL,
  hiring_focus_json TEXT NOT NULL,
  education_json TEXT NOT NULL,
  normalized_schools_json TEXT NOT NULL,
  past_companies_json TEXT NOT NULL,
  skills_json TEXT NOT NULL,
  bio TEXT NOT NULL,
  inferred_email_pattern TEXT NOT NULL,
  safe_demo_email TEXT NOT NULL,
  mx_provider TEXT NOT NULL,
  email_confidence TEXT NOT NULL,
  verification_method TEXT NOT NULL,
  source_url TEXT NOT NULL,
  source_note TEXT NOT NULL,
  is_custom INTEGER NOT NULL DEFAULT 0,
  source_channel TEXT NOT NULL DEFAULT 'curated',
  mca_status TEXT,
  owner_user_id TEXT NOT NULL DEFAULT 'system',
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_founders_startup ON founders(startup_id);
CREATE INDEX IF NOT EXISTS idx_founders_domain ON founders(domain);

ALTER TABLE users ADD COLUMN auth_provider TEXT NOT NULL DEFAULT 'password';
ALTER TABLE users ADD COLUMN google_sub TEXT;
ALTER TABLE users ADD COLUMN avatar_url TEXT;
CREATE INDEX IF NOT EXISTS idx_users_google_sub ON users(google_sub);

ALTER TABLE contact_points ADD COLUMN founder_id TEXT;
ALTER TABLE contact_points ADD COLUMN startup_name TEXT;

ALTER TABLE opportunities ADD COLUMN matched_founder_id TEXT;
ALTER TABLE contributions ADD COLUMN user_id TEXT NOT NULL DEFAULT 'guest';
