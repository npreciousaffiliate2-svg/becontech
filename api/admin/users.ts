interface ApiRequest {
  method?: string;
  headers: Record<string, string | string[] | undefined>;
  query?: Record<string, string | string[] | undefined>;
  body?: any;
}

interface ApiResponse {
  status: (code: number) => ApiResponse;
  json: (data: any) => void;
}

declare const process: { env: Record<string, string | undefined> };

const ALLOWED_ADMIN_ROLES = new Set(['SADMIN', 'PROVOST', 'REGISTRAR']);
const VALID_ROLES = new Set([
  'SADMIN',
  'PROVOST',
  'REGISTRAR',
  'BURSAR',
  'ADMOFF',
  'HOD',
  'LECT',
  'CLINIC',
  'EXAMOFF',
  'ICT',
  'LIB',
  'STU',
  'SPON',
]);

async function verifyAdminCaller(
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
    return { ok: false, status: 401, error: 'Invalid or expired admin session token.' };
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
    return { ok: false, status: 403, error: 'Could not verify administrator permissions.' };
  }
  const profiles: { role?: string; status?: string; college_id?: string }[] = await profRes.json();
  const caller = profiles[0];
  if (!caller?.role || !ALLOWED_ADMIN_ROLES.has(caller.role) || caller.status === 'SUSPENDED' || caller.status === 'EXITED') {
    return { ok: false, status: 403, error: 'Only Super Admin, Provost, or Registrar can manage user accounts.' };
  }
  return { ok: true, email: callerEmail, role: caller.role, collegeId: caller.college_id || 'bethsaida' };
}

