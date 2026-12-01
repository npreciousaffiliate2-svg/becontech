-- Strict Multi-Tenant Row Level Security (RLS) Isolation
-- Guarantees zero cross-school data leaks at the PostgreSQL engine layer.
-- Every non-SADMIN user (staff, student, applicant, sponsor) can ONLY read/write rows
-- where college_id matches their own profiles.college_id (public.current_college_id()).

CREATE OR REPLACE FUNCTION public.same_tenant(p_college_id TEXT)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    public.current_app_role() = 'SADMIN'
    OR COALESCE(p_college_id, 'bethsaida') = public.current_college_id();
$$;

-- 1. audit_logs
DROP POLICY IF EXISTS audit_read ON public.audit_logs;
CREATE POLICY audit_read ON public.audit_logs
  FOR SELECT TO authenticated
  USING (
    public.same_tenant(college_id)
    AND public.current_app_role() IN ('SADMIN', 'PROVOST')
  );

DROP POLICY IF EXISTS audit_insert ON public.audit_logs;
CREATE POLICY audit_insert ON public.audit_logs
  FOR INSERT TO authenticated
  WITH CHECK (public.same_tenant(college_id));

-- 2. candidates
DROP POLICY IF EXISTS candidates_read ON public.candidates;
CREATE POLICY candidates_read ON public.candidates
  FOR SELECT TO authenticated
  USING (
    public.same_tenant(college_id)
    AND (
      public.is_staff()
      OR lower(email) = lower(COALESCE(auth.jwt() ->> 'email', ''))
    )
  );

DROP POLICY IF EXISTS candidates_write ON public.candidates;
CREATE POLICY candidates_write ON public.candidates
  FOR ALL TO authenticated
  USING (
    public.same_tenant(college_id)
    AND public.current_app_role() IN ('SADMIN', 'PROVOST', 'REG')
  )
  WITH CHECK (
    public.same_tenant(college_id)
    AND public.current_app_role() IN ('SADMIN', 'PROVOST', 'REG')
  );

-- 3. cbt_attempts
DROP POLICY IF EXISTS cbt_attempts_staff_read ON public.cbt_attempts;
CREATE POLICY cbt_attempts_staff_read ON public.cbt_attempts
  FOR SELECT TO authenticated
  USING (public.same_tenant(college_id) AND public.is_staff());

-- 4. cbt_questions
DROP POLICY IF EXISTS questions_read ON public.cbt_questions;
CREATE POLICY questions_read ON public.cbt_questions
  FOR SELECT TO authenticated
  USING (public.same_tenant(college_id));

DROP POLICY IF EXISTS questions_write ON public.cbt_questions;
CREATE POLICY questions_write ON public.cbt_questions
  FOR ALL TO authenticated
  USING (public.same_tenant(college_id) AND public.is_staff())
  WITH CHECK (public.same_tenant(college_id) AND public.is_staff());

-- 5. clinical_postings
DROP POLICY IF EXISTS clinical_read ON public.clinical_postings;
CREATE POLICY clinical_read ON public.clinical_postings
  FOR SELECT TO authenticated
  USING (
    public.same_tenant(college_id)
    AND (public.is_staff() OR matric_number = public.current_matric())
  );

DROP POLICY IF EXISTS clinical_write ON public.clinical_postings;
CREATE POLICY clinical_write ON public.clinical_postings
  FOR ALL TO authenticated
  USING (
    public.same_tenant(college_id)
    AND public.current_app_role() IN ('SADMIN', 'PROVOST', 'HOD', 'CLINSUP')
  )
  WITH CHECK (
    public.same_tenant(college_id)
    AND public.current_app_role() IN ('SADMIN', 'PROVOST', 'HOD', 'CLINSUP')
  );

-- 6. course_materials
DROP POLICY IF EXISTS materials_read ON public.course_materials;
CREATE POLICY materials_read ON public.course_materials
  FOR SELECT TO authenticated
  USING (public.same_tenant(college_id));

DROP POLICY IF EXISTS materials_write ON public.course_materials;
CREATE POLICY materials_write ON public.course_materials
  FOR ALL TO authenticated
  USING (public.same_tenant(college_id) AND public.is_staff())
  WITH CHECK (public.same_tenant(college_id) AND public.is_staff());

-- 7. course_scores
DROP POLICY IF EXISTS scores_read ON public.course_scores;
CREATE POLICY scores_read ON public.course_scores
  FOR SELECT TO authenticated
  USING (
    public.same_tenant(college_id)
    AND (public.is_staff() OR matric_number = public.current_matric())
  );

