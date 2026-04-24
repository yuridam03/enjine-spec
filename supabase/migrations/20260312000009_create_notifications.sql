-- Migration 9: Create notifications table
-- Depends on: migration 2 (users)

CREATE TABLE notifications (
  id TEXT PRIMARY KEY DEFAULT generate_prefixed_id('ntf')
    CHECK (id ~ '^ntf_[A-Za-z0-9]{22}$'),
  user_id TEXT NOT NULL REFERENCES users(id),
  type TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  reference_id TEXT,
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
