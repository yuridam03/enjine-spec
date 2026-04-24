-- Migration 11: Create job_postings table
-- Depends on: migration 0 (update_updated_at_column function), migration 1 (companies)

CREATE TABLE job_postings (
  id TEXT PRIMARY KEY DEFAULT generate_prefixed_id('jpst')
    CHECK (id ~ '^jpst_[A-Za-z0-9]{22}$'),
  company_id TEXT NOT NULL REFERENCES companies(id),
  reference_number TEXT UNIQUE NOT NULL,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  state TEXT NOT NULL,
  city TEXT NOT NULL,
  station TEXT,
  salary TEXT NOT NULL,
  job_type TEXT NOT NULL,
  benefits TEXT NOT NULL,
  insurance TEXT NOT NULL,
  prevent_smoke TEXT NOT NULL,
  working_hours TEXT NOT NULL,
  holiday TEXT NOT NULL,
  contract_period TEXT NOT NULL,
  requirements TEXT,
  headcount INT,
  education TEXT,
  trial_period TEXT,
  business_contents TEXT,
  job_information TEXT,
  image_urls TEXT[] DEFAULT '{}',
  status TEXT NOT NULL DEFAULT 'draft',
  rejection_reason TEXT,
  published_at TIMESTAMPTZ,
  expires_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER set_job_postings_updated_at
  BEFORE UPDATE ON job_postings
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();
