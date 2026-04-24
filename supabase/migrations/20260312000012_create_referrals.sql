-- Migration 12: Create referrals table
-- Depends on: migration 1 (companies)

CREATE TABLE referrals (
  id TEXT PRIMARY KEY DEFAULT generate_prefixed_id('rfrl')
    CHECK (id ~ '^rfrl_[A-Za-z0-9]{22}$'),
  referrer_company_id TEXT NOT NULL REFERENCES companies(id),
  referred_company_id TEXT NOT NULL REFERENCES companies(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(referred_company_id)
);
