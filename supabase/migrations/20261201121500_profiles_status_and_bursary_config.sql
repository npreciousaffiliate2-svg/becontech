-- Migration: 20261201121500_profiles_status_and_bursary_config.sql
-- Adds account status & offboarding tracking to profiles, plus installment policy & student ID card fee to tenant_settings

ALTER TABLE public.profiles
    ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'ACTIVE',
    ADD COLUMN IF NOT EXISTS offboarded_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS offboard_reason TEXT;

ALTER TABLE public.tenant_settings
    ADD COLUMN IF NOT EXISTS installments_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    ADD COLUMN IF NOT EXISTS min_installment_percent INT NOT NULL DEFAULT 50,
    ADD COLUMN IF NOT EXISTS max_installments INT NOT NULL DEFAULT 2,
    ADD COLUMN IF NOT EXISTS student_id_card_fee_kobo BIGINT NOT NULL DEFAULT 500000;

NOTIFY pgrst, 'reload schema';
