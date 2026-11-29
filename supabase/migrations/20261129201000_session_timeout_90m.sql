-- Migration: 20261129201000_session_timeout_90m.sql
-- Sets default institutional session idle timeout to 90 minutes (1 hour 30 minutes)

ALTER TABLE public.tenant_settings
    ALTER COLUMN session_timeout_mins SET DEFAULT 90;

UPDATE public.tenant_settings
SET session_timeout_mins = 90
WHERE college_id = 'bethsaida'
  AND coalesce(session_timeout_mins, 15) < 90;
