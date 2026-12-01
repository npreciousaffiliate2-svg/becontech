-- CampusOne Platform Owners Control Plane & Strict School-Level SADMIN Isolation
-- Strictly additive: zero changes to Bethsaida's existing data or workflows.

CREATE TABLE IF NOT EXISTS public.platform_owners (
  id TEXT PRIMARY KEY,
  auth_user_id UUID UNIQUE,
  email TEXT NOT NULL UNIQUE,
  full_name TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'OWNER' CHECK (role IN ('OWNER', 'SUPPORT')),
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'SUSPENDED')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.platform_owners ENABLE ROW LEVEL SECURITY;

-- Register CampusOne Owner (linked to existing Supabase Auth user if present)
INSERT INTO public.platform_owners (id, auth_user_id, email, full_name, role, status)
SELECT
  'po-campusone-owner',
  u.id,
  'checkerwebofficial@gmail.com',
  'CampusOne Owner',
  'OWNER',
  'ACTIVE'
FROM auth.users u
WHERE lower(u.email) = 'checkerwebofficial@gmail.com'
ON CONFLICT (email) DO UPDATE
  SET auth_user_id = EXCLUDED.auth_user_id,
      status = 'ACTIVE',
      updated_at = now();

-- Helper: true ONLY for active CampusOne Platform Owners (NOT school SADMINs)
CREATE OR REPLACE FUNCTION public.is_platform_owner()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.platform_owners po
    WHERE po.status = 'ACTIVE'
      AND (
        po.auth_user_id = auth.uid()
        OR lower(po.email) = lower(COALESCE(auth.jwt() ->> 'email', ''))
      )
  );
$$;

-- RLS on platform_owners: invisible to all school accounts; readable only by active platform owners
DROP POLICY IF EXISTS platform_owners_self_read ON public.platform_owners;
CREATE POLICY platform_owners_self_read ON public.platform_owners
  FOR SELECT TO authenticated
  USING (public.is_platform_owner());

-- Strict School Isolation:
-- Platform Owners (CampusOne HQ) have 360-degree cross-school access.
-- School SADMINs (and all school roles) are strictly confined to their own college_id.
CREATE OR REPLACE FUNCTION public.same_tenant(p_college_id TEXT)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    public.is_platform_owner()
    OR COALESCE(p_college_id, 'bethsaida') = public.current_college_id();
$$;
