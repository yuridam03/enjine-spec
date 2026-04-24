-- Migration 6: Create applications table
-- Depends on: migration 0 (update_updated_at_column function), migration 1 (companies), migration 5 (projects)

CREATE TABLE applications (
  id TEXT PRIMARY KEY DEFAULT generate_prefixed_id('apl')
    CHECK (id ~ '^apl_[A-Za-z0-9]{22}$'),
  project_id TEXT NOT NULL REFERENCES projects(id),
  applicant_company_id TEXT NOT NULL REFERENCES companies(id),
  assigned_user_ids TEXT[] NOT NULL DEFAULT '{}',
  status TEXT NOT NULL DEFAULT 'pending',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(project_id, applicant_company_id)
);

CREATE TRIGGER set_applications_updated_at
  BEFORE UPDATE ON applications
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();
