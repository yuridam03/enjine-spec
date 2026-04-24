-- Add line_notification_enabled column to users table
-- Defaults to TRUE: LINE login users receive notifications by default (AC 9.3)
ALTER TABLE users
  ADD COLUMN line_notification_enabled BOOLEAN NOT NULL DEFAULT TRUE;
