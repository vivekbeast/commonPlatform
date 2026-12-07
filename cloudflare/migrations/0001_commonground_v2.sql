-- CommonGround 2.0 Relational Schema for Cloudflare D1 / SQLite
-- Stores public company intelligence separately from private user inbox signals.

CREATE TABLE IF NOT EXISTS companies (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  domain TEXT NOT NULL UNIQUE,
  website TEXT NOT NULL,
  cin TEXT,
  mca_status TEXT,
  stage TEXT NOT NULL,
  sector TEXT NOT NULL,
  city TEXT NOT NULL,
  team_size_estimate TEXT NOT NULL,
  one_liner TEXT NOT NULL,
  why_work_here TEXT NOT NULL,
  recent_milestone TEXT NOT NULL,
  hiring_focus_json TEXT NOT NULL,
  source_channel TEXT NOT NULL DEFAULT 'curated',
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_companies_domain ON companies(domain);
CREATE INDEX IF NOT EXISTS idx_companies_sector ON companies(sector);

CREATE TABLE IF NOT EXISTS people (
  id TEXT PRIMARY KEY,
  company_id TEXT NOT NULL,
  name TEXT NOT NULL,
  role TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('Founder', 'HR / Talent', 'Hiring Manager', 'Careers / Contact')),
  linkedin_search_url TEXT NOT NULL,
  education_json TEXT NOT NULL,
  past_companies_json TEXT NOT NULL,
  skills_json TEXT NOT NULL,
  bio TEXT NOT NULL,
  is_custom INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  FOREIGN KEY (company_id) REFERENCES companies(id)
);

CREATE INDEX IF NOT EXISTS idx_people_company ON people(company_id);

CREATE TABLE IF NOT EXISTS contact_points (
  id TEXT PRIMARY KEY,
  person_id TEXT,
  company_domain TEXT NOT NULL,
  category TEXT NOT NULL,
  name TEXT NOT NULL,
  title TEXT NOT NULL,
  email TEXT NOT NULL,
  confidence_status TEXT NOT NULL,
  source_label TEXT NOT NULL,
  source_url TEXT NOT NULL,
  verified_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_contacts_domain ON contact_points(company_domain);

CREATE TABLE IF NOT EXISTS sources (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL,
  url TEXT NOT NULL,
  note TEXT NOT NULL,
  fetched_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS evidence (
  id TEXT PRIMARY KEY,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  source_id TEXT NOT NULL,
  claim TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS verifications (
  id TEXT PRIMARY KEY,
  domain TEXT NOT NULL,
  mx_provider TEXT NOT NULL,
  has_spf INTEGER NOT NULL DEFAULT 0,
  dmarc_policy TEXT,
  checked_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS opportunities (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL DEFAULT 'default',
  source TEXT NOT NULL,
  company_name TEXT NOT NULL,
  domain TEXT NOT NULL,
  job_title TEXT NOT NULL,
  location TEXT NOT NULL,
  opportunity_url TEXT NOT NULL,
  classification TEXT NOT NULL,
  matched_person_id TEXT,
  received_at TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_opps_domain ON opportunities(domain);

CREATE TABLE IF NOT EXISTS user_company_signals (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL DEFAULT 'default',
  company_domain TEXT NOT NULL,
  signal_type TEXT NOT NULL,
  signal_weight INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS contributions (
  id TEXT PRIMARY KEY,
  contributor_email TEXT NOT NULL,
  startup_name TEXT NOT NULL,
  domain TEXT NOT NULL,
  founder_name TEXT NOT NULL,
  founder_role TEXT NOT NULL,
  contact_category TEXT NOT NULL,
  contact_email TEXT NOT NULL,
  evidence_url TEXT NOT NULL,
  cin_number TEXT,
  status TEXT NOT NULL CHECK (status IN ('accepted', 'pending', 'rejected')),
  validation_notes TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_contrib_status ON contributions(status);

CREATE TABLE IF NOT EXISTS suppression_list (
  id TEXT PRIMARY KEY,
  target TEXT NOT NULL UNIQUE,
  reason TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id TEXT PRIMARY KEY,
  actor TEXT NOT NULL,
  action TEXT NOT NULL,
  target TEXT NOT NULL,
  detail TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS outreach_records (
  id TEXT PRIMARY KEY,
  founder_id TEXT NOT NULL,
  founder_name TEXT NOT NULL,
  founder_role TEXT NOT NULL,
  startup_name TEXT NOT NULL,
  domain TEXT NOT NULL,
  safe_target_email TEXT NOT NULL,
  test_recipient_email TEXT NOT NULL,
  subject TEXT NOT NULL,
  body TEXT NOT NULL,
  match_score INTEGER NOT NULL,
  reasons_json TEXT NOT NULL,
  status TEXT NOT NULL,
  sent_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  delivery_mode TEXT NOT NULL,
  preview_url TEXT,
  notes TEXT NOT NULL DEFAULT ''
);
