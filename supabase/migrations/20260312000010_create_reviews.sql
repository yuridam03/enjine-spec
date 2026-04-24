-- Migration 10: Create reviews table
-- Depends on: migration 1 (companies), migration 5 (projects)

CREATE TABLE reviews (
  id TEXT PRIMARY KEY DEFAULT generate_prefixed_id('rev')
    CHECK (id ~ '^rev_[A-Za-z0-9]{22}$'),
  project_id TEXT NOT NULL REFERENCES projects(id),
  reviewer_company_id TEXT NOT NULL REFERENCES companies(id),
  target_company_id TEXT NOT NULL REFERENCES companies(id),
  rating INT NOT NULL CHECK (rating >= 1 AND rating <= 5),
  comment TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(project_id, reviewer_company_id)
);
