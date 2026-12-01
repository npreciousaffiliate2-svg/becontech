interface ApiRequest {
  method?: string;
  headers: Record<string, string | string[] | undefined>;
  body?: any;
}

interface ApiResponse {
  status: (code: number) => ApiResponse;
  json: (data: any) => void;
}

declare const process: { env: Record<string, string | undefined> };

const VALID_INSTITUTION_TYPES = new Set([
  'HEALTH_COLLEGE',
  'POLYTECHNIC',
  'UNIVERSITY',
  'SECONDARY_SCHOOL',
]);

const DEFAULT_PERIOD_BY_TYPE: Record<string, string> = {
  HEALTH_COLLEGE: 'Harmattan Semester',
  POLYTECHNIC: 'First Semester',
  UNIVERSITY: 'First Semester',
  SECONDARY_SCHOOL: 'First Term',
};

async function verifySuperAdminCaller(
  req: ApiRequest,
  supabaseUrl: string,
  serviceRoleKey: string
): Promise<{ ok: boolean; email?: string; role?: string; collegeId?: string; error?: string; status?: number }> {
  const authHeader = String(req.headers.authorization || req.headers.Authorization || '');
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!token) {
    return { ok: false, status: 401, error: 'Missing Authorization bearer token.' };
  }

  const userRes = await fetch(`${supabaseUrl}/auth/v1/user`, {
    method: 'GET',
    headers: {
      apikey: serviceRoleKey,
      Authorization: `Bearer ${token}`,
    },
  });
  if (!userRes.ok) {
    return { ok: false, status: 401, error: 'Invalid or expired session token.' };
  }
  const authUser = await userRes.json();
  const callerEmail = String(authUser?.email || '').trim().toLowerCase();
  if (!callerEmail) {
    return { ok: false, status: 401, error: 'Authenticated user has no email.' };
  }

  const profRes = await fetch(
    `${supabaseUrl}/rest/v1/profiles?email=ilike.${encodeURIComponent(callerEmail)}&select=role,status,college_id&limit=1`,
    {
      headers: {
        apikey: serviceRoleKey,
        Authorization: `Bearer ${serviceRoleKey}`,
        Accept: 'application/json',
      },
    }
  );
  if (!profRes.ok) {
    return { ok: false, status: 403, error: 'Could not verify Super Admin permissions.' };
  }
  const profiles: { role?: string; status?: string; college_id?: string }[] = await profRes.json();
  const caller = profiles[0];
  if (!caller || caller.role !== 'SADMIN' || caller.status === 'SUSPENDED' || caller.status === 'EXITED') {
    return { ok: false, status: 403, error: 'Only Platform Super Admins can onboard or manage school tenants.' };
  }
  return { ok: true, email: callerEmail, role: caller.role, collegeId: caller.college_id || 'bethsaida' };
}

function sanitizeSlug(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
}

/**
 * Multi-Tenant School Provisioning API (/api/admin/tenants)
 * - GET: List all onboarded school tenants from public.tenant_settings
 * - POST: Onboard a newly closed school (Health College, Polytechnic, University, or Private School)
 *         in 1 atomic flow: creates tenant_settings + initial School Admin Supabase Auth login + profile + audit log.
 * - PATCH: Update school branding, institution_type, custom_domain, or pause/activate is_active.
 */
