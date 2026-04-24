-- Migration 2: Create users table
-- Depends on: migration 0 (update_updated_at_column function), migration 1 (companies)

CREATE TABLE users (
  id TEXT PRIMARY KEY DEFAULT generate_prefixed_id('usr')
    CHECK (id ~ '^usr_[A-Za-z0-9]{22}$'),
  company_id TEXT REFERENCES companies(id),
  line_user_id TEXT UNIQUE NOT NULL,
  display_name TEXT NOT NULL,
  avatar_url TEXT,
  phone_number TEXT UNIQUE NOT NULL,
  phone_verified BOOLEAN NOT NULL DEFAULT FALSE,
  role TEXT NOT NULL DEFAULT 'member',
  job_category TEXT,
  qualifications TEXT[] DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER set_users_updated_at
  BEFORE UPDATE ON users
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();
