ALTER TABLE public.messages
  ADD COLUMN IF NOT EXISTS message_kind text NOT NULL DEFAULT 'user';

UPDATE public.messages
SET message_kind = 'user'
WHERE message_kind IS NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'messages_message_kind_check'
  ) THEN
    ALTER TABLE public.messages
      ADD CONSTRAINT messages_message_kind_check
      CHECK (message_kind IN ('user', 'system'));
  END IF;
END
$$;
