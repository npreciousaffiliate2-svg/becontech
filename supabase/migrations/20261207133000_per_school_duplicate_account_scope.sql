-- Migration: 20261207133000_per_school_duplicate_account_scope.sql
-- Enforces strictly per-school (college_id) duplicate account checks across candidates, students, and profiles,
-- and replaces legacy platform-wide email/auth_user_id unique constraints on profiles with per-school unique constraints.

-- 1. Drop obsolete non-tenant-scoped overloads
DROP FUNCTION IF EXISTS public.check_existing_account(TEXT, TEXT, TEXT);
DROP FUNCTION IF EXISTS public.submit_admission_application(
  TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, JSONB, TEXT, TEXT, BOOLEAN, TEXT, TEXT
);

-- 2. Scope profiles uniqueness per school (college_id) instead of globally across all schools
ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_email_key;
DROP INDEX IF EXISTS public.profiles_email_key;
ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_auth_user_id_key;
DROP INDEX IF EXISTS public.profiles_auth_user_id_key;

CREATE UNIQUE INDEX IF NOT EXISTS profiles_college_email_uidx
  ON public.profiles (college_id, lower(trim(email)))
  WHERE email IS NOT NULL AND trim(email) <> '';

CREATE UNIQUE INDEX IF NOT EXISTS profiles_college_auth_user_uidx
  ON public.profiles (college_id, auth_user_id)
  WHERE auth_user_id IS NOT NULL;

-- 3. Strictly per-school duplicate account check RPC
CREATE OR REPLACE FUNCTION public.check_existing_account(
  p_email TEXT DEFAULT NULL,
  p_phone TEXT DEFAULT NULL,
  p_one_id TEXT DEFAULT NULL,
  p_college_id TEXT DEFAULT 'bethsaida'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_college TEXT := COALESCE(NULLIF(lower(trim(p_college_id)), ''), 'bethsaida');
  v_email TEXT := lower(trim(coalesce(p_email, '')));
  v_phone TEXT := regexp_replace(coalesce(p_phone, ''), '[^0-9]', '', 'g');
  v_phone_tail TEXT := CASE WHEN length(v_phone) >= 10 THEN right(v_phone, 10) ELSE '' END;
  v_one_id TEXT := lower(trim(coalesce(p_one_id, '')));
  v_cand JSONB;
  v_student_matric TEXT;
  v_profile_email TEXT;
BEGIN
  IF v_email = '' AND v_phone_tail = '' AND v_one_id = '' THEN
    RETURN jsonb_build_object('exists', false);
  END IF;

  -- 1) Check existing admission candidates STRICTLY within this school tenant
  SELECT payload INTO v_cand
  FROM public.operational_records
  WHERE college_id = v_college
    AND record_kind = 'admissions.candidates'
    AND (
      (v_email <> '' AND lower(trim(coalesce(payload->>'email', ''))) = v_email)
      OR (v_one_id <> '' AND lower(trim(coalesce(payload->>'oneIdNumber', ''))) = v_one_id)
      OR (
        v_phone_tail <> ''
        AND length(regexp_replace(coalesce(payload->>'phone', ''), '[^0-9]', '', 'g')) >= 10
        AND right(regexp_replace(coalesce(payload->>'phone', ''), '[^0-9]', '', 'g'), 10) = v_phone_tail
      )
    )
  LIMIT 1;

  IF v_cand IS NOT NULL THEN
    RETURN jsonb_build_object(
      'exists', true,
      'source', 'candidate',
      'collegeId', v_college,
      'applicationNumber', v_cand->>'applicationNumber',
      'status', v_cand->>'status'
    );
  END IF;

  -- 2) Check existing enrolled students STRICTLY within this school tenant
  SELECT matric_number INTO v_student_matric
  FROM public.students
  WHERE college_id = v_college
    AND (
      (v_email <> '' AND lower(trim(coalesce(email, ''))) = v_email)
      OR (
        v_phone_tail <> ''
        AND length(regexp_replace(coalesce(phone, ''), '[^0-9]', '', 'g')) >= 10
        AND right(regexp_replace(coalesce(phone, ''), '[^0-9]', '', 'g'), 10) = v_phone_tail
      )
    )
  LIMIT 1;

  IF v_student_matric IS NOT NULL THEN
    RETURN jsonb_build_object(
      'exists', true,
      'source', 'student',
      'collegeId', v_college,
      'applicationNumber', v_student_matric,
      'status', 'ENROLLED'
    );
  END IF;

  -- 3) Check existing portal profiles STRICTLY within this school tenant
  SELECT email INTO v_profile_email
  FROM public.profiles
  WHERE college_id = v_college
    AND (
      (v_email <> '' AND lower(trim(coalesce(email, ''))) = v_email)
      OR (
        v_phone_tail <> ''
        AND length(regexp_replace(coalesce(phone, ''), '[^0-9]', '', 'g')) >= 10
        AND right(regexp_replace(coalesce(phone, ''), '[^0-9]', '', 'g'), 10) = v_phone_tail
      )
    )
  LIMIT 1;

  IF v_profile_email IS NOT NULL THEN
    RETURN jsonb_build_object(
      'exists', true,
      'source', 'profile',
      'collegeId', v_college,
      'status', 'EXISTING_ACCOUNT'
    );
  END IF;

  RETURN jsonb_build_object('exists', false, 'collegeId', v_college);
