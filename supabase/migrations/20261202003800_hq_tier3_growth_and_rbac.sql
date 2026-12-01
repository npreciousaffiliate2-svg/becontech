-- Tier 3 OneCampusOS HQ:
-- 1) Onboarding Pipeline & Demo/Trial Requests (onboarding_leads)
-- 2) Granular HQ Team RBAC Roles on platform_owners (OWNER, BILLING, ONBOARDING, SUPPORT, ANALYST)

CREATE TABLE IF NOT EXISTS public.onboarding_leads (
  id TEXT PRIMARY KEY,
  school_name TEXT NOT NULL,
  institution_type TEXT NOT NULL DEFAULT 'UNIVERSITY',
  contact_name TEXT NOT NULL,
  contact_email TEXT NOT NULL,
  contact_phone TEXT,
  estimated_students INTEGER NOT NULL DEFAULT 300,
  stage TEXT NOT NULL DEFAULT 'NEW' CHECK (stage IN ('NEW', 'DEMO_SCHEDULED', 'TRIAL', 'CONVERTED', 'LOST')),
  notes TEXT,
  converted_college_id TEXT REFERENCES public.colleges(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.onboarding_leads ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "platform_owners_manage_leads" ON public.onboarding_leads;
CREATE POLICY "platform_owners_manage_leads" ON public.onboarding_leads
  FOR ALL USING (public.is_platform_owner()) WITH CHECK (public.is_platform_owner());

-- Expand platform_owners.role to support granular HQ team roles
ALTER TABLE public.platform_owners DROP CONSTRAINT IF EXISTS platform_owners_role_check;
ALTER TABLE public.platform_owners
  ADD CONSTRAINT platform_owners_role_check
  CHECK (role IN ('OWNER', 'BILLING', 'ONBOARDING', 'SUPPORT', 'ANALYST'));
