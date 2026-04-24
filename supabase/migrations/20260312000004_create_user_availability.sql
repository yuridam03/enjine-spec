-- Migration 4: Create user_availability table
-- Depends on: migration 2 (users)

CREATE TABLE user_availability (
  id TEXT PRIMARY KEY DEFAULT generate_prefixed_id('uavl')
    CHECK (id ~ '^uavl_[A-Za-z0-9]{22}$'),
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  available_date DATE NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(user_id, available_date)
);
