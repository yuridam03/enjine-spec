-- 応募時の自由記述（掲載企業の応募管理で参照）
ALTER TABLE applications
  ADD COLUMN IF NOT EXISTS message text;

COMMENT ON COLUMN applications.message IS 'Optional applicant message to project owner; max length enforced in application layer';
