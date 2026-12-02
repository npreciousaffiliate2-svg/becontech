-- Public-safe RPC for per-school UseOneID Client ID & Test/Live mode
-- Exposes ONLY public_key (Client ID), is_enabled, and is_live_mode. NEVER exposes secret_key or webhook_secret.

DROP FUNCTION IF EXISTS public.get_public_useoneid_config(TEXT);

CREATE OR REPLACE FUNCTION public.get_public_useoneid_config(
  p_college_id TEXT DEFAULT 'bethsaida'
)
RETURNS JSONB
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(
    (
      SELECT jsonb_build_object(
        'isEnabled', COALESCE(i.is_enabled, false),
        'isLiveMode', (upper(COALESCE(i.environment, 'TEST')) = 'LIVE'),
        'clientId', COALESCE(trim(i.public_key), '')
      )
      FROM public.integration_settings i
      WHERE lower(i.college_id) = lower(trim(COALESCE(p_college_id, '')))
        AND i.gateway_type = 'identity_useoneid'
      LIMIT 1
    ),
    jsonb_build_object(
      'isEnabled', false,
      'isLiveMode', false,
      'clientId', ''
    )
  );
$$;

GRANT EXECUTE ON FUNCTION public.get_public_useoneid_config(TEXT) TO anon, authenticated;
