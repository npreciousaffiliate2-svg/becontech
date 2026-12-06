-- Comprehensive Role-Based & Row-Level Access Control across all tables and operational_records
-- Enforces strict multi-tenant (college_id) AND strict per-role / per-row isolation (zero cross-student,
-- cross-department, cross-course, or cross-domain data leakage across every school).

-- ---------------------------------------------------------------------------
-- 1. Core Identity & Scope Helpers (uid + email fallback, single-brain safe)
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.current_user_email()
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT lower(trim(COALESCE(auth.jwt() ->> 'email', '')))
$$;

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
  v_role text;
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN NULL;
  END IF;
  v_uid := auth.uid()::text;
  v_email := public.current_user_email();

  SELECT NULLIF(trim(p.role), '')
  INTO v_role
  FROM public.profiles p
  WHERE p.auth_user_id::text = v_uid
     OR p.id::text = v_uid
     OR (v_email <> '' AND lower(trim(COALESCE(p.email, ''))) = v_email)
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

  v_role := NULLIF(trim(COALESCE(auth.jwt() -> 'app_metadata' ->> 'role', auth.jwt() -> 'user_metadata' ->> 'role', '')), '');
  RETURN v_role;
END;
$$;

CREATE OR REPLACE FUNCTION public.current_role_norm()
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT CASE upper(coalesce(public.current_app_role(), ''))
    WHEN 'LECT' THEN 'INSTR'
    WHEN 'LECTURER' THEN 'INSTR'
    WHEN 'LIB' THEN 'INSTR'
    WHEN 'REGISTRAR' THEN 'REG'
    WHEN 'ADMOFF' THEN 'REG'
    WHEN 'CLINIC' THEN 'CLINSUP'
    WHEN 'EXAMOFF' THEN 'EXAM'
    WHEN 'BUR' THEN 'BURSAR'
    WHEN 'PROV' THEN 'PROVOST'
    ELSE upper(coalesce(public.current_app_role(), ''))
  END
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
  v_name text;
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN '';
  END IF;
  v_uid := auth.uid()::text;
  v_email := public.current_user_email();

  SELECT NULLIF(trim(p.full_name), '')
  INTO v_name
  FROM public.profiles p
  WHERE p.auth_user_id::text = v_uid
     OR p.id::text = v_uid
     OR (v_email <> '' AND lower(trim(COALESCE(p.email, ''))) = v_email)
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

CREATE OR REPLACE FUNCTION public.current_user_dept()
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
  v_dept text;
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN '';
  END IF;
  v_uid := auth.uid()::text;
  v_email := public.current_user_email();
  v_cid := public.current_user_college_id();

  SELECT NULLIF(upper(trim(p.department_code)), '')
  INTO v_dept
  FROM public.profiles p
  WHERE p.auth_user_id::text = v_uid
     OR p.id::text = v_uid
     OR (v_email <> '' AND lower(trim(COALESCE(p.email, ''))) = v_email)
  ORDER BY (
    CASE
      WHEN p.auth_user_id::text = v_uid THEN 0
      WHEN p.id::text = v_uid THEN 1
      ELSE 2
    END
  )
  LIMIT 1;

  IF v_dept IS NOT NULL THEN
    RETURN v_dept;
  END IF;

  -- Fallback 1: HOD email registered on registry.departments or public.departments
  IF v_email <> '' AND v_cid IS NOT NULL THEN
    SELECT NULLIF(upper(trim(o.payload ->> 'code')), '')
    INTO v_dept
    FROM public.operational_records o
    WHERE o.college_id = v_cid
      AND o.record_kind = 'registry.departments'
      AND lower(trim(COALESCE(o.payload ->> 'hodEmail', ''))) = v_email
    LIMIT 1;

    IF v_dept IS NOT NULL THEN
      RETURN v_dept;
    END IF;

    SELECT NULLIF(upper(trim(d.code)), '')
    INTO v_dept
    FROM public.departments d
    WHERE d.college_id = v_cid
      AND lower(trim(COALESCE(d.hod_email, ''))) = v_email
    LIMIT 1;

    IF v_dept IS NOT NULL THEN
      RETURN v_dept;
    END IF;

    -- Fallback 2: Staff member departmentCode by email
    SELECT NULLIF(upper(trim(o.payload ->> 'departmentCode')), '')
    INTO v_dept
    FROM public.operational_records o
    WHERE o.college_id = v_cid
      AND o.record_kind = 'staff.members'
      AND lower(trim(COALESCE(o.payload ->> 'email', ''))) = v_email
    LIMIT 1;

    IF v_dept IS NOT NULL THEN
      RETURN v_dept;
    END IF;
  END IF;

  RETURN '';
END;
$$;

CREATE OR REPLACE FUNCTION public.current_user_matric(p_college_id text DEFAULT NULL)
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
  v_matric text;
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN '';
  END IF;
  v_uid := auth.uid()::text;
  v_email := public.current_user_email();
  v_cid := COALESCE(NULLIF(trim(p_college_id), ''), public.current_user_college_id());

  SELECT NULLIF(upper(trim(p.matric_number)), '')
  INTO v_matric
  FROM public.profiles p
  WHERE p.auth_user_id::text = v_uid
     OR p.id::text = v_uid
     OR (v_email <> '' AND lower(trim(COALESCE(p.email, ''))) = v_email)
  ORDER BY (
    CASE
      WHEN p.auth_user_id::text = v_uid THEN 0
      WHEN p.id::text = v_uid THEN 1
      ELSE 2
    END
  )
  LIMIT 1;

  IF v_matric IS NOT NULL THEN
    RETURN v_matric;
  END IF;

  -- Fallback: match student by email inside college
  IF v_email <> '' AND v_cid IS NOT NULL THEN
    SELECT NULLIF(upper(trim(s.matric_number)), '')
    INTO v_matric
    FROM public.students s
    WHERE s.college_id = v_cid
      AND lower(trim(COALESCE(s.email, ''))) = v_email
    LIMIT 1;

    IF v_matric IS NOT NULL THEN
      RETURN v_matric;
    END IF;

    SELECT NULLIF(upper(trim(o.payload ->> 'matricNumber')), '')
    INTO v_matric
    FROM public.operational_records o
    WHERE o.college_id = v_cid
      AND o.record_kind = 'sis.students'
      AND lower(trim(COALESCE(o.payload ->> 'email', ''))) = v_email
    LIMIT 1;

    IF v_matric IS NOT NULL THEN
      RETURN v_matric;
    END IF;
  END IF;

  RETURN '';
END;
$$;

CREATE OR REPLACE FUNCTION public.current_matric()
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT public.current_user_matric(NULL)
$$;

