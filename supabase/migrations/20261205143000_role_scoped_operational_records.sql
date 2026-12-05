-- Role-scoped access control on operational_records.
-- Previously the table only enforced SCHOOL isolation (college_id). Any signed-in user of a school,
-- including a student, could read or write every record kind of that school through the API.
-- This migration adds ROLE isolation on top of the existing school isolation.

-- 1. Normalise legacy role codes so RBAC helpers recognise every staff member.
UPDATE public.profiles SET role = 'INSTR'   WHERE upper(role) IN ('LECT', 'LECTURER', 'LIB');
UPDATE public.profiles SET role = 'REG'     WHERE upper(role) IN ('REGISTRAR', 'ADMOFF');
UPDATE public.profiles SET role = 'CLINSUP' WHERE upper(role) IN ('CLINIC');
UPDATE public.profiles SET role = 'EXAM'    WHERE upper(role) IN ('EXAMOFF');
UPDATE public.profiles SET role = 'BURSAR'  WHERE upper(role) IN ('BUR');
UPDATE public.profiles SET role = 'PROVOST' WHERE upper(role) IN ('PROV');

-- 2. Role helper (tolerant of any straggling legacy codes).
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

-- 3. Which role may read / write which kind of record.
CREATE OR REPLACE FUNCTION public.can_access_record_kind(p_kind text, p_write boolean)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  r text := public.current_role_norm();
  exec_roles text[] := ARRAY['SADMIN', 'PROVOST', 'REG', 'BURSAR'];
  staff_roles text[] := ARRAY['SADMIN', 'PROVOST', 'BURSAR', 'REG', 'EXAM', 'HOD', 'INSTR', 'CLINSUP'];
BEGIN
  IF public.is_platform_owner() THEN
    RETURN true;
  END IF;

  -- Staff HR, payroll, leave and licensing: executives (HOD may read their faculty roster)
  IF p_kind LIKE 'staff.%' THEN
    RETURN r = ANY (CASE WHEN p_write THEN exec_roles ELSE exec_roles || ARRAY['HOD'] END);
  END IF;

  -- Inventory: staff may read and raise requisitions; only executives manage stock
  IF p_kind LIKE 'inventory.%' THEN
    IF p_kind = 'inventory.requisitions' THEN
      RETURN r = ANY (staff_roles);
    END IF;
    RETURN r = ANY (CASE WHEN p_write THEN exec_roles ELSE staff_roles END);
  END IF;

  -- Communications backbone (bulk SMS/email, delivery logs, triggers): executives only.
  -- Published notices stay readable by everyone in the school.
  IF p_kind LIKE 'comms.%' THEN
    IF (NOT p_write) AND p_kind = 'comms.notices' THEN
      RETURN true;
    END IF;
    RETURN r = ANY (exec_roles);
  END IF;

  -- Regulatory reports and debtor lists
  IF p_kind LIKE 'reports.%' THEN
    RETURN r = ANY (ARRAY['SADMIN', 'PROVOST', 'REG', 'BURSAR', 'EXAM', 'HOD']);
  END IF;
  IF p_kind = 'bursary.debtors' THEN
    RETURN r = ANY (exec_roles);
  END IF;

  -- Fee schedules, help desk directory
  IF p_write AND p_kind IN ('bursary.fee_items', 'bursary.fees', 'support.contacts', 'support.faqs') THEN
    RETURN r = ANY (exec_roles);
  END IF;

  -- Academic results: only academic staff may write scores and approval stages
  IF p_write AND p_kind IN ('academics.scores', 'academics.workflow') THEN
    RETURN r = ANY (ARRAY['SADMIN', 'PROVOST', 'REG', 'EXAM', 'HOD', 'INSTR']);
  END IF;

  -- Curriculum / registry (avatars are personal and stay open)
  IF p_write AND p_kind LIKE 'registry.%' AND p_kind <> 'registry.avatars' THEN
    RETURN r = ANY (ARRAY['SADMIN', 'PROVOST', 'REG', 'HOD']);
  END IF;

  -- Timetable
  IF p_write AND p_kind LIKE 'timetable.%' THEN
    RETURN r = ANY (ARRAY['SADMIN', 'PROVOST', 'REG', 'HOD', 'EXAM']);
  END IF;

  -- Lecture attendance registers (students may still file waiver requests)
  IF p_write AND p_kind LIKE 'attendance.%' AND p_kind <> 'attendance.waivers' THEN
    RETURN r = ANY (staff_roles);
  END IF;

  -- E-learning content authoring (students still submit their own CBT attempts)
  IF p_write AND p_kind IN ('learning.materials', 'learning.questions', 'learning.tests') THEN
    RETURN r = ANY (ARRAY['SADMIN', 'PROVOST', 'REG', 'HOD', 'INSTR', 'EXAM']);
  END IF;

  -- Clinical partner sites
  IF p_write AND p_kind = 'clinical.sites' THEN
    RETURN r = ANY (ARRAY['SADMIN', 'PROVOST', 'REG', 'HOD', 'CLINSUP']);
  END IF;

  RETURN true;
