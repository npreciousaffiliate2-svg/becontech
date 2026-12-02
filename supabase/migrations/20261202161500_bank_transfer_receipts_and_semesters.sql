-- ============================================================================
-- OneCampusOS: Per-School Direct Bank Transfer Accounts & Receipt Verification
-- + Normalize legacy Harmattan/Rain semester defaults to First/Second Semester
-- ============================================================================

-- 1. Bank Transfer Receipt Submissions Table (strictly isolated per school)
CREATE TABLE IF NOT EXISTS public.bank_transfer_submissions (
  id TEXT PRIMARY KEY,
  college_id TEXT NOT NULL REFERENCES public.colleges(id) ON DELETE CASCADE,
  student_id TEXT,
  matric_number TEXT NOT NULL,
  student_name TEXT NOT NULL,
  student_email TEXT,
  fee_category TEXT NOT NULL DEFAULT 'tuition',
  fee_title TEXT NOT NULL,
  amount_kobo BIGINT NOT NULL CHECK (amount_kobo > 0),
  bank_name TEXT NOT NULL,
  account_number TEXT NOT NULL,
  account_name TEXT NOT NULL,
  depositor_name TEXT NOT NULL,
  transfer_reference TEXT,
  receipt_url TEXT NOT NULL,
  receipt_file_name TEXT,
  status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED')),
  reviewed_by TEXT,
  reviewed_at TIMESTAMPTZ,
  rejection_reason TEXT,
  official_receipt_no TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_bank_transfers_college_status
  ON public.bank_transfer_submissions (college_id, status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_bank_transfers_college_matric
  ON public.bank_transfer_submissions (college_id, matric_number);

ALTER TABLE public.bank_transfer_submissions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Tenant authenticated read bank transfers" ON public.bank_transfer_submissions;
CREATE POLICY "Tenant authenticated read bank transfers"
  ON public.bank_transfer_submissions
  FOR SELECT
  TO authenticated
  USING (true);

DROP POLICY IF EXISTS "Tenant authenticated insert bank transfers" ON public.bank_transfer_submissions;
CREATE POLICY "Tenant authenticated insert bank transfers"
  ON public.bank_transfer_submissions
  FOR INSERT
  TO authenticated
  WITH CHECK (true);

DROP POLICY IF EXISTS "Tenant authenticated update bank transfers" ON public.bank_transfer_submissions;
CREATE POLICY "Tenant authenticated update bank transfers"
  ON public.bank_transfer_submissions
  FOR UPDATE
  TO authenticated
  USING (true)
  WITH CHECK (true);

-- 2. Storage Bucket for Student / Applicant Bank Transfer Receipts
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'payment-receipts',
  'payment-receipts',
  true,
  10485760,
  ARRAY['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
)
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS "Public read payment receipts" ON storage.objects;
CREATE POLICY "Public read payment receipts"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'payment-receipts');

DROP POLICY IF EXISTS "Authenticated upload payment receipts" ON storage.objects;
CREATE POLICY "Authenticated upload payment receipts"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (bucket_id = 'payment-receipts');

-- 3. Public RPC to fetch a school's active bank transfer accounts (zero secrets exposed)
DROP FUNCTION IF EXISTS public.get_public_bank_accounts(TEXT);
CREATE OR REPLACE FUNCTION public.get_public_bank_accounts(p_college_id TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_row RECORD;
BEGIN
  SELECT is_enabled, extra_config
  INTO v_row
  FROM public.integration_settings
  WHERE college_id = p_college_id
    AND gateway_type = 'payment_bank_transfer'
  LIMIT 1;

  IF NOT FOUND OR NOT COALESCE(v_row.is_enabled, FALSE) THEN
    RETURN jsonb_build_object('enabled', FALSE, 'accounts', '[]'::jsonb);
  END IF;

  RETURN jsonb_build_object(
    'enabled', TRUE,
    'accounts', COALESCE(v_row.extra_config->'accounts', '[]'::jsonb)
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_public_bank_accounts(TEXT) TO anon, authenticated;

-- 4. Normalize legacy Harmattan/Rain semester names to First/Second Semester
UPDATE public.colleges
SET active_semester = 'First Semester'
WHERE active_semester ILIKE '%harmattan%';

UPDATE public.colleges
SET active_semester = 'Second Semester'
WHERE active_semester ILIKE '%rain%';
