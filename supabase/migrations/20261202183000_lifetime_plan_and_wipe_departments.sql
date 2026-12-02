-- ============================================================================
-- OneCampusOS: HQ-Only LIFETIME Plan Support + Clean Wipe of Seeded Departments
-- (Original Bethsaida departments backed up in BETHSAIDA_DEPARTMENTS_BACKUP.md)
-- ============================================================================

-- 1. Allow 'LIFETIME' billing_cycle on saas_plans and school_subscriptions
ALTER TABLE public.saas_plans
  ADD COLUMN IF NOT EXISTS is_private BOOLEAN NOT NULL DEFAULT FALSE;

DO $$
DECLARE
  con RECORD;
BEGIN
  FOR con IN
    SELECT conname, conrelid::regclass AS tbl
    FROM pg_constraint
    WHERE conrelid IN ('public.saas_plans'::regclass, 'public.school_subscriptions'::regclass)
      AND contype = 'c'
      AND pg_get_constraintdef(oid) ILIKE '%billing_cycle%'
  LOOP
    EXECUTE format('ALTER TABLE %s DROP CONSTRAINT IF EXISTS %I', con.tbl, con.conname);
  END LOOP;
END $$;

ALTER TABLE public.saas_plans
  ADD CONSTRAINT saas_plans_billing_cycle_check
  CHECK (billing_cycle IN ('MONTHLY', 'TERMLY', 'ANNUAL', 'LIFETIME'));

ALTER TABLE public.school_subscriptions
  ADD CONSTRAINT school_subscriptions_billing_cycle_check
  CHECK (billing_cycle IN ('MONTHLY', 'TERMLY', 'ANNUAL', 'LIFETIME'));

-- 2. Wipe pre-seeded departments as requested by owner (backed up in BETHSAIDA_DEPARTMENTS_BACKUP.md)
DELETE FROM public.departments;
DELETE FROM public.operational_records WHERE record_kind = 'registry.departments';
