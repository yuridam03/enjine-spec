-- Migration: Add composite index for message cursor-based pagination
-- Depends on: migration 8 (messages)
-- Enables efficient (chat_room_id, created_at DESC, id DESC) cursor queries

CREATE INDEX idx_messages_chat_room_created_at_id
ON messages(chat_room_id, created_at DESC, id DESC);
