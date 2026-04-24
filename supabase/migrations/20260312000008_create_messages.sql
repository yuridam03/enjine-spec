-- Migration 8: Create messages table
-- Depends on: migration 2 (users), migration 7 (chat_rooms)

CREATE TABLE messages (
  id TEXT PRIMARY KEY DEFAULT generate_prefixed_id('msg')
    CHECK (id ~ '^msg_[A-Za-z0-9]{22}$'),
  chat_room_id TEXT NOT NULL REFERENCES chat_rooms(id),
  sender_user_id TEXT NOT NULL REFERENCES users(id),
  content TEXT NOT NULL,
  attachment_urls TEXT[] DEFAULT '{}',
  read_by_user_ids TEXT[] DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
