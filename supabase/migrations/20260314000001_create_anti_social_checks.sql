CREATE TABLE anti_social_checks (
  id TEXT PRIMARY KEY DEFAULT generate_prefixed_id('asc')
    CHECK (id ~ '^asc_[A-Za-z0-9]{22}$'),
  company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  stripe_checkout_session_id TEXT,
  stripe_payment_intent_id TEXT,
  amount INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'payment_pending'
    CHECK (status IN ('payment_pending', 'paid', 'approved', 'rejected')),
  reviewed_by_admin_id TEXT REFERENCES admin_users(id),
  reviewed_at TIMESTAMPTZ,
  rejection_reason TEXT,
  expires_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- updated_at トリガー
CREATE TRIGGER set_anti_social_checks_updated_at
  BEFORE UPDATE ON anti_social_checks
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- RLS 有効化（service_role のみアクセス）
ALTER TABLE anti_social_checks ENABLE ROW LEVEL SECURITY;

-- インデックス
CREATE INDEX idx_anti_social_checks_company_id ON anti_social_checks(company_id);
CREATE INDEX idx_anti_social_checks_status ON anti_social_checks(status);
CREATE INDEX idx_anti_social_checks_stripe_session ON anti_social_checks(stripe_checkout_session_id);

-- 同一企業の同時申請防止（payment_pending or paid の申請は1社1件まで）
CREATE UNIQUE INDEX idx_anti_social_checks_active_per_company
  ON anti_social_checks(company_id)
  WHERE status IN ('payment_pending', 'paid');
