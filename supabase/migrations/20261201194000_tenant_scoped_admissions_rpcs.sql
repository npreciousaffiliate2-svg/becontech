-- Tenant-scoped Admission Submission & Duplicate Check RPCs
-- Ensures applications submitted on any onboarded school's portal are stored strictly
-- under that school's college_id (never leaking into 'bethsaida').

CREATE OR REPLACE FUNCTION public.check_existing_account(
    p_email text DEFAULT NULL::text,
    p_phone text DEFAULT NULL::text,
    p_one_id text DEFAULT NULL::text,
    p_college_id text DEFAULT 'bethsaida'::text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
    v_college TEXT := COALESCE(NULLIF(lower(trim(p_college_id)), ''), 'bethsaida');
    v_email TEXT := lower(trim(coalesce(p_email, '')));
    v_phone TEXT := regexp_replace(coalesce(p_phone, ''), '[^0-9]', '', 'g');
    v_phone_tail TEXT := CASE WHEN length(v_phone) >= 10 THEN right(v_phone, 10) ELSE '' END;
    v_one_id TEXT := lower(trim(coalesce(p_one_id, '')));
    v_cand JSONB;
    v_profile_email TEXT;
BEGIN
    IF v_email = '' AND v_phone_tail = '' AND v_one_id = '' THEN
        RETURN jsonb_build_object('exists', false);
    END IF;

    -- Check existing admission candidates within this school tenant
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
            'applicationNumber', v_cand->>'applicationNumber',
            'status', v_cand->>'status'
        );
    END IF;

    -- Check existing profiles / enrolled students within this school tenant (or global auth email)
    SELECT email INTO v_profile_email
    FROM public.profiles
    WHERE (v_email <> '' AND lower(trim(coalesce(email, ''))) = v_email)
       OR (
           college_id = v_college
           AND v_phone_tail <> ''
           AND length(regexp_replace(coalesce(phone, ''), '[^0-9]', '', 'g')) >= 10
           AND right(regexp_replace(coalesce(phone, ''), '[^0-9]', '', 'g'), 10) = v_phone_tail
       )
    LIMIT 1;

    IF v_profile_email IS NOT NULL THEN
        RETURN jsonb_build_object(
            'exists', true,
            'source', 'profile',
            'status', 'EXISTING_ACCOUNT'
        );
    END IF;

    RETURN jsonb_build_object('exists', false);
END;
$function$;

CREATE OR REPLACE FUNCTION public.submit_admission_application(
    p_application_number text,
    p_full_name text,
    p_email text,
    p_phone text,
    p_gender text,
    p_state_of_origin text,
    p_lga text,
    p_programme_code text,
    p_programme text,
    p_department text,
    p_regulatory_body text,
    p_olevel_exam_body text,
    p_olevel_exam_year text,
    p_olevel_subjects jsonb,
    p_avatar_url text DEFAULT NULL::text,
    p_one_id_number text DEFAULT NULL::text,
    p_one_id_verified boolean DEFAULT false,
    p_olevel_document_url text DEFAULT NULL::text,
    p_olevel_document_name text DEFAULT NULL::text,
    p_college_id text DEFAULT 'bethsaida'::text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
    v_college TEXT := COALESCE(NULLIF(lower(trim(p_college_id)), ''), 'bethsaida');
    v_dup JSONB;
    v_app_number TEXT;
    v_prefix TEXT;
    v_id TEXT;
    v_payload JSONB;
BEGIN
    IF p_full_name IS NULL OR length(trim(p_full_name)) < 2 THEN
        RAISE EXCEPTION 'Full name is required';
    END IF;
    IF p_email IS NULL OR position('@' in p_email) = 0 THEN
        RAISE EXCEPTION 'Valid email address is required';
    END IF;

    -- Verify target school exists and is active
    IF NOT EXISTS (SELECT 1 FROM public.tenant_settings WHERE college_id = v_college AND COALESCE(is_active, true) = true) THEN
        RAISE EXCEPTION 'Target school tenant is not active';
    END IF;

    -- Reject duplicate accounts within this school (or duplicate auth email)
    v_dup := public.check_existing_account(p_email, p_phone, p_one_id_number, v_college);
    IF coalesce((v_dup->>'exists')::boolean, false) THEN
        RAISE EXCEPTION 'DUPLICATE_ACCOUNT: An account or admission application already exists for this identity. Please sign in to your existing account.';
    END IF;

    v_app_number := coalesce(nullif(trim(p_application_number), ''), 'APP/' || to_char(now(), 'YYYY') || '/' || upper(substring(md5(p_email || now()::text) from 1 for 5)));
    v_prefix := CASE WHEN v_college = 'bethsaida' THEN 'admissions.candidates:' ELSE v_college || ':admissions.candidates:' END;
    v_id := v_prefix || v_app_number;

    IF EXISTS (SELECT 1 FROM public.operational_records WHERE id = v_id) THEN
        v_app_number := v_app_number || '-' || upper(substring(md5(random()::text || clock_timestamp()::text) from 1 for 3));
        v_id := v_prefix || v_app_number;
    END IF;

    v_payload := jsonb_build_object(
        'id', 'app-' || substring(md5(p_email || clock_timestamp()::text) from 1 for 8),
        'collegeId', v_college,
        'applicationNumber', v_app_number,
        'fullName', trim(p_full_name),
        'email', lower(trim(p_email)),
        'phone', trim(coalesce(p_phone, '')),
        'gender', coalesce(p_gender, 'Female'),
        'stateOfOrigin', coalesce(p_state_of_origin, 'Oyo State'),
        'lga', coalesce(p_lga, ''),
        'programmeCode', p_programme_code,
        'programme', p_programme,
        'department', p_department,
        'regulatoryBody', p_regulatory_body,
        'olevelExamBody', coalesce(p_olevel_exam_body, 'WAEC (SSCE)'),
        'olevelExamYear', coalesce(p_olevel_exam_year, to_char(now(), 'YYYY')),
        'olevelStatus', 'PENDING',
        'olevelSubjects', coalesce(p_olevel_subjects, '[]'::jsonb),
        'olevelDocumentUrl', p_olevel_document_url,
        'olevelDocumentName', p_olevel_document_name,
        'cbtScore', 0,
        'cbtDate', to_char(now(), 'YYYY-MM-DD'),
        'status', 'APPLIED',
        'applicationFeePaid', false,
        'acceptanceFeePaid', false,
        'avatarUrl', p_avatar_url,
        'oneIdNumber', p_one_id_number,
        'oneIdVerified', coalesce(p_one_id_verified, false),
        'registeredAt', to_char(now(), 'YYYY-MM-DD"T"HH24:MI:SS"Z"')
    );

    INSERT INTO public.operational_records (id, college_id, record_kind, payload, updated_at)
    VALUES (v_id, v_college, 'admissions.candidates', v_payload, now());

    RETURN v_payload;
END;
$function$;
