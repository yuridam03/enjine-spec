-- バッジ認証システム: 企業ごとのバッジ現在状態
-- 1企業 × 1バッジタイプ = 1行（UNIQUE制約）
-- 新規5タイプ: corporate, construction_license, insurance, ccus, greensite
-- 既存2タイプ（identity, antisocial）は companies テーブルで管理（統一ビューで吸収）

CREATE TABLE company_badges (
  id TEXT PRIMARY KEY DEFAULT generate_prefixed_id('cbdg')
    CHECK (id ~ '^cbdg_[A-Za-z0-9]{22}$'),
  company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  badge_type TEXT NOT NULL
    CHECK (badge_type IN ('corporate', 'construction_license', 'insurance', 'ccus', 'greensite')),
  status TEXT NOT NULL DEFAULT 'none'
    CHECK (status IN ('none', 'pending', 'verified', 'expired')),
  verified_at TIMESTAMPTZ,
  expires_at TIMESTAMPTZ,
  metadata JSONB NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(company_id, badge_type)
);

-- updated_at トリガー
CREATE TRIGGER set_company_badges_updated_at
  BEFORE UPDATE ON company_badges
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- RLS 有効化（service_role のみアクセス）
ALTER TABLE company_badges ENABLE ROW LEVEL SECURITY;

-- インデックス
CREATE INDEX idx_company_badges_company_id ON company_badges(company_id);
CREATE INDEX idx_company_badges_type_status ON company_badges(badge_type, status);
CREATE INDEX idx_company_badges_expires_at ON company_badges(expires_at)
  WHERE expires_at IS NOT NULL AND status = 'verified';
