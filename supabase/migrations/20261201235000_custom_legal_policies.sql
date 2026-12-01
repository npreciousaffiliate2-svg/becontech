-- Add per-school custom Privacy Policy & Terms of Service columns (optional; dynamic default used when blank)
ALTER TABLE public.tenant_settings
  ADD COLUMN IF NOT EXISTS privacy_policy_text TEXT,
  ADD COLUMN IF NOT EXISTS terms_of_service_text TEXT;

-- Update resolve_tenant_by_host to return custom legal texts and recognize onecampusos.vercel.app
CREATE OR REPLACE FUNCTION public.resolve_tenant_by_host(
  p_host TEXT DEFAULT NULL,
  p_slug TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_host TEXT := lower(trim(COALESCE(p_host, '')));
  v_slug TEXT := lower(trim(COALESCE(p_slug, '')));
  v_sub TEXT := split_part(v_host, '.', 1);
  v_row RECORD;
BEGIN
  SELECT
    t.college_id,
    t.institution_name,
    t.institution_acronym,
    t.institution_type,
    t.subdomain,
    t.custom_domain,
    t.primary_color,
    t.sidebar_color,
    t.logo_url,
    t.official_email,
    t.official_phone,
    t.campus_address,
    t.website_url,
    t.active_session,
    t.active_semester,
    COALESCE(t.is_active, true) AS is_active,
    COALESCE(t.maintenance_mode, false) AS maintenance_mode,
    t.maintenance_title,
    t.maintenance_message,
    t.maintenance_eta,
    t.privacy_policy_text,
    t.terms_of_service_text
  INTO v_row
  FROM public.tenant_settings t
  WHERE (
      (v_slug <> '' AND (lower(COALESCE(t.subdomain, '')) = v_slug OR lower(t.college_id) = v_slug))
      OR (v_host <> '' AND lower(COALESCE(t.custom_domain, '')) = v_host)
      OR (
        v_sub <> ''
        AND v_sub NOT IN ('www', 'localhost', '127', 'becontech', 'onecampusos', 'portal', 'hq')
        AND lower(COALESCE(t.subdomain, '')) = v_sub
      )
    )
  LIMIT 1;

  IF NOT FOUND AND v_slug = '' THEN
    SELECT
      t.college_id,
      t.institution_name,
      t.institution_acronym,
      t.institution_type,
      t.subdomain,
      t.custom_domain,
      t.primary_color,
      t.sidebar_color,
      t.logo_url,
      t.official_email,
      t.official_phone,
      t.campus_address,
      t.website_url,
      t.active_session,
      t.active_semester,
      COALESCE(t.is_active, true) AS is_active,
      COALESCE(t.maintenance_mode, false) AS maintenance_mode,
      t.maintenance_title,
      t.maintenance_message,
      t.maintenance_eta,
      t.privacy_policy_text,
      t.terms_of_service_text
    INTO v_row
    FROM public.tenant_settings t
    WHERE t.college_id = 'bethsaida'
    LIMIT 1;
  END IF;

  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  RETURN jsonb_build_object(
    'collegeId', v_row.college_id,
    'institutionName', v_row.institution_name,
    'institutionAcronym', v_row.institution_acronym,
    'institutionType', COALESCE(v_row.institution_type, 'HEALTH_COLLEGE'),
    'subdomain', COALESCE(v_row.subdomain, v_row.college_id),
    'customDomain', v_row.custom_domain,
    'primaryColor', COALESCE(v_row.primary_color, '#0F7640'),
    'sidebarColor', COALESCE(v_row.sidebar_color, '#093322'),
    'logoUrl', v_row.logo_url,
    'officialEmail', COALESCE(v_row.official_email, ''),
    'officialPhone', COALESCE(v_row.official_phone, ''),
    'campusAddress', COALESCE(v_row.campus_address, ''),
    'websiteUrl', COALESCE(v_row.website_url, ''),
    'activeSession', v_row.active_session,
    'activeSemester', v_row.active_semester,
    'isActive', v_row.is_active,
    'maintenanceMode', v_row.maintenance_mode,
    'maintenanceTitle', v_row.maintenance_title,
    'maintenanceMessage', v_row.maintenance_message,
    'maintenanceEta', v_row.maintenance_eta,
    'privacyPolicyText', COALESCE(v_row.privacy_policy_text, ''),
    'termsOfServiceText', COALESCE(v_row.terms_of_service_text, '')
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.resolve_tenant_by_host(TEXT, TEXT) TO anon, authenticated;
