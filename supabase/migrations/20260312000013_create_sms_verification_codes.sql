-- Migration 13: Create sms_verification_codes table

CREATE TABLE sms_verification_codes (
  id TEXT PRIMARY KEY DEFAULT generate_prefixed_id('sms')
    CHECK (id ~ '^sms_[A-Za-z0-9]{22}$'),
  phone_number TEXT NOT NULL,
  code TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  verified BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
