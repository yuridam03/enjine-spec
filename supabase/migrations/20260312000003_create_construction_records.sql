-- Migration 3: Create construction_records table
-- Depends on: migration 0 (update_updated_at_column function), migration 2 (users)

CREATE TABLE construction_records (
  id TEXT PRIMARY KEY DEFAULT generate_prefixed_id('crec')
    CHECK (id ~ '^crec_[A-Za-z0-9]{22}$'),
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  content TEXT NOT NULL,
  count INT NOT NULL,
  years_of_experience INT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER set_construction_records_updated_at
  BEFORE UPDATE ON construction_records
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();