export default async function handler(req: ApiRequest, res: ApiResponse) {
  const supabaseUrl = (
    process.env.VITE_SUPABASE_URL ||
    process.env.SUPABASE_URL ||
    'https://fkurdkmokuvifgzrdlvm.supabase.co'
  ).replace(/\/$/, '');
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';

  if (!supabaseUrl || !serviceRoleKey) {
    return res.status(503).json({
      success: false,
      error: {
        code: 'ADMIN_API_NOT_CONFIGURED',
        message: 'SUPABASE_SERVICE_ROLE_KEY is required in server environment variables.',
      },
    });
  }

  const authCheck = await verifySuperAdminCaller(req, supabaseUrl, serviceRoleKey);
  if (!authCheck.ok) {
    return res.status(authCheck.status || 403).json({
      success: false,
      error: { code: 'FORBIDDEN', message: authCheck.error },
    });
  }

  // ─── GET: List all onboarded school tenants + live cross-school telemetry (SADMIN-only) ───
  if (req.method === 'GET') {
    const authHeaders = {
      apikey: serviceRoleKey,
      Authorization: `Bearer ${serviceRoleKey}`,
      Accept: 'application/json',
    };

    const [listRes, studentsRes, profilesRes, ticketsRes] = await Promise.all([
      fetch(
        `${supabaseUrl}/rest/v1/tenant_settings?select=college_id,institution_name,institution_acronym,institution_type,subdomain,custom_domain,primary_color,sidebar_color,active_session,active_semester,is_active,logo_url,official_email,official_phone,updated_at&order=updated_at.desc`,
        { headers: authHeaders }
      ),
      fetch(`${supabaseUrl}/rest/v1/students?select=college_id`, { headers: authHeaders }).catch(() => null),
      fetch(`${supabaseUrl}/rest/v1/profiles?select=college_id,status`, { headers: authHeaders }).catch(() => null),
      fetch(`${supabaseUrl}/rest/v1/support_tickets?select=college_id,status`, { headers: authHeaders }).catch(() => null),
    ]);

    if (!listRes.ok) {
      return res.status(502).json({
        success: false,
        error: { code: 'FETCH_FAILED', message: 'Could not load onboarded schools.' },
      });
    }

    const tenants: any[] = await listRes.json();
    const students: any[] = studentsRes && studentsRes.ok ? await studentsRes.json() : [];
    const profiles: any[] = profilesRes && profilesRes.ok ? await profilesRes.json() : [];
    const tickets: any[] = ticketsRes && ticketsRes.ok ? await ticketsRes.json() : [];

    const studentCounts = new Map<string, number>();
    students.forEach((row) => {
      const cid = String(row?.college_id || 'bethsaida');
      studentCounts.set(cid, (studentCounts.get(cid) || 0) + 1);
    });

    const userCounts = new Map<string, number>();
    profiles.forEach((row) => {
      if (row?.status === 'EXITED') return;
      const cid = String(row?.college_id || 'bethsaida');
      userCounts.set(cid, (userCounts.get(cid) || 0) + 1);
    });

    const openTicketCounts = new Map<string, number>();
    tickets.forEach((row) => {
      if (row?.status === 'RESOLVED' || row?.status === 'CLOSED') return;
      const cid = String(row?.college_id || 'bethsaida');
      openTicketCounts.set(cid, (openTicketCounts.get(cid) || 0) + 1);
    });

    const enriched = tenants.map((t) => {
      const cid = String(t.college_id);
      return {
        ...t,
        student_count: studentCounts.get(cid) || 0,
        user_count: userCounts.get(cid) || 0,
        open_ticket_count: openTicketCounts.get(cid) || 0,
      };
    });

    const summary = {
      totalSchools: enriched.length,
      activeSchools: enriched.filter((t) => t.is_active !== false).length,
      totalStudents: students.length,
      totalUsers: profiles.filter((p) => p?.status !== 'EXITED').length,
      openTickets: tickets.filter((t) => t?.status !== 'RESOLVED' && t?.status !== 'CLOSED').length,
    };

    return res.status(200).json({ success: true, data: enriched, summary });
  }

  let body: Record<string, any> = {};
  try {
    body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
  } catch {
    return res.status(400).json({
      success: false,
      error: { code: 'INVALID_JSON', message: 'Invalid JSON request body.' },
    });
  }

  // ─── POST: Onboard a new school tenant + initial School Admin account ───
  if (req.method === 'POST') {
    const institutionName = String(body.institutionName || '').trim();
    const institutionAcronym = String(body.institutionAcronym || '').trim().toUpperCase();
    const institutionType = String(body.institutionType || 'HEALTH_COLLEGE').trim().toUpperCase();
    const slug = sanitizeSlug(String(body.slug || body.subdomain || institutionAcronym || institutionName));
    const customDomain = String(body.customDomain || '').trim().toLowerCase() || null;
    const primaryColor = String(body.primaryColor || '#0F7640').trim();
    const sidebarColor = String(body.sidebarColor || '#093322').trim();
    const activeSession = String(body.activeSession || '2026/2027').trim();
    const activeSemester =
      String(body.activeSemester || '').trim() ||
      DEFAULT_PERIOD_BY_TYPE[institutionType] ||
      'First Semester';
    const officialEmail = String(body.officialEmail || body.adminEmail || '').trim().toLowerCase() || null;
    const officialPhone = String(body.officialPhone || '').trim() || null;
    const campusAddress = String(body.campusAddress || '').trim() || null;

    const adminEmail = String(body.adminEmail || '').trim().toLowerCase();
    const adminName = String(body.adminName || '').trim();
    const adminPassword = String(body.adminPassword || '');

    if (!institutionName || !slug) {
      return res.status(400).json({
        success: false,
        error: { code: 'VALIDATION_ERROR', message: 'Institution name and school slug/subdomain are required.' },
      });
    }
    if (!VALID_INSTITUTION_TYPES.has(institutionType)) {
      return res.status(400).json({
        success: false,
        error: { code: 'INVALID_TYPE', message: `Unsupported institution type: ${institutionType}` },
      });
    }
    if (!adminEmail || !adminEmail.includes('@') || !adminName || adminPassword.length < 8) {
      return res.status(400).json({
        success: false,
        error: {
          code: 'ADMIN_DETAILS_REQUIRED',
          message: 'Initial School Admin name, valid email, and password (min 8 chars) are required.',
        },
      });
    }

    // Ensure slug is not already taken
    const dupRes = await fetch(
      `${supabaseUrl}/rest/v1/tenant_settings?college_id=eq.${encodeURIComponent(slug)}&select=college_id&limit=1`,
      {
        headers: {
          apikey: serviceRoleKey,
          Authorization: `Bearer ${serviceRoleKey}`,
          Accept: 'application/json',
        },
      }
    );
    const existing = dupRes.ok ? await dupRes.json() : [];
    if (Array.isArray(existing) && existing.length > 0) {
      return res.status(409).json({
        success: false,
        error: { code: 'SLUG_EXISTS', message: `A school with slug "${slug}" is already onboarded.` },
      });
    }

    const shortAcronym = institutionAcronym || slug.toUpperCase().slice(0, 6);

    // 1. Create parent row in public.colleges (required by tenant_settings_college_id_fkey)
    const insertCollegeRes = await fetch(`${supabaseUrl}/rest/v1/colleges`, {
      method: 'POST',
      headers: {
        apikey: serviceRoleKey,
        Authorization: `Bearer ${serviceRoleKey}`,
        'Content-Type': 'application/json',
        Prefer: 'resolution=merge-duplicates,return=minimal',
      },
      body: JSON.stringify({
        id: slug,
        name: institutionName,
        short_name: shortAcronym,
        domain: customDomain || `${slug}.campusone.ng`,
        active_session: activeSession,
        active_semester: activeSemester,
        updated_at: new Date().toISOString(),
      }),
    });

    if (!insertCollegeRes.ok) {
      const errText = await insertCollegeRes.text();
      return res.status(500).json({
        success: false,
        error: { code: 'COLLEGE_CREATE_FAILED', message: errText || 'Failed to register school in colleges table.' },
      });
    }

    // 2. Create tenant_settings row (satisfying all NOT NULL columns)
    const tenantPayload = {
      id: `tenant-${slug}`,
      college_id: slug,
      institution_name: institutionName,
      institution_acronym: shortAcronym,
      institution_code: shortAcronym,
      institution_type: institutionType,
      subdomain: slug,
      custom_domain: customDomain,
      primary_color: primaryColor,
      sidebar_color: sidebarColor,
      active_session: activeSession,
      active_semester: activeSemester,
      official_email: officialEmail || adminEmail,
      official_phone: officialPhone || 'Not provided yet',
      campus_address: campusAddress || 'Campus address to be updated in School Settings',
      session_timeout_mins: 90,
      is_active: true,
      updated_at: new Date().toISOString(),
    };

    const insertTenantRes = await fetch(`${supabaseUrl}/rest/v1/tenant_settings`, {
      method: 'POST',
      headers: {
        apikey: serviceRoleKey,
        Authorization: `Bearer ${serviceRoleKey}`,
        'Content-Type': 'application/json',
        Prefer: 'return=representation',
      },
      body: JSON.stringify(tenantPayload),
    });

    if (!insertTenantRes.ok) {
      const errText = await insertTenantRes.text();
      return res.status(500).json({
        success: false,
        error: { code: 'TENANT_CREATE_FAILED', message: errText || 'Failed to create school tenant.' },
      });
    }

    const createdTenants = await insertTenantRes.json();
    const createdTenant = Array.isArray(createdTenants) ? createdTenants[0] : createdTenants;

    // 2. Provision initial School Admin in Supabase Auth (role = PROVOST so they control their own school only)
    const createAuthRes = await fetch(`${supabaseUrl}/auth/v1/admin/users`, {
      method: 'POST',
      headers: {
        apikey: serviceRoleKey,
        Authorization: `Bearer ${serviceRoleKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        email: adminEmail,
        password: adminPassword,
        email_confirm: true,
        user_metadata: { full_name: adminName, role: 'PROVOST', college_id: slug },
      }),
    });

    const authCreated = await createAuthRes.json();
    let adminWarning: string | undefined;
    if (createAuthRes.ok && authCreated?.id) {
      await fetch(`${supabaseUrl}/rest/v1/profiles`, {
        method: 'POST',
        headers: {
          apikey: serviceRoleKey,
          Authorization: `Bearer ${serviceRoleKey}`,
          'Content-Type': 'application/json',
          Prefer: 'resolution=merge-duplicates,return=minimal',
        },
        body: JSON.stringify({
          id: authCreated.id,
          auth_user_id: authCreated.id,
          college_id: slug,
          email: adminEmail,
          full_name: adminName,
          role: 'PROVOST',
          status: 'ACTIVE',
        }),
      });
    } else {
      adminWarning = authCreated?.msg || authCreated?.message || 'School created, but admin email may already exist in Auth.';
    }

    // 3. Record audit log
    await fetch(`${supabaseUrl}/rest/v1/audit_logs`, {
      method: 'POST',
      headers: {
        apikey: serviceRoleKey,
        Authorization: `Bearer ${serviceRoleKey}`,
        'Content-Type': 'application/json',
        Prefer: 'return=minimal',
      },
      body: JSON.stringify({
        id: `aud-ten-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        college_id: slug,
        actor_id: authCheck.email || 'sadmin',
        actor_role: 'SADMIN',
        action: 'TENANT_ONBOARDED',
        entity_type: 'SCHOOL_TENANT',
        entity_id: slug,
        after_snapshot: { institutionName, institutionType, subdomain: slug, customDomain, adminEmail },
        timestamp: new Date().toISOString(),
      }),
    }).catch(() => undefined);

    return res.status(201).json({
      success: true,
      data: createdTenant,
      warning: adminWarning,
    });
  }

  // ─── PATCH: Update school tenant configuration or status ───
  if (req.method === 'PATCH') {
    const collegeId = sanitizeSlug(String(body.collegeId || body.college_id || ''));
    if (!collegeId) {
      return res.status(400).json({
        success: false,
        error: { code: 'COLLEGE_ID_REQUIRED', message: 'Target school collegeId is required.' },
      });
    }
    if (collegeId === 'bethsaida' && body.isActive === false) {
      return res.status(400).json({
        success: false,
        error: { code: 'PROTECTED_TENANT', message: 'The primary flagship tenant cannot be deactivated.' },
      });
    }

    const patch: Record<string, any> = { updated_at: new Date().toISOString() };
    if (typeof body.institutionName === 'string' && body.institutionName.trim()) {
      patch.institution_name = body.institutionName.trim();
    }
    if (typeof body.institutionAcronym === 'string' && body.institutionAcronym.trim()) {
      patch.institution_acronym = body.institutionAcronym.trim().toUpperCase();
    }
    if (typeof body.institutionType === 'string' && VALID_INSTITUTION_TYPES.has(body.institutionType.toUpperCase())) {
      patch.institution_type = body.institutionType.toUpperCase();
    }
    if (body.customDomain !== undefined) {
      patch.custom_domain = String(body.customDomain || '').trim().toLowerCase() || null;
    }
    if (typeof body.primaryColor === 'string' && body.primaryColor.trim()) {
      patch.primary_color = body.primaryColor.trim();
    }
    if (typeof body.sidebarColor === 'string' && body.sidebarColor.trim()) {
      patch.sidebar_color = body.sidebarColor.trim();
    }
    if (typeof body.isActive === 'boolean') {
      patch.is_active = body.isActive;
    }

    const updateRes = await fetch(
      `${supabaseUrl}/rest/v1/tenant_settings?college_id=eq.${encodeURIComponent(collegeId)}`,
      {
        method: 'PATCH',
        headers: {
          apikey: serviceRoleKey,
          Authorization: `Bearer ${serviceRoleKey}`,
          'Content-Type': 'application/json',
          Prefer: 'return=representation',
        },
        body: JSON.stringify(patch),
      }
    );

    if (!updateRes.ok) {
      return res.status(500).json({
        success: false,
        error: { code: 'UPDATE_FAILED', message: 'Could not update school tenant.' },
      });
    }
    const updated = await updateRes.json();
    return res.status(200).json({ success: true, data: Array.isArray(updated) ? updated[0] : updated });
  }

  return res.status(405).json({
    success: false,
    error: { code: 'METHOD_NOT_ALLOWED', message: 'Use GET, POST, or PATCH.' },
  });
}
