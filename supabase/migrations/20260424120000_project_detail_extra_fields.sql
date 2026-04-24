-- 案件詳細の追加表示・募集一時停止用
ALTER TABLE projects
  ADD COLUMN IF NOT EXISTS construction_scope_new_or_renovation text,
  ADD COLUMN IF NOT EXISTS construction_scope_private_or_public text,
  ADD COLUMN IF NOT EXISTS payment_schedule text,
  ADD COLUMN IF NOT EXISTS listing_paused boolean NOT NULL DEFAULT false;

COMMENT ON COLUMN projects.construction_scope_new_or_renovation IS 'new_building | renovation';
COMMENT ON COLUMN projects.construction_scope_private_or_public IS 'private | public';
