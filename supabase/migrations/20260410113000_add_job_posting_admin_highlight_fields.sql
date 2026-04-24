ALTER TABLE job_postings
  ADD COLUMN IF NOT EXISTS is_featured boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS recommended_points text[] NOT NULL DEFAULT '{}';
