-- Branding of the branch: its logo (shown in the menu, on invoices and on
-- printed reports) and the colour palette of the app.
ALTER TABLE settings ADD COLUMN IF NOT EXISTS logo_url text;
ALTER TABLE settings ADD COLUMN IF NOT EXISTS theme text NOT NULL DEFAULT 'teal';
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'settings_theme_check' AND conrelid = 'settings'::regclass) THEN
    ALTER TABLE settings ADD CONSTRAINT settings_theme_check CHECK (theme IN ('teal', 'plum', 'forest', 'night', 'blush'));
  END IF;
END $$;
