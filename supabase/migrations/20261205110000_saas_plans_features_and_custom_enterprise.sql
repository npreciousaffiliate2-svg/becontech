-- Add editable feature line items, custom pricing flag, and sort ordering to saas_plans.
-- Rename current 3rd tier ('Enterprise Campus') to 'Campus Scale' and add 4th tier 'Custom Enterprise'.

ALTER TABLE public.saas_plans
  ADD COLUMN IF NOT EXISTS features JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS is_custom_pricing BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS sort_order INTEGER NOT NULL DEFAULT 10;

-- Update sort order & default editable line items for existing plans (idempotent)
UPDATE public.saas_plans
SET
  sort_order = 10,
  features = CASE
    WHEN jsonb_array_length(COALESCE(features, '[]'::jsonb)) = 0 THEN
      '[
        "Up to 500 students & 40 staff accounts",
        "Instant school web address (subdomain)",
        "Online admissions, attendance & bursary",
        "Online fee collection & instant receipts",
        "Branded school emails & announcements"
      ]'::jsonb
    ELSE features
  END
WHERE id = 'plan-starter' OR code = 'STARTER';

UPDATE public.saas_plans
SET
  sort_order = 20,
  features = CASE
    WHEN jsonb_array_length(COALESCE(features, '[]'::jsonb)) = 0 THEN
      '[
        "Up to 1,500 students & 150 staff accounts",
        "Your own custom school domain included",
        "Online LMS, CBT practice tests & timetable",
        "Staff HR, payroll & full academic broadsheets",
        "Branded school emails & SMS notices"
      ]'::jsonb
    ELSE features
  END
WHERE id = 'plan-growth' OR code = 'GROWTH';

UPDATE public.saas_plans
SET
  name = CASE WHEN name = 'Enterprise Campus' THEN 'Campus Scale' ELSE name END,
  sort_order = 30,
  features = CASE
    WHEN jsonb_array_length(COALESCE(features, '[]'::jsonb)) = 0 THEN
      '[
        "Up to 3,500 students & 1,000 staff accounts",
        "Your own custom school domain included",
        "Hostels, Clinical/SIWES postings & accreditation reports",
        "UseOneID KYC verification & audit vault",
        "Priority onboarding & institutional support"
      ]'::jsonb
    ELSE features
  END
WHERE id = 'plan-enterprise' OR code = 'ENTERPRISE';

-- Insert 4th tier: Custom Enterprise (Talk to Our Team)
INSERT INTO public.saas_plans (
  id,
  code,
  name,
  description,
  price_kobo,
  billing_cycle,
  max_students,
  max_staff,
  custom_domain_allowed,
  is_custom_pricing,
  sort_order,
  features,
  default_modules,
  is_active
)
VALUES (
  'plan-custom-enterprise',
  'CUSTOM_ENTERPRISE',
  'Custom Enterprise',
  'Tailored institutional deployment for large universities, multi-school groups, and education networks with dedicated SLA.',
  0,
  'TERMLY',
  100000,
  10000,
  true,
  true,
  40,
  '[
    "Unlimited students & staff accounts",
    "Custom school domain & SSL included",
    "Dedicated onboarding & legacy data migration",
    "Custom integrations, API & UseOneID KYC",
    "Priority 24/7 SLA & dedicated account manager"
  ]'::jsonb,
  '["admissions","students","academics","bursary","attendance","learning","staff","hostels","timetable","communications","reports","clinical_postings"]'::jsonb,
  true
)
ON CONFLICT (id) DO UPDATE SET
  name = EXCLUDED.name,
  description = EXCLUDED.description,
  is_custom_pricing = true,
  sort_order = 40,
  is_active = true,
  updated_at = NOW();