CREATE OR REPLACE FUNCTION public.is_own_student_record(
  p_college_id text,
  p_matric text DEFAULT NULL,
  p_email text DEFAULT NULL,
  p_name text DEFAULT NULL
)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_matric text := public.current_user_matric(p_college_id);
  v_email text := public.current_user_email();
  v_name text := lower(trim(public.current_user_full_name()));
  t_matric text := upper(trim(COALESCE(p_matric, '')));
  t_email text := lower(trim(COALESCE(p_email, '')));
  t_name text := lower(trim(COALESCE(p_name, '')));
BEGIN
  IF v_matric <> '' AND t_matric <> '' AND v_matric = t_matric THEN
    RETURN true;
  END IF;
  IF v_email <> '' AND t_email <> '' AND v_email = t_email THEN
    RETURN true;
  END IF;
  IF v_matric = '' AND v_name <> '' AND t_name <> '' AND v_name = t_name THEN
    RETURN true;
  END IF;
  RETURN false;
END;
$$;

CREATE OR REPLACE FUNCTION public.strip_academic_title(p_raw text)
RETURNS text
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT trim(
    regexp_replace(
      lower(COALESCE(p_raw, '')),
      '^(prof\.?|dr\.?|mr\.?|mrs\.?|ms\.?|engr\.?|pharm\.?|rn|chief)\s+',
      '',
      'gi'
    )
  )
$$;

CREATE OR REPLACE FUNCTION public.is_course_in_dept(
  p_college_id text,
  p_course_code text,
  p_dept text
)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_code text := upper(trim(COALESCE(p_course_code, '')));
  v_dept text := upper(trim(COALESCE(p_dept, '')));
BEGIN
  IF v_code = '' OR v_dept = '' OR p_college_id IS NULL THEN
    RETURN false;
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.operational_records o
    WHERE o.college_id = p_college_id
      AND o.record_kind = 'registry.courses'
      AND (upper(trim(o.id)) = v_code OR upper(trim(COALESCE(o.payload ->> 'code', ''))) = v_code)
      AND upper(trim(COALESCE(o.payload ->> 'departmentCode', ''))) = v_dept
  ) THEN
    RETURN true;
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.courses c
    WHERE c.college_id = p_college_id
      AND upper(trim(c.code)) = v_code
      AND upper(trim(COALESCE(c.department_code, ''))) = v_dept
  ) THEN
    RETURN true;
  END IF;

  -- Prefix convention fallback (e.g. CHE 101 belongs to CHE)
  IF v_code ~ ('^' || v_dept || '(\s|[0-9]|$)') THEN
    RETURN true;
  END IF;

  RETURN false;
END;
$$;

CREATE OR REPLACE FUNCTION public.is_assigned_course_lecturer(
  p_college_id text,
  p_course_code text
)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_code text := upper(trim(COALESCE(p_course_code, '')));
  v_name text := public.strip_academic_title(public.current_user_full_name());
  v_raw_name text := lower(trim(public.current_user_full_name()));
  v_email text := public.current_user_email();
BEGIN
  IF v_code = '' OR p_college_id IS NULL THEN
    RETURN false;
  END IF;
  IF v_name = '' AND v_email = '' THEN
    RETURN false;
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.operational_records o
    WHERE o.college_id = p_college_id
      AND o.record_kind = 'registry.courses'
      AND (upper(trim(o.id)) = v_code OR upper(trim(COALESCE(o.payload ->> 'code', ''))) = v_code)
      AND (
        (v_email <> '' AND lower(trim(COALESCE(o.payload ->> 'lecturerEmail', o.payload ->> 'lecturer', ''))) = v_email)
        OR (
          v_name <> '' AND (
            public.strip_academic_title(o.payload ->> 'lecturer') = v_name
            OR lower(trim(COALESCE(o.payload ->> 'lecturer', ''))) LIKE '%' || v_name || '%'
            OR (v_raw_name <> '' AND lower(trim(COALESCE(o.payload ->> 'lecturer', ''))) = v_raw_name)
          )
        )
      )
  ) THEN
    RETURN true;
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.courses c
    WHERE c.college_id = p_college_id
      AND upper(trim(c.code)) = v_code
      AND (
        (v_email <> '' AND lower(trim(COALESCE(c.lecturer, ''))) = v_email)
        OR (
          v_name <> '' AND (
            public.strip_academic_title(c.lecturer) = v_name
            OR lower(trim(COALESCE(c.lecturer, ''))) LIKE '%' || v_name || '%'
          )
        )
      )
  ) THEN
    RETURN true;
  END IF;

  RETURN false;
END;
$$;

CREATE OR REPLACE FUNCTION public.is_student_in_lecturer_scope(
  p_college_id text,
  p_dept text
)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_dept text := upper(trim(COALESCE(p_dept, '')));
  v_user_dept text := public.current_user_dept();
