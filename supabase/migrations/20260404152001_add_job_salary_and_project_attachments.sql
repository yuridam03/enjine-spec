ALTER TABLE job_postings
  ADD COLUMN IF NOT EXISTS salary_type text,
  ADD COLUMN IF NOT EXISTS salary_min_amount integer,
  ADD COLUMN IF NOT EXISTS salary_max_amount integer;

ALTER TABLE projects
  ADD COLUMN IF NOT EXISTS attachments jsonb NOT NULL DEFAULT '[]'::jsonb;
