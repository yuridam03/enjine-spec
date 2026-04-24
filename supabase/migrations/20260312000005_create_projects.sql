-- Migration 5: Create projects table
-- Depends on: migration 0 (update_updated_at_column function), migration 1 (companies), migration 2 (users)

CREATE TABLE projects (
  id TEXT PRIMARY KEY DEFAULT generate_prefixed_id('prj')
    CHECK (id ~ '^prj_[A-Za-z0-9]{22}$'),
  company_id TEXT NOT NULL REFERENCES companies(id),
  created_by_user_id TEXT NOT NULL REFERENCES users(id),
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  required_job_categories TEXT[] DEFAULT '{}',
  required_headcount INT NOT NULL DEFAULT 1,
  location TEXT NOT NULL,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  compensation TEXT NOT NULL,
  required_qualifications TEXT[] DEFAULT '{}',
  required_experience_years INT,
  status TEXT NOT NULL DEFAULT 'draft',
  rejection_reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER set_projects_updated_at
  BEFORE UPDATE ON projects
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();
