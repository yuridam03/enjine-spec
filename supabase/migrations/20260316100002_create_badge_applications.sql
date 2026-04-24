-- バッジ認証システム: バッジ申請・審査履歴
-- 1申請 = 1行。差し戻し後の再申請は新規行。
-- form_data: バッジタイプ固有の入力データ（法人番号、許可番号、住所等）
-- document_urls: アップロードされた書類のストレージパス（確認後即削除）

CREATE TABLE badge_applications (
  id TEXT PRIMARY KEY DEFAULT generate_prefixed_id('bapp')
    CHECK (id ~ '^bapp_[A-Za-z0-9]{22}$'),
  company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  badge_type TEXT NOT NULL
    CHECK (badge_type IN ('corporate', 'construction_license', 'insurance', 'ccus', 'greensite')),
  status TEXT NOT NULL DEFAULT 'submitted'
    CHECK (status IN ('submitted', 'under_review', 'approved', 'rejected')),
  applicant_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  form_data JSONB NOT NULL DEFAULT '{}',
  document_urls TEXT[] NOT NULL DEFAULT '{}',
  reviewer_admin_id TEXT REFERENCES admin_users(id),
  reviewed_at TIMESTAMPTZ,
  rejection_reason TEXT,
  admin_notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- updated_at トリガー
CREATE TRIGGER set_badge_applications_updated_at
  BEFORE UPDATE ON badge_applications
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- RLS 有効化（service_role のみアクセス）
ALTER TABLE badge_applications ENABLE ROW LEVEL SECURITY;

-- インデックス
CREATE INDEX idx_badge_applications_company_id ON badge_applications(company_id);
CREATE INDEX idx_badge_applications_status ON badge_applications(status);
CREATE INDEX idx_badge_applications_type_status ON badge_applications(badge_type, status);

-- 同一企業 × 同一バッジタイプで submitted/under_review の申請は1件のみ
CREATE UNIQUE INDEX idx_badge_applications_active_per_company_type
  ON badge_applications(company_id, badge_type)
  WHERE status IN ('submitted', 'under_review');
