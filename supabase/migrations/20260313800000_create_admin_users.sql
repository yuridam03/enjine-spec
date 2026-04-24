-- Migration: Create admin_users table for admin dashboard authentication
-- Task 24: Admin Dashboard Foundation

CREATE TABLE admin_users (
  id TEXT PRIMARY KEY DEFAULT generate_prefixed_id('adm')
    CHECK (id ~ '^adm_[A-Za-z0-9]{22}$'),
  email TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  display_name TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'operator'
    CHECK (role IN ('super_admin', 'operator')),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  last_login_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- RLS: enabled but no policies (service_role access only via createAdminClient)
ALTER TABLE admin_users ENABLE ROW LEVEL SECURITY;

-- updated_at trigger (reuse existing function)
CREATE TRIGGER set_admin_users_updated_at
  BEFORE UPDATE ON admin_users
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- Login search index with email normalization (case-insensitive)
CREATE UNIQUE INDEX idx_admin_users_email_lower ON admin_users(lower(email));
