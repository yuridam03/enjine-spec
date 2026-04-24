-- 案件検索「おすすめ順」（情報量が多い順）用スコア（投稿内容の充実度）
ALTER TABLE projects
  ADD COLUMN IF NOT EXISTS information_richness_score integer
  GENERATED ALWAYS AS (
    LEAST(
      50000,
      length(coalesce(title, '')) * 2
      + length(coalesce(description, ''))
      + length(coalesce(location, ''))
      + CASE WHEN length(trim(coalesce(compensation, ''))) > 0 THEN 50 ELSE 0 END
      + coalesce(cardinality(required_job_categories), 0) * 40
      + coalesce(cardinality(required_qualifications), 0) * 15
      + CASE WHEN required_headcount IS NOT NULL AND required_headcount > 1 THEN 20 ELSE 0 END
      + CASE WHEN start_date > DATE '1970-01-01' THEN 30 ELSE 0 END
      + CASE WHEN end_date > DATE '1970-01-01' THEN 30 ELSE 0 END
      + CASE WHEN recruitment_deadline IS NOT NULL THEN 20 ELSE 0 END
      + CASE WHEN length(trim(coalesce(building_type, ''))) > 0 THEN 25 ELSE 0 END
      + LEAST(200, coalesce(jsonb_array_length(attachments), 0) * 25)
    )
  ) STORED;

CREATE INDEX IF NOT EXISTS idx_projects_information_richness_score
  ON projects (information_richness_score DESC, id DESC)
  WHERE status = 'published';