async function recordAdminAudit(
  supabaseUrl: string,
  serviceRoleKey: string,
  collegeId: string,
  actorEmail: string,
  actorRole: string,
  action: string,
  entityId: string,
  details: Record<string, unknown>
) {
  try {
    await fetch(`${supabaseUrl}/rest/v1/audit_logs`, {
      method: 'POST',
      headers: {
        apikey: serviceRoleKey,
        Authorization: `Bearer ${serviceRoleKey}`,
        'Content-Type': 'application/json',
        Prefer: 'return=minimal',
      },
      body: JSON.stringify({
        id: `aud-usr-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        college_id: collegeId || 'bethsaida',
        actor_id: actorEmail,
        actor_role: actorRole,
        action,
        entity_type: 'USER_ACCOUNT',
        entity_id: entityId,
        after_snapshot: details,
        timestamp: new Date().toISOString(),
      }),
    });
  } catch {
    // Non-blocking audit write
  }
}

/**
 * Super Admin User Provisioning & Staff Offboarding API (/api/admin/users)
 * - GET: List all institutional user accounts from public.profiles
 * - POST: Create a real Supabase Auth login + public.profiles record
 * - PATCH: Update role, or SUSPEND / OFFBOARD (EXITED) / REACTIVATE (bans/unbans Supabase Auth login)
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

  const authCheck = await verifyAdminCaller(req, supabaseUrl, serviceRoleKey);
  if (!authCheck.ok) {
    return res.status(authCheck.status || 403).json({
      success: false,
      error: { code: 'FORBIDDEN', message: authCheck.error },
    });
  }

  // ─── GET: List User Accounts (scoped to active school tenant) ───
  if (req.method === 'GET') {
    const requestedCollege =
      authCheck.role === 'SADMIN' && req.query?.collegeId
        ? String(Array.isArray(req.query.collegeId) ? req.query.collegeId[0] : req.query.collegeId)
            .trim()
            .toLowerCase()
        : authCheck.collegeId || 'bethsaida';

    const listRes = await fetch(
      `${supabaseUrl}/rest/v1/profiles?college_id=eq.${encodeURIComponent(requestedCollege)}&select=id,auth_user_id,college_id,email,full_name,role,department_code,matric_number,phone,status,offboarded_at,offboard_reason,created_at&order=created_at.desc`,
      {
        headers: {
          apikey: serviceRoleKey,
          Authorization: `Bearer ${serviceRoleKey}`,
          Accept: 'application/json',
        },
      }
    );
    if (!listRes.ok) {
      return res.status(502).json({
        success: false,
        error: { code: 'FETCH_FAILED', message: 'Could not load user accounts.' },
      });
    }
    const users = await listRes.json();
    return res.status(200).json({ success: true, data: users });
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

  // ─── POST: Provision New User Account (Real Supabase Auth + Profile) ───
  if (req.method === 'POST') {
    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '');
    const fullName = String(body.fullName || '').trim();
    const role = String(body.role || 'STU').trim().toUpperCase();
    const departmentCode = String(body.departmentCode || '').trim() || null;
    const matricNumber = String(body.matricNumber || '').trim() || null;
    const phone = String(body.phone || '').trim() || null;

    if (!email || !email.includes('@') || !fullName) {
      return res.status(400).json({
        success: false,
        error: { code: 'VALIDATION_ERROR', message: 'Valid email and full name are required.' },
      });
    }
    if (password.length < 8) {
      return res.status(400).json({
        success: false,
        error: { code: 'WEAK_PASSWORD', message: 'Password must be at least 8 characters.' },
      });
    }
    if (!VALID_ROLES.has(role)) {
      return res.status(400).json({
        success: false,
        error: { code: 'INVALID_ROLE', message: `Unsupported role: ${role}` },
      });
    }
    if (role === 'SADMIN' && authCheck.role !== 'SADMIN') {
      return res.status(403).json({
        success: false,
        error: { code: 'FORBIDDEN', message: 'Only a Super Admin can create another Super Admin.' },
      });
    }

    const createAuthRes = await fetch(`${supabaseUrl}/auth/v1/admin/users`, {
      method: 'POST',
      headers: {
        apikey: serviceRoleKey,
        Authorization: `Bearer ${serviceRoleKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        email,
        password,
        email_confirm: true,
        user_metadata: { full_name: fullName, role },
      }),
    });

    const authCreated = await createAuthRes.json();
    if (!createAuthRes.ok || !authCreated?.id) {
      return res.status(createAuthRes.status === 422 ? 409 : 400).json({
        success: false,
        error: {
          code: 'AUTH_CREATE_FAILED',
          message: authCreated?.msg || authCreated?.message || 'Could not create Supabase Auth account (email may already exist).',
        },
      });
    }

    const targetCollegeId =
      authCheck.role === 'SADMIN' && body.collegeId
        ? String(body.collegeId).trim().toLowerCase()
        : authCheck.collegeId || 'bethsaida';

    const profileRow = {
      id: authCreated.id,
      auth_user_id: authCreated.id,
      college_id: targetCollegeId,
      email,
      full_name: fullName,
      role,
      department_code: departmentCode,
      matric_number: matricNumber,
      phone,
      status: 'ACTIVE',
    };

    const profInsert = await fetch(`${supabaseUrl}/rest/v1/profiles`, {
      method: 'POST',
      headers: {
        apikey: serviceRoleKey,
        Authorization: `Bearer ${serviceRoleKey}`,
        'Content-Type': 'application/json',
        Prefer: 'resolution=merge-duplicates,return=representation',
      },
      body: JSON.stringify(profileRow),
    });

    if (!profInsert.ok) {
      return res.status(500).json({
        success: false,
        error: { code: 'PROFILE_INSERT_FAILED', message: 'Auth user created, but saving profile row failed.' },
      });
    }

    await recordAdminAudit(
      supabaseUrl,
      serviceRoleKey,
      targetCollegeId,
      authCheck.email || 'admin',
      authCheck.role || 'SADMIN',
      'ADMIN_USER_PROVISIONED',
      email,
      { fullName, role, departmentCode, matricNumber, collegeId: targetCollegeId }
    );

    const saved = await profInsert.json();
    return res.status(201).json({ success: true, data: Array.isArray(saved) ? saved[0] : saved });
  }

  // ─── PATCH: Update Role, Suspend, Offboard (EXITED), or Reactivate ───
  if (req.method === 'PATCH') {
    const email = String(body.email || '').trim().toLowerCase();
    const nextStatus = body.status ? String(body.status).trim().toUpperCase() : undefined;
    const nextRole = body.role ? String(body.role).trim().toUpperCase() : undefined;
    const reason = String(body.reason || '').trim() || null;

    if (!email) {
      return res.status(400).json({
        success: false,
        error: { code: 'EMAIL_REQUIRED', message: 'Target user email is required.' },
      });
    }
    if (email === authCheck.email && (nextStatus === 'SUSPENDED' || nextStatus === 'EXITED')) {
      return res.status(400).json({
        success: false,
        error: { code: 'SELF_LOCKOUT', message: 'You cannot deactivate your own active administrator account.' },
      });
    }

    const findRes = await fetch(
      `${supabaseUrl}/rest/v1/profiles?email=ilike.${encodeURIComponent(email)}&select=id,auth_user_id,college_id,email,full_name,role,status&limit=1`,
      {
        headers: {
          apikey: serviceRoleKey,
          Authorization: `Bearer ${serviceRoleKey}`,
          Accept: 'application/json',
        },
      }
    );
    const found: any[] = findRes.ok ? await findRes.json() : [];
    const target = found[0];

    if (!target) {
      return res.status(404).json({
        success: false,
        error: { code: 'USER_NOT_FOUND', message: `No user account found for ${email}.` },
      });
    }
    if (authCheck.role !== 'SADMIN' && target.college_id && target.college_id !== authCheck.collegeId) {
      return res.status(403).json({
        success: false,
        error: { code: 'CROSS_TENANT_FORBIDDEN', message: 'You can only manage accounts belonging to your institution.' },
      });
    }

    let authUid = target.auth_user_id || '';
    const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    if (!uuidPattern.test(authUid) && uuidPattern.test(String(target.id || ''))) {
      authUid = target.id;
    }
    // Resolve legacy profile rows that don't have auth_user_id populated yet
    if (!uuidPattern.test(authUid) && nextStatus) {
      try {
        const authLookup = await fetch(
          `${supabaseUrl}/auth/v1/admin/users?filter=${encodeURIComponent(email)}&per_page=10`,
          {
            headers: {
              apikey: serviceRoleKey,
              Authorization: `Bearer ${serviceRoleKey}`,
            },
          }
        );
        if (authLookup.ok) {
          const lookupData = await authLookup.json();
          const matchedAuth = (lookupData?.users || []).find(
            (u: any) => String(u?.email || '').trim().toLowerCase() === email
          );
          if (matchedAuth?.id) authUid = matchedAuth.id;
        }
      } catch {}
    }
    const profilePatch: Record<string, any> = {};
    if (nextRole && VALID_ROLES.has(nextRole)) {
      if (nextRole === 'SADMIN' && authCheck.role !== 'SADMIN') {
        return res.status(403).json({
          success: false,
          error: { code: 'FORBIDDEN', message: 'Only a Super Admin can grant the Super Admin role.' },
        });
      }
      profilePatch.role = nextRole;
    }

    if (nextStatus && ['ACTIVE', 'SUSPENDED', 'EXITED'].includes(nextStatus)) {
      profilePatch.status = nextStatus;
      if (nextStatus === 'SUSPENDED' || nextStatus === 'EXITED') {
        profilePatch.offboarded_at = new Date().toISOString();
        profilePatch.offboard_reason = reason || (nextStatus === 'EXITED' ? 'Staff exited institution' : 'Account suspended');
      } else {
        profilePatch.offboarded_at = null;
        profilePatch.offboard_reason = null;
      }

      // Immediately ban or unban their Supabase Auth account so login & refresh tokens are revoked
      if (authUid) {
        await fetch(`${supabaseUrl}/auth/v1/admin/users/${encodeURIComponent(authUid)}`, {
          method: 'PUT',
          headers: {
            apikey: serviceRoleKey,
            Authorization: `Bearer ${serviceRoleKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            ban_duration: nextStatus === 'ACTIVE' ? 'none' : '876000h',
          }),
        }).catch(() => undefined);
      }
    }

    const updateRes = await fetch(
      `${supabaseUrl}/rest/v1/profiles?id=eq.${encodeURIComponent(target.id)}`,
      {
        method: 'PATCH',
        headers: {
          apikey: serviceRoleKey,
          Authorization: `Bearer ${serviceRoleKey}`,
          'Content-Type': 'application/json',
          Prefer: 'return=representation',
        },
        body: JSON.stringify(profilePatch),
      }
    );

    if (!updateRes.ok) {
      return res.status(500).json({
        success: false,
        error: { code: 'UPDATE_FAILED', message: 'Failed to update user account status.' },
      });
    }

    const auditAction =
      nextStatus === 'EXITED'
        ? 'STAFF_OFFBOARDED'
        : nextStatus === 'SUSPENDED'
        ? 'USER_SUSPENDED'
        : nextStatus === 'ACTIVE'
        ? 'USER_REACTIVATED'
        : 'USER_ROLE_UPDATED';

    await recordAdminAudit(
      supabaseUrl,
      serviceRoleKey,
      target.college_id || authCheck.collegeId || 'bethsaida',
      authCheck.email || 'admin',
      authCheck.role || 'SADMIN',
      auditAction,
      email,
      { previousRole: target.role, nextRole, previousStatus: target.status, nextStatus, reason }
    );

    const updated = await updateRes.json();
    return res.status(200).json({ success: true, data: Array.isArray(updated) ? updated[0] : updated });
  }

  return res.status(405).json({
    success: false,
    error: { code: 'METHOD_NOT_ALLOWED', message: 'Use GET, POST, or PATCH.' },
  });
}
