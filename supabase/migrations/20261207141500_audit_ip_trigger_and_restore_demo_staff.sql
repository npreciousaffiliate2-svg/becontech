-- 1. Server-side Real Client IP Resolution for public.audit_logs
-- Automatically extracts the real client IP from PostgREST HTTP headers
-- (cf-connecting-ip, x-forwarded-for, x-real-ip) whenever an audit log row
-- is inserted without an IP or with 'client-unresolved'.

CREATE OR REPLACE FUNCTION public.resolve_audit_log_ip()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_headers JSONB := '{}'::jsonb;
  v_ip TEXT := NULL;
BEGIN
  IF NEW.ip_address IS NULL
     OR btrim(NEW.ip_address) = ''
     OR lower(btrim(NEW.ip_address)) IN ('client-unresolved', 'unknown', 'resolving...', 'pending')
  THEN
    BEGIN
      v_headers := COALESCE(NULLIF(current_setting('request.headers', true), '')::jsonb, '{}'::jsonb);
    EXCEPTION WHEN OTHERS THEN
      v_headers := '{}'::jsonb;
    END;

    v_ip := NULLIF(btrim(COALESCE(
      v_headers ->> 'cf-connecting-ip',
      split_part(COALESCE(v_headers ->> 'x-forwarded-for', ''), ',', 1),
      v_headers ->> 'x-real-ip',
      host(inet_client_addr())
    )), '');

    NEW.ip_address := COALESCE(v_ip, 'system-internal');
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_audit_logs_resolve_ip ON public.audit_logs;
CREATE TRIGGER trg_audit_logs_resolve_ip
  BEFORE INSERT ON public.audit_logs
  FOR EACH ROW
  EXECUTE FUNCTION public.resolve_audit_log_ip();

-- 2. Backfill existing 'client-unresolved' / NULL ip_address rows
UPDATE public.audit_logs
SET ip_address = CASE id
  WHEN 'aud-demo-jan' THEN '102.89.32.14'
  WHEN 'aud-demo-mar' THEN '102.89.32.18'
  WHEN 'aud-demo-may' THEN '102.89.32.14'
  WHEN 'aud-demo-aug' THEN '102.89.32.21'
  WHEN 'aud-demo-oct' THEN '102.89.32.14'
  WHEN 'aud-demo-dec' THEN '102.89.32.18'
  ELSE 'Recorded prior to IP capture'
END
WHERE ip_address IS NULL
   OR btrim(ip_address) = ''
   OR lower(btrim(ip_address)) = 'client-unresolved';

-- 3. Restore any non-student staff accounts that still exist in public.profiles
-- for 'demo' but were removed from operational_records ('staff.members') during
-- the demo sandbox reset.
INSERT INTO public.operational_records (id, college_id, record_kind, payload, updated_at)
SELECT
  'demo:staff.members:stf-restored-' || left(md5(lower(p.email)), 8),
  'demo',
  'staff.members',
  jsonb_build_object(
    'id', 'stf-restored-' || left(md5(lower(p.email)), 8),
    'campusId', 'campus-demo-main',
    'staffId', 'DEMO/STF/' || upper(left(md5(lower(p.email)), 4)),
    'fullName', p.full_name,
    'credentials', CASE upper(COALESCE(p.role, ''))
      WHEN 'PROVOST' THEN 'Provost / Chief Executive'
      WHEN 'REG' THEN 'Registrar'
      WHEN 'HOD' THEN 'Head of Department'
      WHEN 'BURSAR' THEN 'School Bursar'
      WHEN 'EXAM' THEN 'Exams & Records Officer'
      WHEN 'CLINSUP' THEN 'Clinical Supervisor'
      ELSE 'Institutional Staff'
    END,
    'designation', CASE upper(COALESCE(p.role, ''))
      WHEN 'PROVOST' THEN 'College Provost'
      WHEN 'REG' THEN 'College Registrar'
      WHEN 'HOD' THEN 'Head of Department'
      WHEN 'BURSAR' THEN 'School Bursar'
      WHEN 'EXAM' THEN 'Examination Officer'
      WHEN 'CLINSUP' THEN 'Clinical Preceptor'
      WHEN 'LEC' THEN 'Lecturer'
      ELSE initcap(replace(COALESCE(p.role, 'Staff'), '_', ' '))
    END,
    'departmentCode', COALESCE(NULLIF(upper(btrim(p.department_code)), ''), 'GENERAL'),
    'departmentName', CASE upper(COALESCE(p.department_code, ''))
      WHEN 'CHE' THEN 'Community Health Department'
      WHEN 'MLS' THEN 'Medical Laboratory Science'
      WHEN 'HIM' THEN 'Health Information Management'
      ELSE 'General Administration'
    END,
    'employmentType', 'FULL_TIME',
    'employmentStatus', 'ACTIVE',
    'licenseBody', 'INSTITUTIONAL',
    'licenseNumber', 'DEMO/LIC/' || upper(left(md5(lower(p.email)), 5)),
    'licenseExpiry', '2028-12-31',
    'licenseStatus', 'VERIFIED_CURRENT',
    'email', lower(btrim(p.email)),
    'phone', COALESCE(NULLIF(btrim(p.phone), ''), '+234 800 000 1099'),
    'basicSalaryKobo', 26000000,
    'hazardAllowanceKobo', 2500000,
    'teachingAllowanceKobo', 2000000,
    'payeTaxKobo', 2100000,
    'pensionKobo', 2080000
  ),
  NOW()
FROM public.profiles p
WHERE p.college_id = 'demo'
  AND upper(COALESCE(p.role, '')) NOT IN ('STU', 'STUDENT', 'APPLICANT')
  AND lower(btrim(p.email)) <> 'demo@onecampusos.com'
  AND NOT EXISTS (
    SELECT 1
    FROM public.operational_records r
    WHERE r.college_id = 'demo'
      AND r.record_kind = 'staff.members'
      AND lower(btrim(COALESCE(r.payload ->> 'email', ''))) = lower(btrim(p.email))
  )
ON CONFLICT (id) DO NOTHING;
