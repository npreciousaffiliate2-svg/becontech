import { serve } from 'https://deno.land/std@0.224.0/http/server.ts';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'GET, POST, PATCH, OPTIONS',
};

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

function jsonResponse(payload: unknown, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
  });
}

function sanitizeSlug(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
}

async function verifySuperAdmin(req: Request, supabaseUrl: string, serviceRoleKey: string) {
  const authHeader = req.headers.get('authorization') || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!token) return { ok: false, status: 401, error: 'Missing Authorization bearer token.' };

  const userRes = await fetch(`${supabaseUrl}/auth/v1/user`, {
    headers: { apikey: serviceRoleKey, Authorization: `Bearer ${token}` },
  });
  if (!userRes.ok) return { ok: false, status: 401, error: 'Invalid or expired session token.' };
  const authUser = await userRes.json();
  const callerEmail = String(authUser?.email || '').trim().toLowerCase();
  if (!callerEmail) return { ok: false, status: 401, error: 'Authenticated user has no email.' };

  const profRes = await fetch(
    `${supabaseUrl}/rest/v1/profiles?email=ilike.${encodeURIComponent(callerEmail)}&select=role,status&limit=1`,
    {
      headers: {
        apikey: serviceRoleKey,
        Authorization: `Bearer ${serviceRoleKey}`,
        Accept: 'application/json',
      },
    }
  );
  if (!profRes.ok) return { ok: false, status: 403, error: 'Could not verify Super Admin permissions.' };
  const profiles: { role?: string; status?: string }[] = await profRes.json();
  const caller = profiles[0];
  if (!caller || caller.role !== 'SADMIN' || caller.status === 'SUSPENDED' || caller.status === 'EXITED') {
    return { ok: false, status: 403, error: 'Only Platform Super Admins can manage school tenants.' };
  }
  return { ok: true, email: callerEmail };
}

serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: CORS_HEADERS });
  }

  const supabaseUrl = (Deno.env.get('SUPABASE_URL') || 'https://fkurdkmokuvifgzrdlvm.supabase.co').replace(/\/$/, '');
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';
  if (!serviceRoleKey) {
    return jsonResponse({ success: false, error: { code: 'MISSING_KEY', message: 'SUPABASE_SERVICE_ROLE_KEY not set.' } }, 503);
  }

  const authCheck = await verifySuperAdmin(req, supabaseUrl, serviceRoleKey);
  if (!authCheck.ok) {
    return jsonResponse({ success: false, error: { code: 'FORBIDDEN', message: authCheck.error } }, authCheck.status || 403);
  }

  const restHeaders = {
    apikey: serviceRoleKey,
    Authorization: `Bearer ${serviceRoleKey}`,
    Accept: 'application/json',
  };

  if (req.method === 'GET') {
    const [listRes, studentsRes, profilesRes, ticketsRes] = await Promise.all([
      fetch(
        `${supabaseUrl}/rest/v1/tenant_settings?select=college_id,institution_name,institution_acronym,institution_type,subdomain,custom_domain,primary_color,sidebar_color,active_session,active_semester,is_active,logo_url,official_email,official_phone,updated_at&order=updated_at.desc`,
        { headers: restHeaders }
      ),
      fetch(`${supabaseUrl}/rest/v1/students?select=college_id`, { headers: restHeaders }).catch(() => null),
      fetch(`${supabaseUrl}/rest/v1/profiles?select=college_id,status`, { headers: restHeaders }).catch(() => null),
      fetch(`${supabaseUrl}/rest/v1/support_tickets?select=college_id,status`, { headers: restHeaders }).catch(() => null),
    ]);

    if (!listRes.ok) {
      return jsonResponse({ success: false, error: { code: 'FETCH_FAILED', message: 'Could not load onboarded schools.' } }, 502);
    }

    const tenants: any[] = await listRes.json();
    const students: any[] = studentsRes && studentsRes.ok ? await studentsRes.json() : [];
    const profiles: any[] = profilesRes && profilesRes.ok ? await profilesRes.json() : [];
    const tickets: any[] = ticketsRes && ticketsRes.ok ? await ticketsRes.json() : [];

    const enriched = tenants.map((t) => {
      const cid = String(t.college_id);
      return {
        ...t,
        student_count: students.filter((s) => String(s?.college_id || 'bethsaida') === cid).length,
        user_count: profiles.filter((p) => String(p?.college_id || 'bethsaida') === cid && p?.status !== 'EXITED').length,
        open_ticket_count: tickets.filter(
          (tk) => String(tk?.college_id || 'bethsaida') === cid && tk?.status !== 'RESOLVED' && tk?.status !== 'CLOSED'
        ).length,
      };
    });

    const summary = {
      totalSchools: enriched.length,
      activeSchools: enriched.filter((t) => t.is_active !== false).length,
      totalStudents: students.length,
      totalUsers: profiles.filter((p) => p?.status !== 'EXITED').length,
      openTickets: tickets.filter((t) => t?.status !== 'RESOLVED' && t?.status !== 'CLOSED').length,
    };

    return jsonResponse({ success: true, data: enriched, summary });
  }

  let body: Record<string, any> = {};
  try {
    body = await req.json();
  } catch {
    return jsonResponse({ success: false, error: { code: 'INVALID_JSON', message: 'Invalid JSON body.' } }, 400);
  }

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
    const officialEmail = String(body.officialEmail || body.adminEmail || '').trim().toLowerCase();
    const officialPhone = String(body.officialPhone || '').trim() || 'Not provided yet';
    const campusAddress = String(body.campusAddress || '').trim() || 'Campus address to be updated in School Settings';
    const shortAcronym = institutionAcronym || slug.toUpperCase().slice(0, 6);

    const adminEmail = String(body.adminEmail || '').trim().toLowerCase();
    const adminName = String(body.adminName || '').trim();
    const adminPassword = String(body.adminPassword || '');

    if (!institutionName || !slug) {
      return jsonResponse({ success: false, error: { code: 'VALIDATION_ERROR', message: 'Institution name and school slug are required.' } }, 400);
    }
    if (!VALID_INSTITUTION_TYPES.has(institutionType)) {
      return jsonResponse({ success: false, error: { code: 'INVALID_TYPE', message: `Unsupported institution type: ${institutionType}` } }, 400);
    }
    if (!adminEmail || !adminEmail.includes('@') || !adminName || adminPassword.length < 8) {
      return jsonResponse({ success: false, error: { code: 'ADMIN_REQUIRED', message: 'Initial School Admin name, valid email, and password (min 8 chars) are required.' } }, 400);
    }

    const dupRes = await fetch(
      `${supabaseUrl}/rest/v1/tenant_settings?college_id=eq.${encodeURIComponent(slug)}&select=college_id&limit=1`,
      { headers: restHeaders }
    );
    const existing = dupRes.ok ? await dupRes.json() : [];
    if (Array.isArray(existing) && existing.length > 0) {
      return jsonResponse({ success: false, error: { code: 'SLUG_EXISTS', message: `A school with slug "${slug}" is already onboarded.` } }, 409);
    }

    // 1. Create parent row in public.colleges (required by tenant_settings_college_id_fkey)
    const insertCollegeRes = await fetch(`${supabaseUrl}/rest/v1/colleges`, {
      method: 'POST',
      headers: { ...restHeaders, 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=minimal' },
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
      return jsonResponse({ success: false, error: { code: 'COLLEGE_CREATE_FAILED', message: errText || 'Failed to register school in colleges table.' } }, 500);
    }

    const levelsByType: Record<string, string[]> = {
      HEALTH_COLLEGE: ['100 Level', '200 Level', '300 Level', '400 Level'],
      POLYTECHNIC: ['ND 1', 'ND 2', 'HND 1', 'HND 2'],
      UNIVERSITY: ['100 Level', '200 Level', '300 Level', '400 Level', '500 Level'],
      SECONDARY_SCHOOL: ['Primary 1', 'Primary 2', 'Primary 3', 'Primary 4', 'Primary 5', 'Primary 6', 'JSS 1', 'JSS 2', 'JSS 3', 'SS 1', 'SS 2', 'SS 3'],
    };
    const periodsByType: Record<string, string[]> = {
      HEALTH_COLLEGE: ['Harmattan Semester', 'Rain Semester'],
      POLYTECHNIC: ['First Semester', 'Second Semester'],
      UNIVERSITY: ['First Semester', 'Second Semester'],
      SECONDARY_SCHOOL: ['First Term', 'Second Term', 'Third Term'],
    };

    // 2. Create tenant_settings row (satisfying all NOT NULL columns)
    const insertTenantRes = await fetch(`${supabaseUrl}/rest/v1/tenant_settings`, {
      method: 'POST',
      headers: { ...restHeaders, 'Content-Type': 'application/json', Prefer: 'return=representation' },
      body: JSON.stringify({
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
        campus_address: campusAddress,
        official_email: officialEmail || adminEmail,
        official_phone: officialPhone,
        active_session: activeSession,
        active_semester: activeSemester,
        academic_levels: levelsByType[institutionType] || levelsByType.HEALTH_COLLEGE,
        academic_semesters: periodsByType[institutionType] || periodsByType.HEALTH_COLLEGE,
        session_timeout_mins: 90,
        is_active: true,
        updated_at: new Date().toISOString(),
      }),
    });

    if (!insertTenantRes.ok) {
      const errText = await insertTenantRes.text();
      return jsonResponse({ success: false, error: { code: 'TENANT_CREATE_FAILED', message: errText || 'Failed to create school tenant.' } }, 500);
    }

    const createdTenants = await insertTenantRes.json();
    const createdTenant = Array.isArray(createdTenants) ? createdTenants[0] : createdTenants;

    const createAuthRes = await fetch(`${supabaseUrl}/auth/v1/admin/users`, {
      method: 'POST',
      headers: { ...restHeaders, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: adminEmail,
        password: adminPassword,
        email_confirm: true,
        user_metadata: { full_name: adminName, role: 'PROVOST', college_id: slug },
      }),
    });
    const authCreated = await createAuthRes.json();
    let warning: string | undefined;
    if (createAuthRes.ok && authCreated?.id) {
      await fetch(`${supabaseUrl}/rest/v1/profiles`, {
        method: 'POST',
        headers: { ...restHeaders, 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=minimal' },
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
      warning = authCreated?.msg || authCreated?.message || 'School created, but admin email may already exist in Auth.';
    }

    await fetch(`${supabaseUrl}/rest/v1/audit_logs`, {
      method: 'POST',
      headers: { ...restHeaders, 'Content-Type': 'application/json', Prefer: 'return=minimal' },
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

    return jsonResponse({ success: true, data: createdTenant, warning }, 201);
  }

  if (req.method === 'PATCH') {
    const collegeId = sanitizeSlug(String(body.collegeId || body.college_id || ''));
    if (!collegeId) {
      return jsonResponse({ success: false, error: { code: 'COLLEGE_ID_REQUIRED', message: 'collegeId is required.' } }, 400);
    }
    if (collegeId === 'bethsaida' && body.isActive === false) {
      return jsonResponse({ success: false, error: { code: 'PROTECTED_TENANT', message: 'The flagship tenant cannot be paused.' } }, 400);
    }
    const patch: Record<string, any> = { updated_at: new Date().toISOString() };
    if (typeof body.isActive === 'boolean') patch.is_active = body.isActive;
    if (typeof body.institutionName === 'string' && body.institutionName.trim()) patch.institution_name = body.institutionName.trim();
    if (typeof body.customDomain === 'string') patch.custom_domain = body.customDomain.trim().toLowerCase() || null;

    const updateRes = await fetch(
      `${supabaseUrl}/rest/v1/tenant_settings?college_id=eq.${encodeURIComponent(collegeId)}`,
      {
        method: 'PATCH',
        headers: { ...restHeaders, 'Content-Type': 'application/json', Prefer: 'return=representation' },
        body: JSON.stringify(patch),
      }
    );
    if (!updateRes.ok) {
      return jsonResponse({ success: false, error: { code: 'UPDATE_FAILED', message: 'Could not update tenant.' } }, 500);
    }
    const updated = await updateRes.json();
    return jsonResponse({ success: true, data: Array.isArray(updated) ? updated[0] : updated });
  }

  return jsonResponse({ success: false, error: { code: 'METHOD_NOT_ALLOWED', message: 'Use GET, POST, or PATCH.' } }, 405);
});
