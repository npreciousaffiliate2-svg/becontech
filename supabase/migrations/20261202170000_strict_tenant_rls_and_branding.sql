-- ============================================================================
-- OneCampusOS: Per-School & HQ Browser Branding (Favicon & Site Title)
-- + Strict Tenant-Bound PostgreSQL Row-Level Security (RLS) Hardening
-- ============================================================================

-- 1. Add favicon_url & site_title to tenant_settings and platform_owners
ALTER TABLE public.tenant_settings
  ADD COLUMN IF NOT EXISTS favicon_url TEXT,
  ADD COLUMN IF NOT EXISTS site_title TEXT;

ALTER TABLE public.platform_owners
  ADD COLUMN IF NOT EXISTS favicon_url TEXT,
  ADD COLUMN IF NOT EXISTS site_title TEXT;

-- 2. Security Definer Tenant & Role Resolution Helpers
CREATE OR REPLACE FUNCTION public.is_platform_owner()
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
DECLARE
  v_email TEXT;
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN FALSE;
  END IF;
  v_email := lower(COALESCE(auth.jwt() ->> 'email', ''));
  RETURN EXISTS (
    SELECT 1
    FROM public.platform_owners po
    WHERE po.status = 'ACTIVE'
      AND (po.auth_user_id = auth.uid() OR (v_email <> '' AND lower(po.email) = v_email))
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.current_user_college_id()
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
DECLARE
  v_cid TEXT;
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN NULL;
  END IF;

  -- Priority 1: Signed JWT app_metadata.college_id
  v_cid := NULLIF(trim(COALESCE(auth.jwt() -> 'app_metadata' ->> 'college_id', '')), '');
  IF v_cid IS NOT NULL THEN
    RETURN v_cid;
  END IF;

  -- Priority 2: Signed JWT user_metadata.college_id
  v_cid := NULLIF(trim(COALESCE(auth.jwt() -> 'user_metadata' ->> 'college_id', '')), '');
  IF v_cid IS NOT NULL THEN
    RETURN v_cid;
  END IF;

  -- Priority 3: Profiles table bound to auth.uid()
  SELECT NULLIF(trim(p.college_id), '')
  INTO v_cid
  FROM public.profiles p
  WHERE p.id = auth.uid()
  LIMIT 1;

  RETURN v_cid;
END;
$$;

CREATE OR REPLACE FUNCTION public.current_user_is_school_admin()
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
DECLARE
  v_role TEXT;
BEGIN
  IF public.is_platform_owner() THEN
    RETURN TRUE;
  END IF;
  IF auth.uid() IS NULL THEN
    RETURN FALSE;
  END IF;

  v_role := upper(COALESCE(
    NULLIF(auth.jwt() -> 'app_metadata' ->> 'role', ''),
    NULLIF(auth.jwt() -> 'user_metadata' ->> 'role', ''),
    (SELECT p.role FROM public.profiles p WHERE p.id = auth.uid() LIMIT 1),
    ''
  ));

  RETURN v_role IN ('SADMIN', 'PROVOST', 'BURSAR', 'REGISTRAR');
END;
$$;

GRANT EXECUTE ON FUNCTION public.is_platform_owner() TO authenticated;
GRANT EXECUTE ON FUNCTION public.current_user_college_id() TO authenticated;
GRANT EXECUTE ON FUNCTION public.current_user_is_school_admin() TO authenticated;

-- 3. Drop any legacy permissive authenticated USING(true) policies & enforce strict college_id isolation
DO $$
DECLARE
  t TEXT;
  pol RECORD;
  tenant_tables TEXT[] := ARRAY[
    'audit_logs',
    'bank_transfer_submissions',
    'cbt_attempts',
    'cbt_questions',
    'clinical_postings',
    'course_materials',
    'course_scores',
    'hostel_allocations',
    'integration_events',
    'notifications',
    'official_receipts',
    'operational_records',
    'saas_invoices',
    'school_subscriptions',
    'student_ledgers',
    'students',
    'support_tickets'
  ];
BEGIN
  FOREACH t IN ARRAY tenant_tables LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);

    FOR pol IN
      SELECT policyname
      FROM pg_policies
      WHERE schemaname = 'public'
        AND tablename = t
        AND ('authenticated' = ANY(roles) OR 'public' = ANY(roles))
    LOOP
      EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', pol.policyname, t);
    END LOOP;

    EXECUTE format(
      'CREATE POLICY "Strict tenant isolation" ON public.%I FOR ALL TO authenticated USING (public.is_platform_owner() OR college_id = public.current_user_college_id()) WITH CHECK (public.is_platform_owner() OR college_id = public.current_user_college_id())',
      t
    );
  END LOOP;
END $$;

-- 4. Protect integration_settings (contains secret_key & webhook_secret) strictly to School Admins + HQ Owners
ALTER TABLE public.integration_settings ENABLE ROW LEVEL SECURITY;
DO $$
DECLARE
  pol RECORD;
BEGIN
  FOR pol IN
    SELECT policyname FROM pg_policies WHERE schemaname = 'public' AND tablename = 'integration_settings'
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.integration_settings', pol.policyname);
  END LOOP;
END $$;

CREATE POLICY "School admins manage own integration_settings"
  ON public.integration_settings
  FOR ALL
  TO authenticated
  USING (
    public.is_platform_owner()
    OR (college_id = public.current_user_college_id() AND public.current_user_is_school_admin())
  )
  WITH CHECK (
    public.is_platform_owner()
    OR (college_id = public.current_user_college_id() AND public.current_user_is_school_admin())
  );

-- 5. Protect HQ-only tables strictly to Platform Owners
ALTER TABLE public.hq_billing_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.platform_owners ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.onboarding_leads ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "HQ owners only billing settings" ON public.hq_billing_settings;
CREATE POLICY "HQ owners only billing settings"
  ON public.hq_billing_settings FOR ALL TO authenticated
  USING (public.is_platform_owner()) WITH CHECK (public.is_platform_owner());

DROP POLICY IF EXISTS "HQ owners only platform_owners" ON public.platform_owners;
CREATE POLICY "HQ owners only platform_owners"
  ON public.platform_owners FOR ALL TO authenticated
  USING (public.is_platform_owner()) WITH CHECK (public.is_platform_owner());

DROP POLICY IF EXISTS "HQ owners only onboarding_leads" ON public.onboarding_leads;
CREATE POLICY "HQ owners only onboarding_leads"
  ON public.onboarding_leads FOR ALL TO authenticated
  USING (public.is_platform_owner()) WITH CHECK (public.is_platform_owner());
