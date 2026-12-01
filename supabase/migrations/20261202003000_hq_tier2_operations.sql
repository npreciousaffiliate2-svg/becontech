-- Tier 2 OneCampusOS HQ Operations:
-- 1) Platform Announcements (HQ -> School Admins)
-- 2) Integration & Webhook Delivery Event Logs (integration_events)

CREATE TABLE IF NOT EXISTS public.platform_announcements (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  severity TEXT NOT NULL DEFAULT 'INFO' CHECK (severity IN ('INFO', 'RELEASE', 'MAINTENANCE', 'BILLING')),
  target_college_id TEXT REFERENCES public.colleges(id) ON DELETE CASCADE,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_by TEXT,
  expires_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.integration_events (
  id TEXT PRIMARY KEY,
  college_id TEXT NOT NULL REFERENCES public.colleges(id) ON DELETE CASCADE,
  gateway_type TEXT NOT NULL,
  event_type TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'SUCCESS' CHECK (status IN ('SUCCESS', 'FAILED')),
  recipient_or_ref TEXT,
  error_message TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_integration_events_college_created
  ON public.integration_events (college_id, created_at DESC);

ALTER TABLE public.platform_announcements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.integration_events ENABLE ROW LEVEL SECURITY;

-- Platform Owners manage all announcements
DROP POLICY IF EXISTS "platform_owners_manage_announcements" ON public.platform_announcements;
CREATE POLICY "platform_owners_manage_announcements" ON public.platform_announcements
  FOR ALL USING (public.is_platform_owner()) WITH CHECK (public.is_platform_owner());

-- Authenticated school users can read active announcements targeted to all schools or their own college_id
DROP POLICY IF EXISTS "schools_read_active_announcements" ON public.platform_announcements;
CREATE POLICY "schools_read_active_announcements" ON public.platform_announcements
  FOR SELECT USING (
    is_active = true
    AND (expires_at IS NULL OR expires_at > NOW())
    AND (target_college_id IS NULL OR public.same_tenant(target_college_id))
  );

-- Integration events: Platform Owners see all; each school sees only its own
DROP POLICY IF EXISTS "platform_owners_and_tenant_read_int_events" ON public.integration_events;
CREATE POLICY "platform_owners_and_tenant_read_int_events" ON public.integration_events
  FOR SELECT USING (public.is_platform_owner() OR public.same_tenant(college_id));
