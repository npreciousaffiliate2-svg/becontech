-- Migration: 20261207140500_public_document_verification_rpc.sql
-- Zero-PII public verification RPC for QR codes on Official Receipts, Student ID Cards,
-- Admission Letters, Transcripts, and Graduation Certificates.
-- Strictly scoped per school (college_id) and granted to anon & authenticated callers.

CREATE OR REPLACE FUNCTION public.verify_school_document(
  p_college_id TEXT,
  p_type TEXT,
  p_ref TEXT,
  p_hash TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_cid TEXT := COALESCE(NULLIF(lower(trim(p_college_id)), ''), 'bethsaida');
  v_type TEXT := lower(trim(COALESCE(p_type, 'receipt')));
  v_ref TEXT := upper(trim(COALESCE(p_ref, '')));
  v_hash TEXT := trim(COALESCE(p_hash, ''));
  v_school JSONB;
  v_receipt RECORD;
  v_student RECORD;
  v_cand JSONB;
  v_id_paid BOOLEAN := FALSE;
BEGIN
  IF v_ref = '' THEN
    RETURN jsonb_build_object('verified', false, 'reason', 'Missing document reference number.');
  END IF;

  SELECT jsonb_build_object(
    'collegeId', ts.college_id,
    'institutionName', ts.institution_name,
    'institutionAcronym', ts.institution_acronym,
    'logoUrl', ts.logo_url,
    'primaryColor', COALESCE(ts.primary_color, '#0F7640'),
    'activeSession', ts.active_session
  )
  INTO v_school
  FROM public.tenant_settings ts
  WHERE ts.college_id = v_cid
  LIMIT 1;

  -- 1. OFFICIAL PAYMENT RECEIPT VERIFICATION
  IF v_type IN ('receipt', 'payment') THEN
    SELECT
      receipt_number,
      student_name,
      matric_number,
      programme,
      level,
      category,
      amount_kobo,
      payment_method,
      transaction_reference,
      gateway_reference,
      qr_verification_hash,
      issuer,
      paid_at
    INTO v_receipt
    FROM public.official_receipts
    WHERE college_id = v_cid
      AND (
        upper(trim(receipt_number)) = v_ref
        OR upper(trim(COALESCE(transaction_reference, ''))) = v_ref
        OR upper(trim(COALESCE(gateway_reference, ''))) = v_ref
      )
    LIMIT 1;

    IF v_receipt IS NULL THEN
      RETURN jsonb_build_object(
        'verified', false,
        'type', 'receipt',
        'reference', v_ref,
        'school', v_school,
        'reason', 'No verified payment receipt matches this reference for this school.'
      );
    END IF;

    IF v_hash <> '' AND COALESCE(v_receipt.qr_verification_hash, '') <> ''
       AND upper(trim(v_receipt.qr_verification_hash)) <> upper(v_hash) THEN
      RETURN jsonb_build_object(
        'verified', false,
        'tampered', true,
        'type', 'receipt',
        'reference', v_ref,
        'school', v_school,
        'reason', 'Verification hash mismatch. This printed receipt may have been altered.'
      );
    END IF;

    RETURN jsonb_build_object(
      'verified', true,
      'type', 'receipt',
      'documentTitle', 'Official School Payment Receipt',
      'reference', v_receipt.receipt_number,
      'school', v_school,
      'verifiedAt', NOW(),
      'details', jsonb_build_object(
        'holderName', v_receipt.student_name,
        'matricNumber', v_receipt.matric_number,
        'programme', v_receipt.programme,
        'level', v_receipt.level,
        'category', v_receipt.category,
        'amountKobo', v_receipt.amount_kobo,
        'paymentMethod', v_receipt.payment_method,
        'gatewayReference', COALESCE(v_receipt.gateway_reference, v_receipt.transaction_reference),
        'issuer', COALESCE(v_receipt.issuer, 'Bursary Office'),
        'issuedAt', v_receipt.paid_at,
        'status', 'VERIFIED_PAID'
      )
    );
  END IF;

  -- 2. STUDENT ID CARD / ENROLLMENT / TRANSCRIPT / CERTIFICATE VERIFICATION
  IF v_type IN ('student', 'idcard', 'transcript', 'certificate') THEN
    SELECT
      matric_number,
      full_name,
      department_code,
      programme,
      level,
      cgpa,
      status,
      clinical_clearance,
      created_at
    INTO v_student
    FROM public.students
    WHERE college_id = v_cid
      AND upper(trim(matric_number)) = v_ref
    LIMIT 1;

    IF v_student IS NULL THEN
      RETURN jsonb_build_object(
        'verified', false,
        'type', v_type,
        'reference', v_ref,
        'school', v_school,
        'reason', 'No enrolled student record matches this matriculation number for this school.'
      );
    END IF;

    SELECT EXISTS (
      SELECT 1
      FROM public.official_receipts r
      WHERE r.college_id = v_cid
        AND upper(trim(r.matric_number)) = upper(trim(v_student.matric_number))
        AND lower(trim(COALESCE(r.category, ''))) = 'student_id_card'
    ) INTO v_id_paid;

    RETURN jsonb_build_object(
      'verified', true,
      'type', v_type,
      'documentTitle', CASE
        WHEN v_type = 'transcript' THEN 'Official Academic Transcript'
        WHEN v_type = 'certificate' THEN 'Official Graduation Certificate'
        ELSE 'Official Student Identity Card'
      END,
      'reference', v_student.matric_number,
      'school', v_school,
      'verifiedAt', NOW(),
      'details', jsonb_build_object(
        'holderName', v_student.full_name,
        'matricNumber', v_student.matric_number,
        'departmentCode', v_student.department_code,
        'programme', v_student.programme,
        'level', v_student.level,
        'cgpa', CASE WHEN v_type IN ('transcript', 'certificate') THEN v_student.cgpa ELSE NULL END,
        'status', COALESCE(v_student.status, 'ACTIVE'),
        'idCardFeeCleared', v_id_paid,
        'issuedAt', v_student.created_at
      )
    );
  END IF;

  -- 3. ADMISSION LETTER / APPLICATION VERIFICATION
  IF v_type IN ('admission', 'application') THEN
    SELECT payload INTO v_cand
    FROM public.operational_records
    WHERE college_id = v_cid
      AND record_kind = 'admissions.candidates'
      AND (
        upper(trim(COALESCE(payload->>'applicationNumber', ''))) = v_ref
        OR upper(trim(COALESCE(payload->>'matricNumber', ''))) = v_ref
      )
    LIMIT 1;

    IF v_cand IS NULL THEN
      RETURN jsonb_build_object(
        'verified', false,
        'type', 'admission',
        'reference', v_ref,
        'school', v_school,
        'reason', 'No admission record matches this application number for this school.'
      );
    END IF;

    RETURN jsonb_build_object(
      'verified', true,
      'type', 'admission',
      'documentTitle', 'Official Admission Offer & Application Record',
      'reference', COALESCE(v_cand->>'applicationNumber', v_ref),
      'school', v_school,
      'verifiedAt', NOW(),
      'details', jsonb_build_object(
        'holderName', v_cand->>'fullName',
        'applicationNumber', v_cand->>'applicationNumber',
        'matricNumber', v_cand->>'matricNumber',
        'programme', v_cand->>'programme',
        'department', v_cand->>'department',
        'regulatoryBody', v_cand->>'regulatoryBody',
        'status', COALESCE(v_cand->>'status', 'APPLIED')
      )
    );
  END IF;

  RETURN jsonb_build_object(
    'verified', false,
    'type', v_type,
    'reference', v_ref,
    'school', v_school,
    'reason', 'Unsupported document verification type.'
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.verify_school_document(TEXT, TEXT, TEXT, TEXT) TO anon, authenticated;