DROP POLICY IF EXISTS scores_write ON public.course_scores;
CREATE POLICY scores_write ON public.course_scores
  FOR ALL TO authenticated
  USING (
    public.same_tenant(college_id)
    AND public.current_app_role() IN ('SADMIN', 'PROVOST', 'EXAM', 'HOD', 'INSTR')
  )
  WITH CHECK (
    public.same_tenant(college_id)
    AND public.current_app_role() IN ('SADMIN', 'PROVOST', 'EXAM', 'HOD', 'INSTR')
  );

-- 8. courses
DROP POLICY IF EXISTS courses_read ON public.courses;
CREATE POLICY courses_read ON public.courses
  FOR SELECT TO authenticated
  USING (public.same_tenant(college_id));

DROP POLICY IF EXISTS courses_write ON public.courses;
CREATE POLICY courses_write ON public.courses
  FOR ALL TO authenticated
  USING (public.same_tenant(college_id) AND public.is_staff())
  WITH CHECK (public.same_tenant(college_id) AND public.is_staff());

-- 9. departments
DROP POLICY IF EXISTS departments_read ON public.departments;
CREATE POLICY departments_read ON public.departments
  FOR SELECT TO authenticated
  USING (public.same_tenant(college_id));

DROP POLICY IF EXISTS departments_write ON public.departments;
CREATE POLICY departments_write ON public.departments
  FOR ALL TO authenticated
  USING (
    public.same_tenant(college_id)
    AND public.current_app_role() IN ('SADMIN', 'PROVOST', 'REG')
  )
  WITH CHECK (
    public.same_tenant(college_id)
    AND public.current_app_role() IN ('SADMIN', 'PROVOST', 'REG')
  );

-- 10. hostel_allocations
DROP POLICY IF EXISTS hostels_read ON public.hostel_allocations;
CREATE POLICY hostels_read ON public.hostel_allocations
  FOR SELECT TO authenticated
  USING (
    public.same_tenant(college_id)
    AND (public.is_staff() OR matric_number = public.current_matric())
  );

DROP POLICY IF EXISTS hostels_write ON public.hostel_allocations;
CREATE POLICY hostels_write ON public.hostel_allocations
  FOR ALL TO authenticated
  USING (public.same_tenant(college_id) AND public.is_staff())
  WITH CHECK (public.same_tenant(college_id) AND public.is_staff());

-- 11. integration_settings
DROP POLICY IF EXISTS integration_read ON public.integration_settings;
DROP POLICY IF EXISTS integration_write ON public.integration_settings;
DROP POLICY IF EXISTS integration_settings_admin_all ON public.integration_settings;
CREATE POLICY integration_settings_admin_all ON public.integration_settings
  FOR ALL TO authenticated
  USING (
    public.same_tenant(college_id)
    AND public.current_app_role() IN ('SADMIN', 'PROVOST', 'BURSAR')
  )
  WITH CHECK (
    public.same_tenant(college_id)
    AND public.current_app_role() IN ('SADMIN', 'PROVOST', 'BURSAR')
  );

-- 12. notifications
DROP POLICY IF EXISTS notifications_read ON public.notifications;
DROP POLICY IF EXISTS notifications_write ON public.notifications;
DROP POLICY IF EXISTS notifications_insert ON public.notifications;
DROP POLICY IF EXISTS notifications_update ON public.notifications;
CREATE POLICY notifications_read ON public.notifications
  FOR SELECT TO authenticated
  USING (public.same_tenant(college_id));
CREATE POLICY notifications_insert ON public.notifications
  FOR INSERT TO authenticated
  WITH CHECK (public.same_tenant(college_id));
CREATE POLICY notifications_update ON public.notifications
  FOR UPDATE TO authenticated
  USING (public.same_tenant(college_id))
  WITH CHECK (public.same_tenant(college_id));

-- 13. official_receipts
DROP POLICY IF EXISTS receipts_read ON public.official_receipts;
DROP POLICY IF EXISTS receipts_insert ON public.official_receipts;
CREATE POLICY receipts_read ON public.official_receipts
  FOR SELECT TO authenticated
  USING (
    public.same_tenant(college_id)
    AND (public.is_staff() OR matric_number = public.current_matric())
  );
CREATE POLICY receipts_insert ON public.official_receipts
  FOR INSERT TO authenticated
  WITH CHECK (
    public.same_tenant(college_id)
    AND (
      public.current_app_role() IN ('SADMIN', 'PROVOST', 'BURSAR')
      OR (public.current_app_role() = 'STU' AND matric_number = public.current_matric())
    )
  );

-- 14. operational_records
DROP POLICY IF EXISTS operational_records_staff ON public.operational_records;
CREATE POLICY operational_records_staff ON public.operational_records
  FOR ALL TO authenticated
  USING (public.same_tenant(college_id) AND public.is_staff())
  WITH CHECK (public.same_tenant(college_id) AND public.is_staff());