END;
$$;

GRANT EXECUTE ON FUNCTION public.check_existing_account(TEXT, TEXT, TEXT, TEXT) TO anon, authenticated;

-- 4. Ensure RLS identity helpers prefer the caller's active school (college_id) when a user belongs to multiple schools
CREATE OR REPLACE FUNCTION public.current_app_role()
RETURNS text
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_uid text;
  v_email text;
  v_cid text;
  v_role text;
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN NULL;
  END IF;
  v_uid := auth.uid()::text;
  v_email := public.current_user_email();
  v_cid := public.current_user_college_id();

  SELECT NULLIF(trim(p.role), '')
  INTO v_role
  FROM public.profiles p
  WHERE (
      p.auth_user_id::text = v_uid
      OR p.id::text = v_uid
      OR (v_email <> '' AND lower(trim(COALESCE(p.email, ''))) = v_email)
    )
    AND (v_cid IS NULL OR p.college_id = v_cid)
  ORDER BY (
    CASE
      WHEN p.auth_user_id::text = v_uid THEN 0
      WHEN p.id::text = v_uid THEN 1
      ELSE 2
    END
  )
  LIMIT 1;

  IF v_role IS NOT NULL THEN
    RETURN v_role;
  END IF;

  RETURN NULLIF(trim(COALESCE(auth.jwt() -> 'app_metadata' ->> 'role', auth.jwt() -> 'user_metadata' ->> 'role', '')), '');
END;
$$;

CREATE OR REPLACE FUNCTION public.current_user_full_name()
RETURNS text
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_uid text;
  v_email text;
  v_cid text;
  v_name text;
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN '';
  END IF;
  v_uid := auth.uid()::text;
  v_email := public.current_user_email();
  v_cid := public.current_user_college_id();

  SELECT NULLIF(trim(p.full_name), '')
  INTO v_name
  FROM public.profiles p
  WHERE (
      p.auth_user_id::text = v_uid
      OR p.id::text = v_uid
      OR (v_email <> '' AND lower(trim(COALESCE(p.email, ''))) = v_email)
    )
    AND (v_cid IS NULL OR p.college_id = v_cid)
  ORDER BY (
    CASE
      WHEN p.auth_user_id::text = v_uid THEN 0
      WHEN p.id::text = v_uid THEN 1
      ELSE 2
    END
  )
  LIMIT 1;

  IF v_name IS NOT NULL THEN
    RETURN v_name;
  END IF;

  RETURN trim(COALESCE(auth.jwt() -> 'user_metadata' ->> 'full_name', auth.jwt() -> 'user_metadata' ->> 'name', ''));
END;
$$;
