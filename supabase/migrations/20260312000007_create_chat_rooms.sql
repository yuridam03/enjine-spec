-- Migration 7: Create chat_rooms table
-- Depends on: migration 5 (projects)

CREATE TABLE chat_rooms (
  id TEXT PRIMARY KEY DEFAULT generate_prefixed_id('chrm')
    CHECK (id ~ '^chrm_[A-Za-z0-9]{22}$'),
  project_id TEXT NOT NULL REFERENCES projects(id),
  company_ids TEXT[] NOT NULL,
  participant_user_ids TEXT[] NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
