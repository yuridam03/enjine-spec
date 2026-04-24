-- 自社案件一覧で表示する「募集期日」「建物種別」用
ALTER TABLE projects
  ADD COLUMN IF NOT EXISTS recruitment_deadline date,
  ADD COLUMN IF NOT EXISTS building_type text;