DROP POLICY IF EXISTS operational_records_student_read ON public.operational_records;
CREATE POLICY operational_records_student_read ON public.operational_records
  FOR SELECT TO authenticated
  USING (
    public.same_tenant(college_id)
    AND (
      record_kind = ANY (ARRAY[
        'timetable.schedules', 'timetable.practicals', 'timetable.venues',
        'comms.notices', 'learning.attempts', 'learning.tests',
        'academics.courses', 'registry.departments', 'registry.courses', 'registry.programmes'
      ])
      OR (
        record_kind = 'sis.students'
        AND (
          (payload ->> 'matricNumber') = public.current_matric()
          OR lower(payload ->> 'email') = lower(COALESCE(auth.jwt() ->> 'email', ''))
        )
      )
      OR (
        record_kind = 'learning.attempts'
        AND lower(payload ->> 'studentEmail') = lower(COALESCE(auth.jwt() ->> 'email', ''))
      )
    )
  );

-- 15. profiles
DROP POLICY IF EXISTS profiles_read ON public.profiles;
CREATE POLICY profiles_read ON public.profiles
  FOR SELECT TO authenticated
  USING (
    auth_user_id = auth.uid()
    OR (public.same_tenant(college_id) AND public.is_staff())
  );

DROP POLICY IF EXISTS profiles_update_self ON public.profiles;
CREATE POLICY profiles_update_self ON public.profiles
  FOR UPDATE TO authenticated
  USING (
    auth_user_id = auth.uid()
    OR (public.same_tenant(college_id) AND public.current_app_role() IN ('SADMIN', 'PROVOST'))
  )
  WITH CHECK (
    auth_user_id = auth.uid()
    OR (public.same_tenant(college_id) AND public.current_app_role() IN ('SADMIN', 'PROVOST'))
  );

-- 16. student_ledgers
DROP POLICY IF EXISTS ledgers_read ON public.student_ledgers;
CREATE POLICY ledgers_read ON public.student_ledgers
  FOR SELECT TO authenticated
  USING (
    public.same_tenant(college_id)
    AND (public.is_staff() OR matric_number = public.current_matric())
  );

DROP POLICY IF EXISTS ledgers_insert ON public.student_ledgers;
CREATE POLICY ledgers_insert ON public.student_ledgers
  FOR INSERT TO authenticated
  WITH CHECK (
    public.same_tenant(college_id)
    AND (
      public.current_app_role() IN ('SADMIN', 'PROVOST', 'BURSAR')
      OR (public.current_app_role() = 'STU' AND matric_number = public.current_matric())
    )
  );

-- 17. students
DROP POLICY IF EXISTS students_read ON public.students;
CREATE POLICY students_read ON public.students
  FOR SELECT TO authenticated
  USING (
    public.same_tenant(college_id)
    AND (public.is_staff() OR matric_number = public.current_matric())
  );

DROP POLICY IF EXISTS students_write ON public.students;
CREATE POLICY students_write ON public.students
  FOR ALL TO authenticated
  USING (
    public.same_tenant(college_id)
    AND public.current_app_role() IN ('SADMIN', 'PROVOST', 'REG', 'HOD')
  )
  WITH CHECK (
    public.same_tenant(college_id)
    AND public.current_app_role() IN ('SADMIN', 'PROVOST', 'REG', 'HOD')
  );

-- 18. support_tickets
DROP POLICY IF EXISTS tickets_read ON public.support_tickets;
CREATE POLICY tickets_read ON public.support_tickets
  FOR SELECT TO authenticated
  USING (
    public.same_tenant(college_id)
    AND (
      public.is_staff()
      OR lower(user_email) = lower(COALESCE(auth.jwt() ->> 'email', ''))
    )
  );

DROP POLICY IF EXISTS tickets_insert ON public.support_tickets;
CREATE POLICY tickets_insert ON public.support_tickets
  FOR INSERT TO authenticated
  WITH CHECK (public.same_tenant(college_id));

DROP POLICY IF EXISTS tickets_update ON public.support_tickets;
CREATE POLICY tickets_update ON public.support_tickets
  FOR UPDATE TO authenticated
  USING (
    public.same_tenant(college_id)
    AND (
      public.is_staff()
      OR lower(user_email) = lower(COALESCE(auth.jwt() ->> 'email', ''))
    )
  )
  WITH CHECK (public.same_tenant(college_id));

-- 19. tenant_settings
DROP POLICY IF EXISTS tenant_write ON public.tenant_settings;
CREATE POLICY tenant_write ON public.tenant_settings
  FOR ALL TO authenticated
  USING (
    public.same_tenant(college_id)
    AND public.current_app_role() IN ('SADMIN', 'PROVOST')
  )
  WITH CHECK (
    public.same_tenant(college_id)
    AND public.current_app_role() IN ('SADMIN', 'PROVOST')
  );
