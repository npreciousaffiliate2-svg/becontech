-- Tier 1 OneCampusOS HQ SaaS Engine:
-- 1) Commercial Plans (saas_plans)
-- 2) Per-School Subscriptions (school_subscriptions)
-- 3) SaaS Billing Invoices (saas_invoices)
-- 4) Per-School Feature Flags (enabled_modules), Student Quotas & DNS Verification on tenant_settings

ALTER TABLE public.tenant_settings
  ADD COLUMN IF NOT EXISTS enabled_modules JSONB DEFAULT '["admissions","students","academics","bursary","attendance","learning","staff","hostels","timetable","communications","reports","clinical_postings"]'::jsonb,
  ADD COLUMN IF NOT EXISTS max_students INTEGER DEFAULT 500,
  ADD COLUMN IF NOT EXISTS dns_verified BOOLEAN DEFAULT false,
  ADD COLUMN IF NOT EXISTS dns_checked_at TIMESTAMPTZ;

CREATE TABLE IF NOT EXISTS public.saas_plans (
  id TEXT PRIMARY KEY,
  code TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  description TEXT,
  price_kobo BIGINT NOT NULL DEFAULT 0,
  billing_cycle TEXT NOT NULL DEFAULT 'TERMLY' CHECK (billing_cycle IN ('MONTHLY', 'TERMLY', 'ANNUAL')),
  max_students INTEGER NOT NULL DEFAULT 500,
  max_staff INTEGER NOT NULL DEFAULT 50,
  custom_domain_allowed BOOLEAN NOT NULL DEFAULT true,
  default_modules JSONB NOT NULL DEFAULT '["admissions","students","academics","bursary","attendance","learning","staff","hostels","timetable","communications","reports","clinical_postings"]'::jsonb,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.school_subscriptions (
  id TEXT PRIMARY KEY,
  college_id TEXT UNIQUE NOT NULL REFERENCES public.colleges(id) ON DELETE CASCADE,
  plan_id TEXT REFERENCES public.saas_plans(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('TRIAL', 'ACTIVE', 'PAST_DUE', 'SUSPENDED')),
  billing_cycle TEXT NOT NULL DEFAULT 'TERMLY' CHECK (billing_cycle IN ('MONTHLY', 'TERMLY', 'ANNUAL')),
  amount_kobo BIGINT NOT NULL DEFAULT 0,
  current_period_start TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  current_period_end TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '120 days'),
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.saas_invoices (
  id TEXT PRIMARY KEY,
  invoice_number TEXT UNIQUE NOT NULL,
  college_id TEXT NOT NULL REFERENCES public.colleges(id) ON DELETE CASCADE,
  subscription_id TEXT REFERENCES public.school_subscriptions(id) ON DELETE SET NULL,
  description TEXT NOT NULL,
  amount_kobo BIGINT NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'ISSUED' CHECK (status IN ('DRAFT', 'ISSUED', 'PAID', 'OVERDUE', 'VOID')),
  due_date DATE NOT NULL DEFAULT (CURRENT_DATE + INTERVAL '14 days'),
  paid_at TIMESTAMPTZ,
  payment_reference TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Enable strict RLS (only OneCampusOS Platform Owners can read/manage SaaS billing tables)
ALTER TABLE public.saas_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.school_subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.saas_invoices ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "platform_owners_manage_plans" ON public.saas_plans;
CREATE POLICY "platform_owners_manage_plans" ON public.saas_plans
  FOR ALL USING (public.is_platform_owner()) WITH CHECK (public.is_platform_owner());

DROP POLICY IF EXISTS "platform_owners_manage_subscriptions" ON public.school_subscriptions;
CREATE POLICY "platform_owners_manage_subscriptions" ON public.school_subscriptions
  FOR ALL USING (public.is_platform_owner()) WITH CHECK (public.is_platform_owner());

DROP POLICY IF EXISTS "platform_owners_manage_invoices" ON public.saas_invoices;
CREATE POLICY "platform_owners_manage_invoices" ON public.saas_invoices
  FOR ALL USING (public.is_platform_owner()) WITH CHECK (public.is_platform_owner());

-- Seed 3 standard commercial plans (idempotent)
INSERT INTO public.saas_plans (id, code, name, description, price_kobo, billing_cycle, max_students, max_staff, custom_domain_allowed, default_modules)
VALUES
  (
    'plan-starter',
    'STARTER',
    'Starter School',
    'Core admissions, student records, attendance, and bursary for growing schools.',
    15000000,
    'TERMLY',
    500,
    40,
    false,
    '["admissions","students","academics","bursary","attendance","communications","reports"]'::jsonb
  ),
  (
    'plan-growth',
    'GROWTH',
    'Growth Institution',
    'Full academic & financial suite with LMS/CBT, Staff Payroll, Timetable, and Custom Domain.',
    35000000,
    'TERMLY',
    2500,
    150,
    true,
    '["admissions","students","academics","bursary","attendance","learning","staff","timetable","communications","reports"]'::jsonb
  ),
  (
    'plan-enterprise',
    'ENTERPRISE',
    'Enterprise Campus',
    'Unlimited multi-faculty institutional OS with Hostels, Clinical/SIWES Postings, UseOneID KYC, and SLA support.',
    75000000,
    'TERMLY',
    15000,
    1000,
    true,
    '["admissions","students","academics","bursary","attendance","learning","staff","hostels","timetable","communications","reports","clinical_postings"]'::jsonb
  )
ON CONFLICT (id) DO NOTHING;

-- Ensure existing schools have a subscription record
INSERT INTO public.school_subscriptions (id, college_id, plan_id, status, billing_cycle, amount_kobo)
SELECT
  'sub-' || t.college_id,
  t.college_id,
  CASE WHEN t.college_id = 'bethsaida' THEN 'plan-enterprise' ELSE 'plan-growth' END,
  CASE WHEN COALESCE(t.is_active, true) THEN 'ACTIVE' ELSE 'TRIAL' END,
  'TERMLY',
  CASE WHEN t.college_id = 'bethsaida' THEN 75000000 ELSE 35000000 END
FROM public.tenant_settings t
ON CONFLICT (college_id) DO NOTHING;
