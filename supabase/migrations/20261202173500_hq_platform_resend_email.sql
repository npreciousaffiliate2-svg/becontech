-- ============================================================================
-- OneCampusOS: HQ Platform Master Resend Email Gateway (Hybrid Default for Schools)
-- ============================================================================

ALTER TABLE public.hq_billing_settings
  ADD COLUMN IF NOT EXISTS resend_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS resend_api_key TEXT,
  ADD COLUMN IF NOT EXISTS resend_sender_email TEXT;
