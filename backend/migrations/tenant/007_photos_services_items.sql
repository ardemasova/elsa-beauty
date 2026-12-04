-- Photos for services and products (same storage as masters and clients).
ALTER TABLE services ADD COLUMN IF NOT EXISTS photo_url text;
ALTER TABLE items ADD COLUMN IF NOT EXISTS photo_url text;
