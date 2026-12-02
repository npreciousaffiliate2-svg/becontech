-- Store separate Test Mode and Live Mode Paystack keys for OneCampusOS HQ SaaS Billing
-- Switching between Test and Live never overwrites the other environment's keys.

ALTER TABLE public.hq_billing_settings
  ADD COLUMN IF NOT EXISTS paystack_test_public_key TEXT,
  ADD COLUMN IF NOT EXISTS paystack_test_secret_key TEXT,
  ADD COLUMN IF NOT EXISTS paystack_live_public_key TEXT,
  ADD COLUMN IF NOT EXISTS paystack_live_secret_key TEXT;

-- Backfill existing keys into the appropriate environment slot
UPDATE public.hq_billing_settings
SET
  paystack_test_public_key = CASE
    WHEN COALESCE(is_live_mode, false) = false AND paystack_test_public_key IS NULL THEN paystack_public_key
    ELSE paystack_test_public_key
  END,
  paystack_test_secret_key = CASE
    WHEN COALESCE(is_live_mode, false) = false AND paystack_test_secret_key IS NULL THEN paystack_secret_key
    ELSE paystack_test_secret_key
  END,
  paystack_live_public_key = CASE
    WHEN COALESCE(is_live_mode, false) = true AND paystack_live_public_key IS NULL THEN paystack_public_key
    ELSE paystack_live_public_key
  END,
  paystack_live_secret_key = CASE
    WHEN COALESCE(is_live_mode, false) = true AND paystack_live_secret_key IS NULL THEN paystack_secret_key
    ELSE paystack_live_secret_key
  END
WHERE id = 'default';

-- Update safe public-key RPC to always return the active mode's public key
CREATE OR REPLACE FUNCTION public.get_saas_paystack_public_key()
RETURNS JSONB
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT jsonb_build_object(
    'isEnabled', COALESCE(is_enabled, false),
    'isLiveMode', COALESCE(is_live_mode, false),
    'publicKey', COALESCE(
      CASE WHEN COALESCE(is_live_mode, false) THEN paystack_live_public_key ELSE paystack_test_public_key END,
      paystack_public_key,
      ''
    )
  )
  FROM public.hq_billing_settings
  WHERE id = 'default'
  LIMIT 1;
$$;

GRANT EXECUTE ON FUNCTION public.get_saas_paystack_public_key() TO authenticated;
