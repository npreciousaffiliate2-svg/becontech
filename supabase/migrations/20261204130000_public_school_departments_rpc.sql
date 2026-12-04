-- Public read-only RPC for prospective students (/apply, /check-admission, /portal)
-- Returns only non-archived departments & programmes for the requested school (strictly tenant-isolated).
-- Keeps operational_records RLS strictly locked down for all private modules.

CREATE OR REPLACE FUNCTION public.get_public_school_departments(p_college_id TEXT)
RETURNS JSONB
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(
    jsonb_agg(r.payload ORDER BY r.updated_at ASC),
    '[]'::jsonb
  )
  FROM public.operational_records r
  WHERE r.college_id = LOWER(TRIM(COALESCE(p_college_id, '')))
    AND r.record_kind = 'registry.departments'
    AND COALESCE((r.payload->>'isArchived')::boolean, false) = false;
$$;

REVOKE ALL ON FUNCTION public.get_public_school_departments(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_public_school_departments(TEXT) TO anon, authenticated;
