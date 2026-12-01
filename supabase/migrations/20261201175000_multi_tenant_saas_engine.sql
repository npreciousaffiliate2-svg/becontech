-- Migration: 20261201175000_multi_tenant_saas_engine.sql
-- Enables 1-deployment Multi-Tenant SaaS across Health Colleges, Polytechnics, Universities, and Private Schools

ALTER TABLE public.tenant_settings
    ADD COLUMN IF NOT EXISTS institution_type TEXT NOT NULL DEFAULT 'HEALTH_COLLEGE',
    ADD COLUMN IF NOT EXISTS subdomain TEXT,
    ADD COLUMN IF NOT EXISTS custom_domain TEXT,
    ADD COLUMN IF NOT EXISTS primary_color TEXT NOT NULL DEFAULT '#0F7640',
    ADD COLUMN IF NOT EXISTS sidebar_color TEXT NOT NULL DEFAULT '#093322',
    ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT TRUE;

UPDATE public.tenant_settings
SET subdomain = coalesce(subdomain, 'bethsaida'),
    institution_type = coalesce(nullif(institution_type, ''), 'HEALTH_COLLEGE'),
    primary_color = coalesce(nullif(primary_color, ''), '#0F7640'),
    sidebar_color = coalesce(nullif(sidebar_color, ''), '#093322')
WHERE college_id = 'bethsaida';

CREATE UNIQUE INDEX IF NOT EXISTS tenant_settings_subdomain_uidx
    ON public.tenant_settings (lower(subdomain))
    WHERE subdomain IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS tenant_settings_custom_domain_uidx
    ON public.tenant_settings (lower(custom_domain))
    WHERE custom_domain IS NOT NULL;

-- Helper: returns the authenticated user's college_id (defaults to 'bethsaida' for legacy rows)
CREATE OR REPLACE FUNCTION public.current_college_id()
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT coalesce(
        (
            SELECT p.college_id
            FROM public.profiles p
            WHERE lower(p.email) = lower(coalesce(auth.jwt()->>'email', ''))
            LIMIT 1
        ),
        'bethsaida'
    );
$$;

-- Public tenant resolution RPC: resolves a school by custom domain, subdomain, or ?school=slug
CREATE OR REPLACE FUNCTION public.resolve_tenant_by_host(
    p_host TEXT DEFAULT NULL,
    p_slug TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_clean_host TEXT := lower(trim(regexp_replace(coalesce(p_host, ''), ':\d+$', '')));
    v_clean_slug TEXT := lower(trim(coalesce(p_slug, '')));
    v_sub TEXT;
    v_row RECORD;
BEGIN
    IF v_clean_slug <> '' THEN
        SELECT * INTO v_row
        FROM public.tenant_settings
        WHERE (lower(college_id) = v_clean_slug OR lower(coalesce(subdomain, '')) = v_clean_slug)
          AND coalesce(is_active, true) = true
        LIMIT 1;
    END IF;

    IF v_row IS NULL AND v_clean_host <> '' THEN
        SELECT * INTO v_row
        FROM public.tenant_settings
        WHERE lower(coalesce(custom_domain, '')) = v_clean_host
          AND coalesce(is_active, true) = true
        LIMIT 1;
    END IF;

    IF v_row IS NULL AND v_clean_host <> '' AND position('.' IN v_clean_host) > 0 THEN
        v_sub := split_part(v_clean_host, '.', 1);
        IF v_sub NOT IN ('www', 'app', 'portal', 'localhost') THEN
            SELECT * INTO v_row
            FROM public.tenant_settings
            WHERE (lower(coalesce(subdomain, '')) = v_sub OR lower(college_id) = v_sub)
              AND coalesce(is_active, true) = true
            LIMIT 1;
        END IF;
    END IF;

    IF v_row IS NULL THEN
        SELECT * INTO v_row
        FROM public.tenant_settings
        WHERE college_id = 'bethsaida'
        LIMIT 1;
    END IF;

    IF v_row IS NULL THEN
        RETURN NULL;
    END IF;

    RETURN jsonb_build_object(
        'collegeId', v_row.college_id,
        'institutionName', v_row.institution_name,
        'institutionAcronym', v_row.institution_acronym,
        'institutionType', coalesce(v_row.institution_type, 'HEALTH_COLLEGE'),
        'subdomain', v_row.subdomain,
        'customDomain', v_row.custom_domain,
        'primaryColor', coalesce(v_row.primary_color, '#0F7640'),
        'sidebarColor', coalesce(v_row.sidebar_color, '#093322'),
        'logoUrl', v_row.logo_url,
        'activeSession', v_row.active_session,
        'activeSemester', v_row.active_semester
    );
END;
$$;

GRANT EXECUTE ON FUNCTION public.resolve_tenant_by_host(TEXT, TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.current_college_id() TO authenticated;

NOTIFY pgrst, 'reload schema';
