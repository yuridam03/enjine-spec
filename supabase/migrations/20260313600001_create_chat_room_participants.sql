-- Migration: Create chat_room_participants table
-- Depends on: migration 7 (chat_rooms), migration 2 (users)
-- Records participant join timestamps for unread message filtering

CREATE TABLE chat_room_participants (
  chat_room_id TEXT NOT NULL REFERENCES chat_rooms(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (chat_room_id, user_id)
);

CREATE INDEX idx_chat_room_participants_user ON chat_room_participants(user_id);

-- RLS enabled but no policies (admin client only)
ALTER TABLE chat_room_participants ENABLE ROW LEVEL SECURITY;
