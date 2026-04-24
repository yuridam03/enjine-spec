-- Migration 1: Create companies table
-- Depends on: migration 0 (update_updated_at_column function, generate_prefixed_id function)

CREATE TABLE companies (
  id TEXT PRIMARY KEY DEFAULT generate_prefixed_id('cmp')
    CHECK (id ~ '^cmp_[A-Za-z0-9]{22}$'),
  name TEXT NOT NULL,
  address TEXT NOT NULL,
  contact_info TEXT NOT NULL,
  construction_license_number TEXT,
  strengths TEXT,
  specialties TEXT,
  logo_url TEXT,
  photo_urls TEXT[] DEFAULT '{}',
  status TEXT NOT NULL DEFAULT 'provisional',
  receiving_interest TEXT NOT NULL DEFAULT 'if_timing',
  receiving_interest_set_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  identity_verification_status TEXT NOT NULL DEFAULT 'none',
  stripe_identity_session_id TEXT,
  anti_social_check_status TEXT NOT NULL DEFAULT 'none',
  anti_social_check_expires_at TIMESTAMPTZ,
  referral_code TEXT UNIQUE NOT NULL,
  referral_count INT NOT NULL DEFAULT 0,
  referral_badge TEXT,
  average_rating NUMERIC(2,1) NOT NULL DEFAULT 0,
  rejection_reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER set_companies_updated_at
  BEFORE UPDATE ON companies
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();
