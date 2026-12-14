-- Demo accounts run for 14 days; 30 days after that they are deleted
-- (scripts/demo-accounts.js cleanup). Existing demos get 14 days from now.
ALTER TABLE public.accounts ADD COLUMN IF NOT EXISTS demo_expires_at timestamptz;
ALTER TABLE public.accounts ADD COLUMN IF NOT EXISTS demo_ended_sent_at timestamptz;     -- "your demo has ended" email
ALTER TABLE public.accounts ADD COLUMN IF NOT EXISTS demo_reminder_sent_at timestamptz;  -- "deleted in 3 days" email
UPDATE public.accounts SET demo_expires_at = now() + interval '14 days'
 WHERE is_demo AND demo_expires_at IS NULL;

-- Interface language of each user: en, es or ru.
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS language text NOT NULL DEFAULT 'en';
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'users_language_check') THEN
    ALTER TABLE public.users ADD CONSTRAINT users_language_check CHECK (language IN ('en', 'es', 'ru'));
  END IF;
END $$;
