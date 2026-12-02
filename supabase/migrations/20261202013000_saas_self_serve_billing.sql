-- OneCampusOS Automated Self-Serve SaaS Billing (Schools paying Platform Owner via Paystack)
-- Completely isolated from individual schools' integration_settings.

CREATE TABLE IF NOT EXISTS public.hq_billing_settings (
  id TEXT PRIMARY KEY DEFAULT 'default',
  is_enabled BOOLEAN NOT NULL DEFAULT false,
  is_live_mode BOOLEAN NOT NULL DEFAULT false,
  paystack_public_key TEXT,
  paystack_secret_key TEXT,
  billing_email TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO public.hq_billing_settings (id, is_enabled, is_live_mode)
VALUES ('default', false, false)
ON CONFLICT (id) DO NOTHING;

ALTER TABLE public.hq_billing_settings ENABLE ROW LEVEL SECURITY;

-- ONLY Platform Owners can read/write HQ billing secret keys
DROP POLICY IF EXISTS "platform_owners_manage_hq_billing" ON public.hq_billing_settings;
CREATE POLICY "platform_owners_manage_hq_billing" ON public.hq_billing_settings
  FOR ALL USING (public.is_platform_owner()) WITH CHECK (public.is_platform_owner());

-- Safe public-key-only RPC for School Super Admins to initiate SaaS Paystack checkout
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
    'publicKey', COALESCE(paystack_public_key, '')
  )
  FROM public.hq_billing_settings
  WHERE id = 'default'
  LIMIT 1;
$$;

GRANT EXECUTE ON FUNCTION public.get_saas_paystack_public_key() TO authenticated;

-- Allow School Super Admins (SADMIN) to read ONLY their own school's subscription, invoices, and plan catalog
DROP POLICY IF EXISTS "school_admins_read_plans" ON public.saas_plans;
CREATE POLICY "school_admins_read_plans" ON public.saas_plans
  FOR SELECT USING (is_active = true);

DROP POLICY IF EXISTS "school_admins_read_own_subscription" ON public.school_subscriptions;
CREATE POLICY "school_admins_read_own_subscription" ON public.school_subscriptions
  FOR SELECT USING (public.same_tenant(college_id));

DROP POLICY IF EXISTS "school_admins_read_own_invoices" ON public.saas_invoices;
CREATE POLICY "school_admins_read_own_invoices" ON public.saas_invoices
  FOR SELECT USING (public.same_tenant(college_id));