END;
$$;

-- 4. Replace the school-only policy with school + role policies.
DROP POLICY IF EXISTS "Strict tenant isolation" ON public.operational_records;
DROP POLICY IF EXISTS operational_records_select ON public.operational_records;
DROP POLICY IF EXISTS operational_records_insert ON public.operational_records;
DROP POLICY IF EXISTS operational_records_update ON public.operational_records;
DROP POLICY IF EXISTS operational_records_delete ON public.operational_records;

CREATE POLICY operational_records_select ON public.operational_records
  FOR SELECT
  USING (
    public.is_platform_owner()
    OR (college_id = public.current_user_college_id() AND public.can_access_record_kind(record_kind, false))
  );

CREATE POLICY operational_records_insert ON public.operational_records
  FOR INSERT
  WITH CHECK (
    public.is_platform_owner()
    OR (college_id = public.current_user_college_id() AND public.can_access_record_kind(record_kind, true))
  );

CREATE POLICY operational_records_update ON public.operational_records
  FOR UPDATE
  USING (
    public.is_platform_owner()
    OR (college_id = public.current_user_college_id() AND public.can_access_record_kind(record_kind, true))
  )
  WITH CHECK (
    public.is_platform_owner()
    OR (college_id = public.current_user_college_id() AND public.can_access_record_kind(record_kind, true))
  );

CREATE POLICY operational_records_delete ON public.operational_records
  FOR DELETE
  USING (
    public.is_platform_owner()
    OR (college_id = public.current_user_college_id() AND public.can_access_record_kind(record_kind, true))
  );

-- 5. Role-scoped RLS on support_tickets (non-executives can ONLY read their own tickets at DB level too)
DROP POLICY IF EXISTS "Strict tenant isolation" ON public.support_tickets;
DROP POLICY IF EXISTS support_tickets_select ON public.support_tickets;
DROP POLICY IF EXISTS support_tickets_insert ON public.support_tickets;
DROP POLICY IF EXISTS support_tickets_update ON public.support_tickets;
DROP POLICY IF EXISTS support_tickets_delete ON public.support_tickets;

CREATE POLICY support_tickets_select ON public.support_tickets
  FOR SELECT
  USING (
    public.is_platform_owner()
    OR (
      college_id = public.current_user_college_id()
      AND (
        public.current_role_norm() = ANY (ARRAY['SADMIN', 'PROVOST', 'REG', 'BURSAR'])
        OR lower(coalesce(user_email, '')) = lower(coalesce(auth.jwt()->>'email', ''))
        OR user_id = auth.uid()::text
      )
    )
  );

CREATE POLICY support_tickets_insert ON public.support_tickets
  FOR INSERT
  WITH CHECK (
    public.is_platform_owner()
    OR college_id = public.current_user_college_id()
  );

CREATE POLICY support_tickets_update ON public.support_tickets
  FOR UPDATE
  USING (
    public.is_platform_owner()
    OR (
      college_id = public.current_user_college_id()
      AND (
        public.current_role_norm() = ANY (ARRAY['SADMIN', 'PROVOST', 'REG', 'BURSAR'])
        OR lower(coalesce(user_email, '')) = lower(coalesce(auth.jwt()->>'email', ''))
        OR user_id = auth.uid()::text
      )
    )
  )
  WITH CHECK (
    public.is_platform_owner()
    OR college_id = public.current_user_college_id()
  );

CREATE POLICY support_tickets_delete ON public.support_tickets
  FOR DELETE
  USING (
    public.is_platform_owner()
    OR (
      college_id = public.current_user_college_id()
      AND public.current_role_norm() = ANY (ARRAY['SADMIN', 'PROVOST', 'REG', 'BURSAR'])
    )
  );
