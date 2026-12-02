-- ============================================================================
-- Fix: Cast auth.uid()::text + email fallback in RLS helpers (eliminates 404/400
-- operator mismatch on text profiles.id) + wipe Rain Semester from tenant_settings
-- ============================================================================

CREATE OR REPLACE FUNCTION public.is_platform_owner()
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
DECLARE
  v_email TEXT;
  v_uid TEXT;
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN FALSE;
  END IF;
  v_uid := auth.uid()::text;
  v_email := lower(COALESCE(auth.jwt() ->> 'email', ''));
  RETURN EXISTS (
    SELECT 1
    FROM public.platform_owners po
    WHERE po.status = 'ACTIVE'
      AND (
        po.auth_user_id::text = v_uid
        OR (v_email <> '' AND lower(po.email) = v_email)
      )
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
  v_uid TEXT;
  v_email TEXT;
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

  -- Priority 3: Profiles table matched by auth.uid()::text OR email
  v_uid := auth.uid()::text;
  v_email := lower(COALESCE(auth.jwt() ->> 'email', ''));
  SELECT NULLIF(trim(p.college_id), '')
  INTO v_cid
  FROM public.profiles p
  WHERE p.id::text = v_uid
     OR (v_email <> '' AND lower(p.email) = v_email)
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
  v_uid TEXT;
  v_email TEXT;
BEGIN
  IF public.is_platform_owner() THEN
    RETURN TRUE;
  END IF;
  IF auth.uid() IS NULL THEN
    RETURN FALSE;
  END IF;

  v_uid := auth.uid()::text;
  v_email := lower(COALESCE(auth.jwt() ->> 'email', ''));

  v_role := upper(COALESCE(
    NULLIF(auth.jwt() -> 'app_metadata' ->> 'role', ''),
    NULLIF(auth.jwt() -> 'user_metadata' ->> 'role', ''),
    (
      SELECT p.role
      FROM public.profiles p
      WHERE p.id::text = v_uid OR (v_email <> '' AND lower(p.email) = v_email)
      LIMIT 1
    ),
    ''
  ));

  RETURN v_role IN ('SADMIN', 'PROVOST', 'BURSAR', 'REGISTRAR');
END;
$$;

-- Wipe Rain Semester / Harmattan Semester from tenant_settings across all schools
UPDATE public.tenant_settings
SET
  active_semester = 'First Semester',
  academic_semesters = ARRAY['First Semester', 'Second Semester']
WHERE active_semester ILIKE '%rain%'
   OR active_semester ILIKE '%harmattan%'
   OR array_to_string(academic_semesters, ',') ILIKE '%rain%'
   OR array_to_string(academic_semesters, ',') ILIKE '%harmattan%';

-- Reload PostgREST schema cache cleanly
NOTIFY pgrst, 'reload schema';