BEGIN
  IF v_dept = '' OR p_college_id IS NULL THEN
    RETURN false;
  END IF;
  IF v_user_dept <> '' AND v_dept = v_user_dept THEN
    RETURN true;
  END IF;

  -- Also allow if the lecturer teaches any course belonging to that department
  IF EXISTS (
    SELECT 1
    FROM public.operational_records o
    WHERE o.college_id = p_college_id
      AND o.record_kind = 'registry.courses'
      AND upper(trim(COALESCE(o.payload ->> 'departmentCode', ''))) = v_dept
      AND public.is_assigned_course_lecturer(p_college_id, COALESCE(o.payload ->> 'code', o.id))
  ) THEN
    RETURN true;
  END IF;

  RETURN EXISTS (
    SELECT 1
    FROM public.courses c
    WHERE c.college_id = p_college_id
      AND upper(trim(COALESCE(c.department_code, ''))) = v_dept
      AND public.is_assigned_course_lecturer(p_college_id, c.code)
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.is_course_writable_by_lecturer(
  p_college_id text,
  p_course_code text
)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_code text := upper(trim(COALESCE(p_course_code, '')));
  v_status text;
BEGIN
  IF v_code = '' OR p_college_id IS NULL THEN
    RETURN false;
  END IF;

  SELECT upper(trim(COALESCE(o.payload ->> 'status', 'DRAFT')))
  INTO v_status
  FROM public.operational_records o
  WHERE o.college_id = p_college_id
    AND o.record_kind = 'academics.workflow'
    AND (upper(trim(o.id)) = v_code OR upper(trim(COALESCE(o.payload ->> 'courseCode', ''))) = v_code)
  LIMIT 1;

  IF v_status IS NULL OR v_status = 'DRAFT' THEN
    RETURN true;
  END IF;

  RETURN false;
END;
$$;

CREATE OR REPLACE FUNCTION public.is_course_published_for_student(
  p_college_id text,
  p_course_code text
)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_code text := upper(trim(COALESCE(p_course_code, '')));
BEGIN
  IF p_college_id IS NULL THEN
    RETURN false;
  END IF;

  -- Legacy compatibility: if a school has not initialized any workflow states yet,
  -- only require row-level student ownership (checked separately).
  IF NOT EXISTS (
    SELECT 1
    FROM public.operational_records o
    WHERE o.college_id = p_college_id
      AND o.record_kind = 'academics.workflow'
  ) THEN
    RETURN true;
  END IF;

  IF v_code = '' THEN
    RETURN false;
  END IF;

  RETURN EXISTS (
    SELECT 1
    FROM public.operational_records o
    WHERE o.college_id = p_college_id
      AND o.record_kind = 'academics.workflow'
      AND (upper(trim(o.id)) = v_code OR upper(trim(COALESCE(o.payload ->> 'courseCode', ''))) = v_code)
      AND upper(trim(COALESCE(o.payload ->> 'status', ''))) = 'PUBLISHED'
  );
END;
$$;

-- ---------------------------------------------------------------------------
-- 2. Unified Row-Level & Role-Level Gate for operational_records
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.can_access_record_kind(
  p_college_id text,
  p_kind text,
  p_write boolean,
  p_payload jsonb DEFAULT '{}'::jsonb
)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  r text := public.current_role_norm();
  v_dept text := public.current_user_dept();
  v_course text := upper(trim(COALESCE(p_payload ->> 'courseCode', p_payload ->> 'code', '')));
  v_row_dept text := upper(trim(COALESCE(p_payload ->> 'departmentCode', p_payload ->> 'department', '')));
  v_matric text := COALESCE(p_payload ->> 'matricNumber', p_payload ->> 'matricNo', p_payload ->> 'applicationNumber', '');
  v_email text := COALESCE(p_payload ->> 'studentEmail', p_payload ->> 'email', '');
  v_name text := COALESCE(p_payload ->> 'studentName', p_payload ->> 'fullName', p_payload ->> 'reportedBy', '');
  exec_roles text[] := ARRAY['SADMIN', 'PROVOST', 'REG', 'BURSAR'];
  finance_roles text[] := ARRAY['SADMIN', 'PROVOST', 'BURSAR'];
  academic_admin_roles text[] := ARRAY['SADMIN', 'PROVOST', 'REG', 'EXAM'];
  staff_roles text[] := ARRAY['SADMIN', 'PROVOST', 'BURSAR', 'REG', 'EXAM', 'HOD', 'INSTR', 'CLINSUP'];
  is_stu boolean := (r IN ('STU', 'SPON'));
BEGIN
  IF public.is_platform_owner() THEN
    RETURN true;
  END IF;
  IF r = '' THEN
    RETURN false;
  END IF;

  -- Registry & personal avatars
  IF p_kind = 'registry.avatars' THEN
    RETURN true;
  END IF;
  IF p_kind LIKE 'registry.%' THEN
    IF NOT p_write THEN
      RETURN true;
    END IF;
    IF r = ANY (ARRAY['SADMIN', 'PROVOST', 'REG']) THEN
      RETURN true;
    END IF;
    IF r = 'HOD' AND p_kind = 'registry.courses' THEN
      RETURN v_dept <> '' AND (v_row_dept = v_dept OR public.is_course_in_dept(p_college_id, v_course, v_dept));
    END IF;
    RETURN false;
  END IF;

  -- Support FAQ / Office Contacts (public within tenant for reading)
  IF p_kind IN ('support.contacts', 'support.faqs') THEN
    IF NOT p_write THEN
      RETURN true;
    END IF;
    RETURN r = ANY (exec_roles);
  END IF;

  -- Communications
  IF p_kind LIKE 'comms.%' THEN
    IF (NOT p_write) AND p_kind = 'comms.notices' THEN
      RETURN true;
    END IF;
    RETURN r = ANY (exec_roles);
  END IF;

  -- Staff HR, Payroll, Leave, Licensing
  IF p_kind LIKE 'staff.%' THEN
    IF r = ANY (exec_roles) THEN
      RETURN true;
    END IF;
    IF (NOT p_write) AND r = 'HOD' THEN
      RETURN v_dept <> '' AND (
        v_row_dept = v_dept
        OR lower(trim(COALESCE(p_payload ->> 'email', ''))) = public.current_user_email()
      );
    END IF;
    RETURN false;
  END IF;

  -- Inventory & Store Requisitions
  IF p_kind LIKE 'inventory.%' THEN
    IF r = ANY (exec_roles) THEN
      RETURN true;
    END IF;
    IF r = ANY (staff_roles) THEN
      IF NOT p_write THEN
        RETURN p_kind <> 'inventory.requisitions'
          OR lower(trim(COALESCE(p_payload ->> 'requestedBy', ''))) = lower(trim(public.current_user_full_name()))
          OR (v_dept <> '' AND upper(trim(COALESCE(p_payload ->> 'departmentName', ''))) LIKE '%' || v_dept || '%');
      END IF;
      RETURN p_kind = 'inventory.requisitions';
    END IF;
    RETURN false;
  END IF;

  -- Bursary & Fees
  IF p_kind IN ('bursary.fee_items', 'bursary.fees') THEN
    IF NOT p_write THEN
      RETURN true;
    END IF;
    RETURN r = ANY (finance_roles);
  END IF;
  IF p_kind = 'bursary.debtors' THEN
    RETURN r = ANY (finance_roles);
  END IF;
  IF p_kind LIKE 'bursary.%' THEN
    IF r = ANY (finance_roles) THEN
      RETURN true;
    END IF;
    IF is_stu THEN
      RETURN public.is_own_student_record(p_college_id, v_matric, v_email, v_name);
    END IF;
    RETURN false;
  END IF;

  -- Regulatory Reports
  IF p_kind LIKE 'reports.%' THEN
    IF r = ANY (ARRAY['SADMIN', 'PROVOST', 'REG', 'BURSAR', 'EXAM']) THEN
      RETURN true;
    END IF;
    IF r = 'HOD' THEN
      RETURN v_row_dept = '' OR (v_dept <> '' AND v_row_dept = v_dept);
    END IF;
    RETURN false;
  END IF;

  -- SIS Students Directory
  IF p_kind = 'sis.students' THEN
    IF r = ANY (ARRAY['SADMIN', 'PROVOST', 'REG', 'BURSAR']) THEN
      RETURN true;
    END IF;
    IF (NOT p_write) AND r IN ('EXAM', 'CLINSUP') THEN
      RETURN true;
    END IF;
    IF (NOT p_write) AND r = 'HOD' THEN
      RETURN v_dept <> '' AND v_row_dept = v_dept;
    END IF;
    IF (NOT p_write) AND r = 'INSTR' THEN
      RETURN public.is_student_in_lecturer_scope(p_college_id, v_row_dept);
    END IF;
    IF (NOT p_write) AND is_stu THEN
      RETURN public.is_own_student_record(p_college_id, v_matric, v_email, v_name);
    END IF;
    RETURN false;
  END IF;

  -- Academic Scores
  IF p_kind = 'academics.scores' THEN
    IF r = ANY (academic_admin_roles) THEN
      RETURN true;
    END IF;
    IF r = 'HOD' THEN
      IF NOT (
        v_dept <> '' AND (
          public.is_course_in_dept(p_college_id, v_course, v_dept)
          OR public.is_assigned_course_lecturer(p_college_id, v_course)
        )
      ) THEN
        RETURN false;
      END IF;
      IF NOT p_write THEN
        RETURN true;
      END IF;
      RETURN upper(trim(COALESCE(p_payload ->> 'status', 'DRAFT'))) IN ('DRAFT', 'SUBMITTED', 'HOD_APPROVED');
    END IF;
    IF r = 'INSTR' THEN
      IF NOT public.is_assigned_course_lecturer(p_college_id, v_course) THEN
        RETURN false;
      END IF;
      IF NOT p_write THEN
        RETURN true;
      END IF;
      RETURN public.is_course_writable_by_lecturer(p_college_id, v_course);
    END IF;
    IF (NOT p_write) AND is_stu THEN
      RETURN public.is_own_student_record(p_college_id, v_matric, v_email, v_name)
        AND public.is_course_published_for_student(p_college_id, v_course);
    END IF;
    RETURN false;
  END IF;

  -- Academic Workflow Stages
  IF p_kind = 'academics.workflow' THEN
    IF r = ANY (academic_admin_roles) THEN
      RETURN true;
    END IF;
    IF r = 'HOD' THEN
      IF NOT (
        v_dept <> '' AND (
          public.is_course_in_dept(p_college_id, v_course, v_dept)
          OR public.is_assigned_course_lecturer(p_college_id, v_course)
        )
      ) THEN
        RETURN false;
      END IF;
      IF NOT p_write THEN
        RETURN true;
      END IF;
      RETURN upper(trim(COALESCE(p_payload ->> 'status', 'DRAFT'))) IN ('DRAFT', 'SUBMITTED', 'HOD_APPROVED');
    END IF;
    IF r = 'INSTR' THEN
      IF NOT public.is_assigned_course_lecturer(p_college_id, v_course) THEN
        RETURN false;
      END IF;
      IF NOT p_write THEN
        RETURN true;
      END IF;
      RETURN upper(trim(COALESCE(p_payload ->> 'status', 'DRAFT'))) IN ('DRAFT', 'SUBMITTED');
    END IF;
    IF (NOT p_write) AND is_stu THEN
      RETURN upper(trim(COALESCE(p_payload ->> 'status', ''))) = 'PUBLISHED';
    END IF;
    RETURN false;
  END IF;

  -- Admissions
  IF p_kind = 'admissions.candidates' THEN
    IF r = ANY (ARRAY['SADMIN', 'PROVOST', 'REG']) THEN
      RETURN true;
    END IF;
    IF (NOT p_write) AND r = 'EXAM' THEN
      RETURN true;
    END IF;
    IF (NOT p_write) AND r = 'HOD' THEN
      RETURN v_dept <> '' AND (
        v_row_dept = v_dept
        OR upper(trim(COALESCE(p_payload ->> 'programmeCode', ''))) LIKE v_dept || '%'
      );
    END IF;
    IF is_stu THEN
      RETURN public.is_own_student_record(p_college_id, v_matric, v_email, v_name);
    END IF;
    RETURN false;
  END IF;
  IF p_kind = 'admissions.entrance_questions' THEN
    IF r = ANY (academic_admin_roles) THEN
      RETURN true;
    END IF;
    IF (NOT p_write) AND (r = 'HOD' OR is_stu) THEN
      RETURN true;
    END IF;
    RETURN false;
  END IF;

  -- Attendance Roster & Waivers
  IF p_kind = 'attendance.roster' THEN
    IF r = ANY (academic_admin_roles) THEN
      RETURN true;
    END IF;
    IF (NOT p_write) AND r = 'CLINSUP' THEN
      RETURN true;
    END IF;
    IF r = 'HOD' THEN
      RETURN v_dept <> '' AND (v_row_dept = v_dept OR public.is_course_in_dept(p_college_id, v_course, v_dept));
    END IF;
    IF r = 'INSTR' THEN
      IF v_course <> '' THEN
        RETURN public.is_assigned_course_lecturer(p_college_id, v_course);
      END IF;
      RETURN public.is_student_in_lecturer_scope(p_college_id, v_row_dept);
    END IF;
    IF (NOT p_write) AND is_stu THEN
      RETURN public.is_own_student_record(p_college_id, v_matric, v_email, v_name);
    END IF;
    RETURN false;
  END IF;
  IF p_kind = 'attendance.waivers' THEN
    IF r = ANY (academic_admin_roles) THEN
      RETURN true;
    END IF;
    IF r = 'HOD' THEN
      RETURN v_dept <> '' AND (v_row_dept = v_dept OR public.is_course_in_dept(p_college_id, v_course, v_dept));
    END IF;
    IF r = 'INSTR' THEN
      RETURN (v_course <> '' AND public.is_assigned_course_lecturer(p_college_id, v_course))
        OR public.is_student_in_lecturer_scope(p_college_id, v_row_dept);
    END IF;
    IF is_stu THEN
      RETURN public.is_own_student_record(p_college_id, v_matric, v_email, v_name);
    END IF;
    RETURN false;
  END IF;

  -- Clinical Postings & Partner Sites
  IF p_kind = 'clinical.sites' THEN
    IF r = ANY (ARRAY['SADMIN', 'PROVOST', 'REG', 'CLINSUP']) THEN
      RETURN true;
    END IF;
    IF (NOT p_write) AND (r IN ('EXAM', 'HOD') OR is_stu) THEN
      RETURN true;
    END IF;
    RETURN false;
  END IF;
  IF p_kind = 'clinical.allocations' THEN
    IF r = ANY (ARRAY['SADMIN', 'PROVOST', 'REG', 'CLINSUP']) THEN
      RETURN true;
    END IF;
    IF r = 'HOD' THEN
      RETURN v_dept <> '' AND v_row_dept = v_dept;
    END IF;
    IF (NOT p_write) AND is_stu THEN
      RETURN public.is_own_student_record(p_college_id, v_matric, v_email, v_name);
    END IF;
    RETURN false;
  END IF;

  -- Hostels & Accommodation
  IF p_kind = 'hostels.halls' THEN
    IF r = ANY (exec_roles) THEN
      RETURN true;
    END IF;
    RETURN (NOT p_write) AND is_stu;
  END IF;
  IF p_kind = 'hostels.rooms' THEN
    RETURN r = ANY (exec_roles);
  END IF;
  IF p_kind = 'hostels.allocations' THEN
    IF r = ANY (exec_roles) THEN
      RETURN true;
    END IF;
    IF (NOT p_write) AND is_stu THEN
      RETURN public.is_own_student_record(p_college_id, v_matric, v_email, v_name);
    END IF;
    RETURN false;
  END IF;
  IF p_kind = 'hostels.maintenance' THEN
    IF r = ANY (exec_roles) THEN
      RETURN true;
    END IF;
    IF is_stu THEN
      RETURN public.is_own_student_record(p_college_id, v_matric, v_email, v_name);
    END IF;
    RETURN false;
  END IF;

  -- E-Learning & CBT
  IF p_kind IN ('learning.materials', 'learning.questions', 'learning.tests') THEN
    IF r = ANY (academic_admin_roles) THEN
      RETURN true;
    END IF;
    IF r = 'HOD' THEN
      RETURN v_dept <> '' AND (
        v_course = '' OR public.is_course_in_dept(p_college_id, v_course, v_dept)
      );
    END IF;
    IF r = 'INSTR' THEN
      RETURN v_course <> '' AND public.is_assigned_course_lecturer(p_college_id, v_course);
    END IF;
    IF (NOT p_write) AND is_stu THEN
      RETURN true;
    END IF;
    RETURN false;
  END IF;
  IF p_kind LIKE 'learning.%' THEN
    -- Covers learning.attempts and any student assessment records
    IF r = ANY (academic_admin_roles) THEN
      RETURN true;
    END IF;
    IF (NOT p_write) AND r = 'HOD' THEN
      RETURN v_dept <> '' AND (
        v_course = '' OR public.is_course_in_dept(p_college_id, v_course, v_dept)
      );
    END IF;
    IF r = 'INSTR' THEN
      RETURN v_course <> '' AND public.is_assigned_course_lecturer(p_college_id, v_course);
    END IF;
    IF is_stu THEN
      RETURN public.is_own_student_record(p_college_id, v_matric, v_email, v_name);
    END IF;
    RETURN false;
  END IF;

  -- Timetable & Venues
  IF p_kind LIKE 'timetable.%' THEN
    IF NOT p_write THEN
      RETURN r = ANY (staff_roles) OR is_stu;
    END IF;
    IF r = ANY (academic_admin_roles) THEN
      RETURN true;
    END IF;
    IF r = 'HOD' THEN
      RETURN v_dept <> '' AND (
        v_row_dept = v_dept
        OR (v_course <> '' AND public.is_course_in_dept(p_college_id, v_course, v_dept))
      );
    END IF;
    RETURN false;
  END IF;

  -- Fail-closed for any unclassified record_kind (executives only)
  RETURN r = ANY (exec_roles);
END;
$$;

-- Keep 2-arg signature delegating cleanly for any legacy caller
CREATE OR REPLACE FUNCTION public.can_access_record_kind(p_kind text, p_write boolean)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT public.can_access_record_kind(public.current_user_college_id(), p_kind, p_write, '{}'::jsonb)
$$;

-- Rebind operational_records policies with (college_id, record_kind, write, payload)
DROP POLICY IF EXISTS "operational_records_select" ON public.operational_records;
DROP POLICY IF EXISTS "operational_records_insert" ON public.operational_records;
DROP POLICY IF EXISTS "operational_records_update" ON public.operational_records;
DROP POLICY IF EXISTS "operational_records_delete" ON public.operational_records;

CREATE POLICY "operational_records_select" ON public.operational_records
  FOR SELECT TO authenticated
  USING (
    public.is_platform_owner()
    OR (
      college_id = public.current_user_college_id()
      AND public.can_access_record_kind(college_id, record_kind, false, payload)
    )
  );

CREATE POLICY "operational_records_insert" ON public.operational_records
  FOR INSERT TO authenticated
  WITH CHECK (
    public.is_platform_owner()
    OR (
      college_id = public.current_user_college_id()
      AND public.can_access_record_kind(college_id, record_kind, true, payload)
    )
  );

CREATE POLICY "operational_records_update" ON public.operational_records
  FOR UPDATE TO authenticated
  USING (
    public.is_platform_owner()
    OR (
      college_id = public.current_user_college_id()
      AND public.can_access_record_kind(college_id, record_kind, true, payload)
    )
  )
  WITH CHECK (
    public.is_platform_owner()
    OR (
      college_id = public.current_user_college_id()
      AND public.can_access_record_kind(college_id, record_kind, true, payload)
    )
  );

CREATE POLICY "operational_records_delete" ON public.operational_records
  FOR DELETE TO authenticated
  USING (
    public.is_platform_owner()
    OR (
      college_id = public.current_user_college_id()
      AND public.can_access_record_kind(college_id, record_kind, true, payload)
    )
  );

-- ---------------------------------------------------------------------------
-- 3. Tighten All Legacy Relational Tables (No Cross-Student / Cross-Role Leaks)
-- ---------------------------------------------------------------------------

-- students
DROP POLICY IF EXISTS "Strict tenant isolation" ON public.students;
CREATE POLICY "students_select_scoped" ON public.students
  FOR SELECT TO authenticated
  USING (
    public.is_platform_owner()
    OR (
      college_id = public.current_user_college_id()
      AND (
        public.current_role_norm() = ANY (ARRAY['SADMIN', 'PROVOST', 'REG', 'BURSAR', 'EXAM', 'CLINSUP'])
        OR (public.current_role_norm() = 'HOD' AND upper(trim(COALESCE(department_code, ''))) = public.current_user_dept() AND public.current_user_dept() <> '')
        OR (public.current_role_norm() = 'INSTR' AND public.is_student_in_lecturer_scope(college_id, department_code))
        OR (public.current_role_norm() IN ('STU', 'SPON') AND public.is_own_student_record(college_id, matric_number, email, full_name))
      )
    )
  );
CREATE POLICY "students_write_exec" ON public.students
  FOR ALL TO authenticated
  USING (
    public.is_platform_owner()
    OR (college_id = public.current_user_college_id() AND public.current_role_norm() = ANY (ARRAY['SADMIN', 'PROVOST', 'REG', 'BURSAR']))
  )
  WITH CHECK (
    public.is_platform_owner()
    OR (college_id = public.current_user_college_id() AND public.current_role_norm() = ANY (ARRAY['SADMIN', 'PROVOST', 'REG', 'BURSAR']))
  );

-- student_ledgers
DROP POLICY IF EXISTS "Strict tenant isolation" ON public.student_ledgers;
CREATE POLICY "student_ledgers_select_scoped" ON public.student_ledgers
  FOR SELECT TO authenticated
  USING (
    public.is_platform_owner()
    OR (
      college_id = public.current_user_college_id()
      AND (
        public.current_role_norm() = ANY (ARRAY['SADMIN', 'PROVOST', 'BURSAR'])
        OR (public.current_role_norm() IN ('STU', 'SPON') AND public.is_own_student_record(college_id, matric_number, NULL, NULL))
      )
    )
  );
CREATE POLICY "student_ledgers_insert_scoped" ON public.student_ledgers
  FOR INSERT TO authenticated
  WITH CHECK (
    public.is_platform_owner()
    OR (
      college_id = public.current_user_college_id()
      AND (
        public.current_role_norm() = ANY (ARRAY['SADMIN', 'PROVOST', 'BURSAR'])
        OR (public.current_role_norm() IN ('STU', 'SPON') AND public.is_own_student_record(college_id, matric_number, NULL, NULL))
      )
    )
  );
CREATE POLICY "student_ledgers_modify_finance" ON public.student_ledgers
  FOR UPDATE TO authenticated
  USING (public.is_platform_owner() OR (college_id = public.current_user_college_id() AND public.current_role_norm() = ANY (ARRAY['SADMIN', 'PROVOST', 'BURSAR'])))
  WITH CHECK (public.is_platform_owner() OR (college_id = public.current_user_college_id() AND public.current_role_norm() = ANY (ARRAY['SADMIN', 'PROVOST', 'BURSAR'])));
CREATE POLICY "student_ledgers_delete_finance" ON public.student_ledgers
  FOR DELETE TO authenticated
  USING (public.is_platform_owner() OR (college_id = public.current_user_college_id() AND public.current_role_norm() = ANY (ARRAY['SADMIN', 'PROVOST', 'BURSAR'])));

-- official_receipts
DROP POLICY IF EXISTS "Strict tenant isolation" ON public.official_receipts;
CREATE POLICY "official_receipts_select_scoped" ON public.official_receipts
  FOR SELECT TO authenticated
  USING (
    public.is_platform_owner()
    OR (
      college_id = public.current_user_college_id()
      AND (
        public.current_role_norm() = ANY (ARRAY['SADMIN', 'PROVOST', 'BURSAR'])
        OR (public.current_role_norm() IN ('STU', 'SPON') AND public.is_own_student_record(college_id, matric_number, NULL, student_name))
      )
    )
  );
CREATE POLICY "official_receipts_insert_scoped" ON public.official_receipts
  FOR INSERT TO authenticated
  WITH CHECK (
    public.is_platform_owner()
    OR (
      college_id = public.current_user_college_id()
      AND (
        public.current_role_norm() = ANY (ARRAY['SADMIN', 'PROVOST', 'BURSAR'])
        OR (public.current_role_norm() IN ('STU', 'SPON') AND public.is_own_student_record(college_id, matric_number, NULL, student_name))
      )
    )
  );
CREATE POLICY "official_receipts_modify_finance" ON public.official_receipts
  FOR UPDATE TO authenticated
  USING (public.is_platform_owner() OR (college_id = public.current_user_college_id() AND public.current_role_norm() = ANY (ARRAY['SADMIN', 'PROVOST', 'BURSAR'])))
  WITH CHECK (public.is_platform_owner() OR (college_id = public.current_user_college_id() AND public.current_role_norm() = ANY (ARRAY['SADMIN', 'PROVOST', 'BURSAR'])));
CREATE POLICY "official_receipts_delete_finance" ON public.official_receipts
  FOR DELETE TO authenticated
  USING (public.is_platform_owner() OR (college_id = public.current_user_college_id() AND public.current_role_norm() = ANY (ARRAY['SADMIN', 'PROVOST', 'BURSAR'])));

-- bank_transfer_submissions
DROP POLICY IF EXISTS "Strict tenant isolation" ON public.bank_transfer_submissions;
CREATE POLICY "bank_transfers_select_scoped" ON public.bank_transfer_submissions
  FOR SELECT TO authenticated
  USING (
    public.is_platform_owner()
    OR (
      college_id = public.current_user_college_id()
      AND (
        public.current_role_norm() = ANY (ARRAY['SADMIN', 'PROVOST', 'BURSAR'])
        OR (public.current_role_norm() IN ('STU', 'SPON') AND public.is_own_student_record(college_id, matric_number, student_email, student_name))
      )
    )
  );
CREATE POLICY "bank_transfers_insert_scoped" ON public.bank_transfer_submissions
  FOR INSERT TO authenticated
  WITH CHECK (
    public.is_platform_owner()
    OR (
      college_id = public.current_user_college_id()
      AND (
        public.current_role_norm() = ANY (ARRAY['SADMIN', 'PROVOST', 'BURSAR'])
        OR (
          public.current_role_norm() IN ('STU', 'SPON')
          AND upper(trim(COALESCE(status, 'PENDING'))) = 'PENDING'
          AND public.is_own_student_record(college_id, matric_number, student_email, student_name)
        )
      )
    )
  );
CREATE POLICY "bank_transfers_modify_finance" ON public.bank_transfer_submissions
  FOR UPDATE TO authenticated
  USING (public.is_platform_owner() OR (college_id = public.current_user_college_id() AND public.current_role_norm() = ANY (ARRAY['SADMIN', 'PROVOST', 'BURSAR'])))
  WITH CHECK (public.is_platform_owner() OR (college_id = public.current_user_college_id() AND public.current_role_norm() = ANY (ARRAY['SADMIN', 'PROVOST', 'BURSAR'])));
CREATE POLICY "bank_transfers_delete_finance" ON public.bank_transfer_submissions
  FOR DELETE TO authenticated
  USING (public.is_platform_owner() OR (college_id = public.current_user_college_id() AND public.current_role_norm() = ANY (ARRAY['SADMIN', 'PROVOST', 'BURSAR'])));

-- audit_logs (executives read; any authenticated school member may append; immutable)
DROP POLICY IF EXISTS "Strict tenant isolation" ON public.audit_logs;
CREATE POLICY "audit_logs_select_exec" ON public.audit_logs
  FOR SELECT TO authenticated
  USING (
    public.is_platform_owner()
    OR (college_id = public.current_user_college_id() AND public.current_role_norm() = ANY (ARRAY['SADMIN', 'PROVOST', 'BURSAR', 'REG']))
  );
CREATE POLICY "audit_logs_insert_tenant" ON public.audit_logs
  FOR INSERT TO authenticated
  WITH CHECK (
    public.is_platform_owner()
    OR college_id = public.current_user_college_id()
  );

-- clinical_postings
DROP POLICY IF EXISTS "Strict tenant isolation" ON public.clinical_postings;
CREATE POLICY "clinical_postings_select_scoped" ON public.clinical_postings
  FOR SELECT TO authenticated
  USING (
    public.is_platform_owner()
    OR (
      college_id = public.current_user_college_id()
      AND (
        public.current_role_norm() = ANY (ARRAY['SADMIN', 'PROVOST', 'REG', 'CLINSUP', 'HOD'])
        OR (public.current_role_norm() IN ('STU', 'SPON') AND public.is_own_student_record(college_id, matric_number, NULL, student_name))
      )
    )
  );
CREATE POLICY "clinical_postings_write_scoped" ON public.clinical_postings
  FOR ALL TO authenticated
  USING (
    public.is_platform_owner()
    OR (college_id = public.current_user_college_id() AND public.current_role_norm() = ANY (ARRAY['SADMIN', 'PROVOST', 'REG', 'CLINSUP', 'HOD']))
  )
  WITH CHECK (
    public.is_platform_owner()
    OR (college_id = public.current_user_college_id() AND public.current_role_norm() = ANY (ARRAY['SADMIN', 'PROVOST', 'REG', 'CLINSUP', 'HOD']))
  );

-- hostel_allocations
DROP POLICY IF EXISTS "Strict tenant isolation" ON public.hostel_allocations;
CREATE POLICY "hostel_allocations_select_scoped" ON public.hostel_allocations
  FOR SELECT TO authenticated
  USING (
    public.is_platform_owner()
    OR (
      college_id = public.current_user_college_id()
      AND (
        public.current_role_norm() = ANY (ARRAY['SADMIN', 'PROVOST', 'REG', 'BURSAR'])
        OR (public.current_role_norm() IN ('STU', 'SPON') AND public.is_own_student_record(college_id, matric_number, NULL, occupant_name))
      )
    )
  );
CREATE POLICY "hostel_allocations_write_exec" ON public.hostel_allocations
  FOR ALL TO authenticated
  USING (
    public.is_platform_owner()
    OR (college_id = public.current_user_college_id() AND public.current_role_norm() = ANY (ARRAY['SADMIN', 'PROVOST', 'REG', 'BURSAR']))
  )
  WITH CHECK (
    public.is_platform_owner()
    OR (college_id = public.current_user_college_id() AND public.current_role_norm() = ANY (ARRAY['SADMIN', 'PROVOST', 'REG', 'BURSAR']))
  );

-- course_scores
DROP POLICY IF EXISTS "Strict tenant isolation" ON public.course_scores;
CREATE POLICY "course_scores_select_scoped" ON public.course_scores
  FOR SELECT TO authenticated
  USING (
    public.is_platform_owner()
    OR (
      college_id = public.current_user_college_id()
      AND (
        public.current_role_norm() = ANY (ARRAY['SADMIN', 'PROVOST', 'REG', 'EXAM'])
        OR (public.current_role_norm() = 'HOD' AND public.is_course_in_dept(college_id, course_code, public.current_user_dept()))
        OR (public.current_role_norm() = 'INSTR' AND public.is_assigned_course_lecturer(college_id, course_code))
        OR (
          public.current_role_norm() IN ('STU', 'SPON')
          AND public.is_own_student_record(college_id, matric_number, NULL, NULL)
          AND public.is_course_published_for_student(college_id, course_code)
        )
      )
    )
  );
CREATE POLICY "course_scores_write_scoped" ON public.course_scores
  FOR ALL TO authenticated
  USING (
    public.is_platform_owner()
    OR (
      college_id = public.current_user_college_id()
      AND (
        public.current_role_norm() = ANY (ARRAY['SADMIN', 'PROVOST', 'REG', 'EXAM'])
        OR (public.current_role_norm() = 'HOD' AND public.is_course_in_dept(college_id, course_code, public.current_user_dept()))
        OR (public.current_role_norm() = 'INSTR' AND public.is_assigned_course_lecturer(college_id, course_code) AND public.is_course_writable_by_lecturer(college_id, course_code))
      )
    )
  )
  WITH CHECK (
    public.is_platform_owner()
    OR (
      college_id = public.current_user_college_id()
      AND (
        public.current_role_norm() = ANY (ARRAY['SADMIN', 'PROVOST', 'REG', 'EXAM'])
        OR (public.current_role_norm() = 'HOD' AND public.is_course_in_dept(college_id, course_code, public.current_user_dept()))
        OR (public.current_role_norm() = 'INSTR' AND public.is_assigned_course_lecturer(college_id, course_code) AND public.is_course_writable_by_lecturer(college_id, course_code))
      )
    )
  );

-- course_materials
DROP POLICY IF EXISTS "Strict tenant isolation" ON public.course_materials;
CREATE POLICY "course_materials_select_scoped" ON public.course_materials
  FOR SELECT TO authenticated
  USING (
    public.is_platform_owner()
    OR (
      college_id = public.current_user_college_id()
      AND (
        public.current_role_norm() = ANY (ARRAY['SADMIN', 'PROVOST', 'REG', 'EXAM', 'STU', 'SPON'])
        OR (public.current_role_norm() = 'HOD' AND (upper(trim(COALESCE(department_code, ''))) = public.current_user_dept() OR public.is_course_in_dept(college_id, course_code, public.current_user_dept())))
        OR (public.current_role_norm() = 'INSTR' AND public.is_assigned_course_lecturer(college_id, course_code))
      )
    )
  );
CREATE POLICY "course_materials_write_scoped" ON public.course_materials
  FOR ALL TO authenticated
  USING (
    public.is_platform_owner()
    OR (
      college_id = public.current_user_college_id()
      AND (
        public.current_role_norm() = ANY (ARRAY['SADMIN', 'PROVOST', 'REG', 'EXAM'])
        OR (public.current_role_norm() = 'HOD' AND (upper(trim(COALESCE(department_code, ''))) = public.current_user_dept() OR public.is_course_in_dept(college_id, course_code, public.current_user_dept())))
        OR (public.current_role_norm() = 'INSTR' AND public.is_assigned_course_lecturer(college_id, course_code))
      )
    )
  )
  WITH CHECK (
    public.is_platform_owner()
    OR (
      college_id = public.current_user_college_id()
      AND (
        public.current_role_norm() = ANY (ARRAY['SADMIN', 'PROVOST', 'REG', 'EXAM'])
        OR (public.current_role_norm() = 'HOD' AND (upper(trim(COALESCE(department_code, ''))) = public.current_user_dept() OR public.is_course_in_dept(college_id, course_code, public.current_user_dept())))
        OR (public.current_role_norm() = 'INSTR' AND public.is_assigned_course_lecturer(college_id, course_code))
      )
    )
  );

-- cbt_questions
DROP POLICY IF EXISTS "Strict tenant isolation" ON public.cbt_questions;
CREATE POLICY "cbt_questions_select_scoped" ON public.cbt_questions
  FOR SELECT TO authenticated
  USING (
    public.is_platform_owner()
    OR (
      college_id = public.current_user_college_id()
      AND (
        public.current_role_norm() = ANY (ARRAY['SADMIN', 'PROVOST', 'REG', 'EXAM', 'STU', 'SPON'])
        OR (public.current_role_norm() = 'HOD' AND public.is_course_in_dept(college_id, course_code, public.current_user_dept()))
        OR (public.current_role_norm() = 'INSTR' AND public.is_assigned_course_lecturer(college_id, course_code))
      )
    )
  );
CREATE POLICY "cbt_questions_write_scoped" ON public.cbt_questions
  FOR ALL TO authenticated
  USING (
    public.is_platform_owner()
    OR (
      college_id = public.current_user_college_id()
      AND (
        public.current_role_norm() = ANY (ARRAY['SADMIN', 'PROVOST', 'REG', 'EXAM'])
        OR (public.current_role_norm() = 'HOD' AND public.is_course_in_dept(college_id, course_code, public.current_user_dept()))
        OR (public.current_role_norm() = 'INSTR' AND public.is_assigned_course_lecturer(college_id, course_code))
      )
    )
  )
  WITH CHECK (
    public.is_platform_owner()
    OR (
      college_id = public.current_user_college_id()
      AND (
        public.current_role_norm() = ANY (ARRAY['SADMIN', 'PROVOST', 'REG', 'EXAM'])
        OR (public.current_role_norm() = 'HOD' AND public.is_course_in_dept(college_id, course_code, public.current_user_dept()))
        OR (public.current_role_norm() = 'INSTR' AND public.is_assigned_course_lecturer(college_id, course_code))
      )
    )
  );

-- cbt_attempts
DROP POLICY IF EXISTS "Strict tenant isolation" ON public.cbt_attempts;
CREATE POLICY "cbt_attempts_select_scoped" ON public.cbt_attempts
  FOR SELECT TO authenticated
  USING (
    public.is_platform_owner()
    OR (
      college_id = public.current_user_college_id()
      AND (
        public.current_role_norm() = ANY (ARRAY['SADMIN', 'PROVOST', 'REG', 'EXAM'])
        OR (lower(trim(COALESCE(email, ''))) = public.current_user_email() AND public.current_user_email() <> '')
      )
    )
  );
CREATE POLICY "cbt_attempts_write_scoped" ON public.cbt_attempts
  FOR ALL TO authenticated
  USING (
    public.is_platform_owner()
    OR (
      college_id = public.current_user_college_id()
      AND (
        public.current_role_norm() = ANY (ARRAY['SADMIN', 'PROVOST', 'REG', 'EXAM'])
        OR (lower(trim(COALESCE(email, ''))) = public.current_user_email() AND public.current_user_email() <> '')
      )
    )
  )
  WITH CHECK (
    public.is_platform_owner()
    OR (
      college_id = public.current_user_college_id()
      AND (
        public.current_role_norm() = ANY (ARRAY['SADMIN', 'PROVOST', 'REG', 'EXAM'])
        OR (lower(trim(COALESCE(email, ''))) = public.current_user_email() AND public.current_user_email() <> '')
      )
    )
  );

-- candidates
DROP POLICY IF EXISTS "candidates_read" ON public.candidates;
DROP POLICY IF EXISTS "candidates_write" ON public.candidates;
CREATE POLICY "candidates_read" ON public.candidates
  FOR SELECT TO authenticated
  USING (
    public.is_platform_owner()
    OR (
      college_id = public.current_user_college_id()
      AND (
        public.current_role_norm() = ANY (ARRAY['SADMIN', 'PROVOST', 'REG', 'EXAM'])
        OR (
          public.current_role_norm() = 'HOD'
          AND public.current_user_dept() <> ''
          AND (
            upper(trim(COALESCE(programme_code, ''))) LIKE public.current_user_dept() || '%'
            OR upper(trim(COALESCE(department, ''))) LIKE '%' || public.current_user_dept() || '%'
          )
        )
        OR (lower(trim(COALESCE(email, ''))) = public.current_user_email() AND public.current_user_email() <> '')
      )
    )
  );
CREATE POLICY "candidates_write" ON public.candidates
  FOR ALL TO authenticated
  USING (
    public.is_platform_owner()
    OR (college_id = public.current_user_college_id() AND public.current_role_norm() = ANY (ARRAY['SADMIN', 'PROVOST', 'REG']))
  )
  WITH CHECK (
    public.is_platform_owner()
    OR (college_id = public.current_user_college_id() AND public.current_role_norm() = ANY (ARRAY['SADMIN', 'PROVOST', 'REG']))
  );

-- courses & departments (use normalized roles, prevent students/bursar/lecturers mutating courses)
DROP POLICY IF EXISTS "courses_write" ON public.courses;
CREATE POLICY "courses_write" ON public.courses
  FOR ALL TO authenticated
  USING (
    public.is_platform_owner()
    OR (
      college_id = public.current_user_college_id()
      AND (
        public.current_role_norm() = ANY (ARRAY['SADMIN', 'PROVOST', 'REG'])
        OR (public.current_role_norm() = 'HOD' AND upper(trim(COALESCE(department_code, ''))) = public.current_user_dept() AND public.current_user_dept() <> '')
      )
    )
  )
  WITH CHECK (
    public.is_platform_owner()
    OR (
      college_id = public.current_user_college_id()
      AND (
        public.current_role_norm() = ANY (ARRAY['SADMIN', 'PROVOST', 'REG'])
        OR (public.current_role_norm() = 'HOD' AND upper(trim(COALESCE(department_code, ''))) = public.current_user_dept() AND public.current_user_dept() <> '')
      )
    )
  );

DROP POLICY IF EXISTS "departments_write" ON public.departments;
CREATE POLICY "departments_write" ON public.departments
  FOR ALL TO authenticated
  USING (
    public.is_platform_owner()
    OR (college_id = public.current_user_college_id() AND public.current_role_norm() = ANY (ARRAY['SADMIN', 'PROVOST', 'REG']))
  )
  WITH CHECK (
    public.is_platform_owner()
    OR (college_id = public.current_user_college_id() AND public.current_role_norm() = ANY (ARRAY['SADMIN', 'PROVOST', 'REG']))
  );

-- integration_events & notifications
DROP POLICY IF EXISTS "Strict tenant isolation" ON public.integration_events;
CREATE POLICY "integration_events_exec_only" ON public.integration_events
  FOR ALL TO authenticated
  USING (
    public.is_platform_owner()
    OR (college_id = public.current_user_college_id() AND public.current_role_norm() = ANY (ARRAY['SADMIN', 'PROVOST', 'REG', 'BURSAR']))
  )
  WITH CHECK (
    public.is_platform_owner()
    OR (college_id = public.current_user_college_id() AND public.current_role_norm() = ANY (ARRAY['SADMIN', 'PROVOST', 'REG', 'BURSAR']))
  );

DROP POLICY IF EXISTS "Strict tenant isolation" ON public.notifications;
CREATE POLICY "notifications_select_scoped" ON public.notifications
  FOR SELECT TO authenticated
  USING (
    public.is_platform_owner()
    OR (
      college_id = public.current_user_college_id()
      AND (
        public.current_role_norm() = ANY (ARRAY['SADMIN', 'PROVOST'])
        OR user_id = auth.uid()::text
        OR upper(trim(COALESCE(role, ''))) = public.current_role_norm()
      )
    )
  );
CREATE POLICY "notifications_write_scoped" ON public.notifications
  FOR ALL TO authenticated
  USING (
    public.is_platform_owner()
    OR (
      college_id = public.current_user_college_id()
      AND (
        public.current_role_norm() = ANY (ARRAY['SADMIN', 'PROVOST', 'REG', 'BURSAR'])
        OR user_id = auth.uid()::text
      )
    )
  )
  WITH CHECK (
    public.is_platform_owner()
    OR (
      college_id = public.current_user_college_id()
      AND (
        public.current_role_norm() = ANY (ARRAY['SADMIN', 'PROVOST', 'REG', 'BURSAR'])
        OR user_id = auth.uid()::text
      )
    )
  );
