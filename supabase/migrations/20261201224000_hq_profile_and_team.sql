-- CampusOne HQ Owner Profile, Company Branding & Team Management columns
ALTER TABLE public.platform_owners
  ADD COLUMN IF NOT EXISTS phone TEXT,
  ADD COLUMN IF NOT EXISTS avatar_url TEXT,
  ADD COLUMN IF NOT EXISTS company_name TEXT DEFAULT 'CampusOne HQ',
  ADD COLUMN IF NOT EXISTS company_logo_url TEXT;
