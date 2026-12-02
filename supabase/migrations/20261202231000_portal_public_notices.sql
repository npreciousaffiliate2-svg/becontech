-- 1. Add per-school dynamic Public Portal Notices column to tenant_settings
ALTER TABLE public.tenant_settings
  ADD COLUMN IF NOT EXISTS portal_notices JSONB NOT NULL DEFAULT '[]'::jsonb;

-- 2. Extend resolve_tenant_by_host to include portalNotices for unauthenticated public portal visitors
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
    t.site_title,
    t.favicon_url,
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
    t.terms_of_service_text,
    t.portal_banner_text,
    t.portal_hero_title,
    t.portal_hero_subtitle,
    t.portal_hero_image_url,
    t.portal_entry_requirements,
    COALESCE(t.portal_notices, '[]'::jsonb) AS portal_notices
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
      t.site_title,
      t.favicon_url,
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
      t.terms_of_service_text,
      t.portal_banner_text,
      t.portal_hero_title,
      t.portal_hero_subtitle,
      t.portal_hero_image_url,
      t.portal_entry_requirements,
      COALESCE(t.portal_notices, '[]'::jsonb) AS portal_notices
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
    'institutionType', v_row.institution_type,
    'subdomain', v_row.subdomain,
    'customDomain', v_row.custom_domain,
    'primaryColor', COALESCE(v_row.primary_color, '#0F7640'),
    'sidebarColor', COALESCE(v_row.sidebar_color, '#093322'),
    'logoUrl', v_row.logo_url,
    'siteTitle', v_row.site_title,
    'faviconUrl', v_row.favicon_url,
    'officialEmail', v_row.official_email,
    'officialPhone', v_row.official_phone,
    'campusAddress', v_row.campus_address,
    'websiteUrl', v_row.website_url,
    'activeSession', v_row.active_session,
    'activeSemester', v_row.active_semester,
    'isActive', v_row.is_active,
    'maintenanceMode', v_row.maintenance_mode,
    'maintenanceTitle', v_row.maintenance_title,
    'maintenanceMessage', v_row.maintenance_message,
    'maintenanceEta', v_row.maintenance_eta,
    'privacyPolicyText', v_row.privacy_policy_text,
    'termsOfServiceText', v_row.terms_of_service_text,
    'portalBannerText', v_row.portal_banner_text,
    'portalHeroTitle', v_row.portal_hero_title,
    'portalHeroSubtitle', v_row.portal_hero_subtitle,
    'portalHeroImageUrl', v_row.portal_hero_image_url,
    'portalEntryRequirements', v_row.portal_entry_requirements,
    'portalNotices', v_row.portal_notices
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.resolve_tenant_by_host(TEXT, TEXT) TO anon, authenticated;

-- 3. Allow authenticated school members to read their own school's subscription status (for 14-day trial banner & expiry gate)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'school_subscriptions'
      AND policyname = 'school_members_read_own_subscription'
  ) THEN
    CREATE POLICY school_members_read_own_subscription
      ON public.school_subscriptions
      FOR SELECT
      TO authenticated
      USING (
        college_id = (
          SELECT up.college_id
          FROM public.profiles up
          WHERE up.id = auth.uid()::text
          LIMIT 1
        )
      );
  END IF;
END $$;
