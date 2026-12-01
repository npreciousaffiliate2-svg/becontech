-- Per-School UseOneID Configuration (Public Safe RPC + Flagship Default Row)
-- Exposes ONLY public non-secret fields (clientId, isEnabled, environment) for browser SDKs.
-- Secret keys (secret_key, webhook_secret) remain strictly server-side in integration_settings.

INSERT INTO public.integration_settings (
  id,
  college_id,
  gateway_type,
  provider,
  is_enabled,
  environment,
  public_key,
  updated_at
)
VALUES (
  'gw-useoneid-01',
  'bethsaida',
  'identity_useoneid',
  'UseOneID KYC & Digital Trust',
  true,
  'LIVE',
  'cid_bf27f8dd65c77b0eec105349',
  now()
)
ON CONFLICT (id) DO NOTHING;

CREATE OR REPLACE FUNCTION public.get_public_useoneid_config(p_college_id TEXT DEFAULT 'bethsaida')
RETURNS JSONB
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(
    (
      SELECT jsonb_build_object(
        'collegeId', i.college_id,
        'isEnabled', COALESCE(i.is_enabled, false),
        'environment', COALESCE(i.environment, 'LIVE'),
        'clientId', NULLIF(trim(COALESCE(i.public_key, '')), '')
      )
      FROM public.integration_settings i
      WHERE i.college_id = COALESCE(NULLIF(lower(trim(p_college_id)), ''), 'bethsaida')
        AND i.gateway_type = 'identity_useoneid'
      LIMIT 1
    ),
    jsonb_build_object(
      'collegeId', COALESCE(NULLIF(lower(trim(p_college_id)), ''), 'bethsaida'),
      'isEnabled', false,
      'environment', 'LIVE',
      'clientId', NULL
    )
  );
$$;

GRANT EXECUTE ON FUNCTION public.get_public_useoneid_config(TEXT) TO anon, authenticated;
