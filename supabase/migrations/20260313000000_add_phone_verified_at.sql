-- Add phone_verified_at column for multi-session JWT invalidation (Task 6)
-- When a user changes their phone number, phone_verified is set to false.
-- Other sessions with old JWTs (phone_verified=true) need to be invalidated.
-- The middleware checks DB phone_verified to enforce this.

ALTER TABLE users ADD COLUMN phone_verified_at TIMESTAMPTZ;

-- Backfill: existing verified users get their updated_at as phone_verified_at
UPDATE users SET phone_verified_at = updated_at WHERE phone_verified = true;
