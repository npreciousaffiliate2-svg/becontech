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
  HEALTH_COLLEGE: 'First Semester',
  POLYTECHNIC: 'First Semester',
  UNIVERSITY: 'First Semester',
  SECONDARY_SCHOOL: 'First Term',
};

const LEVELS_BY_TYPE: Record<string, string[]> = {
  HEALTH_COLLEGE: ['100 Level', '200 Level', '300 Level', '400 Level'],
  POLYTECHNIC: ['ND 1', 'ND 2', 'HND 1', 'HND 2'],
  UNIVERSITY: ['100 Level', '200 Level', '300 Level', '400 Level', '500 Level'],
  SECONDARY_SCHOOL: [
    'Primary 1', 'Primary 2', 'Primary 3', 'Primary 4', 'Primary 5', 'Primary 6',
    'JSS 1', 'JSS 2', 'JSS 3', 'SS 1', 'SS 2', 'SS 3',
  ],
};

const PERIODS_BY_TYPE: Record<string, string[]> = {
  HEALTH_COLLEGE: ['First Semester', 'Second Semester'],
  POLYTECHNIC: ['First Semester', 'Second Semester'],
  UNIVERSITY: ['First Semester', 'Second Semester'],
  SECONDARY_SCHOOL: ['First Term', 'Second Term', 'Third Term'],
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

/**
 * Automatic Vercel Custom Domain Provisioning Helpers
 * Activated automatically when VERCEL_API_TOKEN & VERCEL_PROJECT_ID are set in Supabase Edge Function Secrets.
 */
function getVercelConfig() {
  const token = (Deno.env.get('VERCEL_API_TOKEN') || '').trim();
  const projectId = (Deno.env.get('VERCEL_PROJECT_ID') || '').trim();
  const teamId = (Deno.env.get('VERCEL_TEAM_ID') || '').trim();
  const teamQuery = teamId ? `?teamId=${encodeURIComponent(teamId)}` : '';
  return { configured: Boolean(token && projectId), token, projectId, teamQuery };
}

async function vercelAddDomain(domain: string): Promise<{ configured: boolean; ok: boolean; error?: string }> {
  const vc = getVercelConfig();
  if (!vc.configured || !domain) return { configured: false, ok: true };
  try {
    const res = await fetch(
      `https://api.vercel.com/v10/projects/${encodeURIComponent(vc.projectId)}/domains${vc.teamQuery}`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${vc.token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ name: domain }),
      }
    );
    if (res.ok) return { configured: true, ok: true };
    const json = await res.json().catch(() => ({}));
    const code = String(json?.error?.code || '');
    // Already attached to this project is fine
    if (res.status === 409 || code === 'domain_already_exists' || code === 'domain_already_in_use') {
      return { configured: true, ok: true };
    }
    return { configured: true, ok: false, error: json?.error?.message || `Vercel API ${res.status}` };
  } catch (err: any) {
    return { configured: true, ok: false, error: err?.message || 'Vercel API unreachable' };
  }
}

async function vercelVerifyDomain(domain: string): Promise<{ configured: boolean; dnsConfigured: boolean }> {
  const vc = getVercelConfig();
  if (!vc.configured || !domain) return { configured: false, dnsConfigured: false };
  try {
    // Trigger Vercel verification AND check real DNS config (misconfigured === false)
    await fetch(
      `https://api.vercel.com/v9/projects/${encodeURIComponent(vc.projectId)}/domains/${encodeURIComponent(domain)}/verify${vc.teamQuery}`,
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${vc.token}` },
      }
    ).catch(() => null);

    const cfgRes = await fetch(
      `https://api.vercel.com/v6/domains/${encodeURIComponent(domain)}/config${vc.teamQuery}`,
      {
        headers: { Authorization: `Bearer ${vc.token}` },
      }
    );
    const cfg = await cfgRes.json().catch(() => ({}));
    return { configured: true, dnsConfigured: Boolean(cfgRes.ok && cfg?.misconfigured === false) };
  } catch {
    return { configured: true, dnsConfigured: false };
  }
}

async function vercelRemoveDomain(domain: string): Promise<void> {
  const vc = getVercelConfig();
  if (!vc.configured || !domain) return;
  await fetch(
    `https://api.vercel.com/v9/projects/${encodeURIComponent(vc.projectId)}/domains/${encodeURIComponent(domain)}${vc.teamQuery}`,
    {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${vc.token}` },
    }
  ).catch(() => null);
}

/**
 * Verifies caller against public.platform_owners ONLY.
 * No school SADMIN, PROVOST, or school user can ever call this Edge Function.
 */
async function verifyPlatformOwner(req: Request, supabaseUrl: string, serviceRoleKey: string) {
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

  const ownerRes = await fetch(
    `${supabaseUrl}/rest/v1/platform_owners?email=ilike.${encodeURIComponent(callerEmail)}&select=id,auth_user_id,email,full_name,phone,avatar_url,company_name,company_logo_url,site_title,favicon_url,role,status&limit=1`,
    {
      headers: {
        apikey: serviceRoleKey,
        Authorization: `Bearer ${serviceRoleKey}`,
        Accept: 'application/json',
      },
    }
  );
  if (!ownerRes.ok) return { ok: false, status: 403, error: 'Could not verify Platform Owner permissions.' };
  const owners: any[] = await ownerRes.json();
  const owner = owners[0];
  if (!owner || owner.status !== 'ACTIVE') {
    return { ok: false, status: 403, error: 'Access strictly restricted to OneCampusOS Platform Owners.' };
  }
  return { ok: true, owner };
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

  const authCheck = await verifyPlatformOwner(req, supabaseUrl, serviceRoleKey);
  if (!authCheck.ok) {
    return jsonResponse({ success: false, error: { code: 'FORBIDDEN', message: authCheck.error } }, authCheck.status || 403);
  }

  const restHeaders = {
    apikey: serviceRoleKey,
    Authorization: `Bearer ${serviceRoleKey}`,
    Accept: 'application/json',
  };

  // ─── GET: 360-degree cross-institution snapshot for CampusOne HQ ───
  if (req.method === 'GET') {
    const [tenRes, stuRes, profRes, tickRes, audRes, recRes, teamRes, planRes, subRes, invRes, intRes, annRes, intEvRes, appRecRes, leadRes, hqBillRes] = await Promise.all([
      fetch(
        `${supabaseUrl}/rest/v1/tenant_settings?college_id=neq.demo&select=college_id,institution_name,institution_acronym,institution_type,subdomain,custom_domain,primary_color,sidebar_color,active_session,active_semester,is_active,logo_url,official_email,official_phone,enabled_modules,max_students,dns_verified,dns_checked_at,updated_at&order=updated_at.desc`,
        { headers: restHeaders }
      ),
      fetch(`${supabaseUrl}/rest/v1/students?college_id=neq.demo&select=id,college_id`, { headers: restHeaders }).catch(() => null),
      fetch(`${supabaseUrl}/rest/v1/profiles?college_id=neq.demo&select=id,college_id,email,full_name,role,status,created_at&order=created_at.desc&limit=300`, { headers: restHeaders }).catch(() => null),
      fetch(`${supabaseUrl}/rest/v1/support_tickets?college_id=neq.demo&select=id,ticket_number,college_id,user_name,user_role,subject,priority,status,created_at&order=created_at.desc&limit=100`, { headers: restHeaders }).catch(() => null),
      fetch(`${supabaseUrl}/rest/v1/audit_logs?college_id=neq.demo&select=id,college_id,actor_id,actor_role,action,entity_type,entity_id,timestamp&order=timestamp.desc&limit=120`, { headers: restHeaders }).catch(() => null),
      fetch(`${supabaseUrl}/rest/v1/official_receipts?college_id=neq.demo&select=college_id,amount_kobo`, { headers: restHeaders }).catch(() => null),
      fetch(`${supabaseUrl}/rest/v1/platform_owners?select=id,email,full_name,phone,avatar_url,company_name,company_logo_url,role,status,created_at&order=created_at.asc`, { headers: restHeaders }).catch(() => null),
      fetch(`${supabaseUrl}/rest/v1/saas_plans?id=neq.plan-sandbox-demo&select=*&order=sort_order.asc,price_kobo.asc`, { headers: restHeaders }).catch(() => null),
      fetch(`${supabaseUrl}/rest/v1/school_subscriptions?college_id=neq.demo&select=*&order=updated_at.desc`, { headers: restHeaders }).catch(() => null),
      fetch(`${supabaseUrl}/rest/v1/saas_invoices?college_id=neq.demo&select=*&order=created_at.desc&limit=200`, { headers: restHeaders }).catch(() => null),
      fetch(`${supabaseUrl}/rest/v1/integration_settings?college_id=neq.demo&select=college_id,gateway_type,is_enabled,public_key`, { headers: restHeaders }).catch(() => null),
      fetch(`${supabaseUrl}/rest/v1/platform_announcements?select=*&order=created_at.desc&limit=100`, { headers: restHeaders }).catch(() => null),
      fetch(`${supabaseUrl}/rest/v1/integration_events?college_id=neq.demo&select=*&order=created_at.desc&limit=100`, { headers: restHeaders }).catch(() => null),
      fetch(`${supabaseUrl}/rest/v1/app_records?college_id=neq.demo&select=college_id,kind`, { headers: restHeaders }).catch(() => null),
      fetch(`${supabaseUrl}/rest/v1/onboarding_leads?select=*&order=created_at.desc&limit=150`, { headers: restHeaders }).catch(() => null),
      fetch(`${supabaseUrl}/rest/v1/hq_billing_settings?id=eq.default&limit=1`, { headers: restHeaders }).catch(() => null),
    ]);

    if (!tenRes.ok) {
      return jsonResponse({ success: false, error: { code: 'FETCH_FAILED', message: 'Could not load institutions.' } }, 502);
    }

    const isSandboxCollege = (cid: unknown) => {
      const normalized = String(cid || '').trim().toLowerCase();
      return normalized === 'demo' || normalized === 'sandbox';
    };

    const tenants: any[] = ((await tenRes.json()) || []).filter((t: any) => !isSandboxCollege(t?.college_id));
    const students: any[] = (stuRes && stuRes.ok ? await stuRes.json() : []).filter((s: any) => !isSandboxCollege(s?.college_id));
    const profiles: any[] = (profRes && profRes.ok ? await profRes.json() : []).filter((p: any) => !isSandboxCollege(p?.college_id));
    const tickets: any[] = (tickRes && tickRes.ok ? await tickRes.json() : []).filter((tk: any) => !isSandboxCollege(tk?.college_id));
    const audits: any[] = (audRes && audRes.ok ? await audRes.json() : []).filter((a: any) => !isSandboxCollege(a?.college_id));
    const receipts: any[] = (recRes && recRes.ok ? await recRes.json() : []).filter((r: any) => !isSandboxCollege(r?.college_id));
    const team: any[] = teamRes && teamRes.ok ? await teamRes.json() : [];
    const plans: any[] = (planRes && planRes.ok ? await planRes.json() : []).filter(
      (pl: any) => String(pl?.id || '').toLowerCase() !== 'plan-sandbox-demo' && String(pl?.code || '').toUpperCase() !== 'SANDBOX_DEMO'
    );
    const subscriptions: any[] = (subRes && subRes.ok ? await subRes.json() : []).filter((s: any) => !isSandboxCollege(s?.college_id));
    const invoices: any[] = (invRes && invRes.ok ? await invRes.json() : []).filter((i: any) => !isSandboxCollege(i?.college_id));
    const integrations: any[] = (intRes && intRes.ok ? await intRes.json() : []).filter((i: any) => !isSandboxCollege(i?.college_id));
    const announcements: any[] = annRes && annRes.ok ? await annRes.json() : [];
    const integrationEvents: any[] = (intEvRes && intEvRes.ok ? await intEvRes.json() : []).filter((ev: any) => !isSandboxCollege(ev?.college_id));
    const appRecords: any[] = (appRecRes && appRecRes.ok ? await appRecRes.json() : []).filter((ar: any) => !isSandboxCollege(ar?.college_id));
    const leads: any[] = leadRes && leadRes.ok ? await leadRes.json() : [];
    const hqBillRows: any[] = hqBillRes && hqBillRes.ok ? await hqBillRes.json() : [];
    const hqBill = hqBillRows[0] || {};
    const isLive = Boolean(hqBill.is_live_mode);
    const testPub = String(hqBill.paystack_test_public_key || (!isLive ? hqBill.paystack_public_key || '' : ''));
    const livePub = String(hqBill.paystack_live_public_key || (isLive ? hqBill.paystack_public_key || '' : ''));
    const hasTestSec = Boolean(
      (hqBill.paystack_test_secret_key && String(hqBill.paystack_test_secret_key).trim()) ||
      (!isLive && hqBill.paystack_secret_key && String(hqBill.paystack_secret_key).trim())
    );
    const hasLiveSec = Boolean(
      (hqBill.paystack_live_secret_key && String(hqBill.paystack_live_secret_key).trim()) ||
      (isLive && hqBill.paystack_secret_key && String(hqBill.paystack_secret_key).trim())
    );
    const billingGateway = {
      is_enabled: Boolean(hqBill.is_enabled),
      is_live_mode: isLive,
      paystack_public_key: isLive ? livePub : testPub,
      test_public_key: testPub,
      live_public_key: livePub,
      has_test_secret_key: hasTestSec,
      has_live_secret_key: hasLiveSec,
      billing_email: String(hqBill.billing_email || ''),
      has_secret_key: isLive ? hasLiveSec : hasTestSec,
      resend_enabled: Boolean(hqBill.resend_enabled),
      has_resend_key: Boolean(hqBill.resend_api_key && String(hqBill.resend_api_key).trim()),
      resend_sender_email: String(hqBill.resend_sender_email || ''),
    };

    // Exclude HQ Platform Owners from School Users directory so HQ Super Admins live exclusively under HQ Team
    const ownerEmails = new Set(team.map((m: any) => String(m?.email || '').trim().toLowerCase()).filter(Boolean));
    const schoolProfiles = profiles.filter((p: any) => {
      const em = String(p?.email || '').trim().toLowerCase();
      return !ownerEmails.has(em);
    });

    const enrichedSchools = tenants.map((t) => {
      const cid = String(t.college_id);
      const schoolReceipts = receipts.filter((r) => String(r?.college_id || 'bethsaida') === cid);
      const schoolInts = integrations.filter((i) => String(i?.college_id || '') === cid);
      const hasGw = (type: string) =>
        schoolInts.some((i) => i.gateway_type === type && i.is_enabled === true);
      return {
        ...t,
        student_count: students.filter((s) => String(s?.college_id || 'bethsaida') === cid).length,
        user_count: schoolProfiles.filter((p) => String(p?.college_id || 'bethsaida') === cid && p?.status !== 'EXITED').length,
        open_ticket_count: tickets.filter(
          (tk) => String(tk?.college_id || 'bethsaida') === cid && tk?.status !== 'RESOLVED' && tk?.status !== 'CLOSED'
        ).length,
        revenue_kobo: schoolReceipts.reduce((sum, r) => sum + Number(r?.amount_kobo || 0), 0),
        receipt_count: schoolReceipts.length,
        records_count: appRecords.filter((ar) => String(ar?.college_id || '') === cid).length,
        integrations_status: {
          paystack: hasGw('payment_paystack'),
          useoneid: hasGw('identity_useoneid'),
          email: hasGw('email_resend'),
          sms: hasGw('sms_termii'),
        },
      };
    });

    const summary = {
      totalSchools: enrichedSchools.length,
      activeSchools: enrichedSchools.filter((s) => s.is_active !== false).length,
      totalStudents: students.length,
      totalUsers: schoolProfiles.filter((p) => p?.status !== 'EXITED').length,
      openTickets: tickets.filter((tk) => tk?.status !== 'RESOLVED' && tk?.status !== 'CLOSED').length,
      totalRevenueKobo: receipts.reduce((sum, r) => sum + Number(r?.amount_kobo || 0), 0),
      saasCollectedKobo: invoices
        .filter((i) => i.status === 'PAID')
        .reduce((sum, i) => sum + Number(i.amount_kobo || 0), 0),
      saasPendingKobo: invoices
        .filter((i) => i.status === 'ISSUED' || i.status === 'OVERDUE')
        .reduce((sum, i) => sum + Number(i.amount_kobo || 0), 0),
    };

    return jsonResponse({
      success: true,
      data: {
        owner: authCheck.owner,
        summary,
        schools: enrichedSchools,
        users: schoolProfiles,
        tickets,
        audits,
        team,
        plans,
        subscriptions,
        invoices,
        announcements,
        integrationEvents,
        leads,
        billingGateway,
      },
    });
  }

  let body: Record<string, any> = {};
  try {
    body = await req.json();
  } catch {
    return jsonResponse({ success: false, error: { code: 'INVALID_JSON', message: 'Invalid JSON body.' } }, 400);
  }

  // Server-side Granular HQ RBAC Enforcement (never UI-only)
  const actorRole = String(authCheck.owner.role || 'SUPPORT').toUpperCase();
  const actionName = String(body.action || (req.method === 'POST' ? 'PROVISION_SCHOOL' : 'UPDATE_SCHOOL')).toUpperCase();
  if (actionName !== 'UPDATE_PROFILE' && actorRole !== 'OWNER') {
    const allowedByRole: Record<string, string[]> = {
      BILLING: ['ASSIGN_SUBSCRIPTION', 'CREATE_INVOICE', 'MARK_INVOICE_PAID', 'SAVE_PLAN', 'SAVE_HQ_BILLING_GATEWAY'],
      ONBOARDING: ['PROVISION_SCHOOL', 'CREATE_LEAD', 'UPDATE_LEAD_STAGE', 'VERIFY_CUSTOM_DOMAIN', 'UPDATE_SCHOOL'],
      SUPPORT: ['CREATE_ANNOUNCEMENT', 'TOGGLE_ANNOUNCEMENT', 'IMPERSONATE_USER'],
      ANALYST: [],
    };
    const allowed = allowedByRole[actorRole] || [];
    if (!allowed.includes(actionName)) {
      return jsonResponse(
        {
          success: false,
          error: {
            code: 'FORBIDDEN_ROLE',
            message: `Your HQ role (${actorRole}) does not have permission to perform ${actionName}.`,
          },
        },
        403
      );
    }
  }

  const isStrongPwd = (pwd: string) =>
    pwd.length >= 8 &&
    /[A-Z]/.test(pwd) &&
    /[a-z]/.test(pwd) &&
    /\d/.test(pwd) &&
    /[^A-Za-z0-9]/.test(pwd);

  const sendHQResendEmail = async (toEmail: string, subject: string, html: string): Promise<boolean> => {
    try {
      const cfgRes = await fetch(
        `${supabaseUrl}/rest/v1/hq_billing_settings?id=eq.default&select=resend_enabled,resend_api_key,resend_sender_email&limit=1`,
        { headers: restHeaders }
      );
      const rows = cfgRes.ok ? await cfgRes.json() : [];
      const cfg = Array.isArray(rows) ? rows[0] : null;
      if (!cfg?.resend_enabled || !cfg?.resend_api_key) return false;
      const fromEmail = String(cfg.resend_sender_email || 'OneCampusOS <noreply@onecampusos.com>').trim();
      const sendRes = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${String(cfg.resend_api_key).trim()}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: fromEmail,
          to: [toEmail],
          subject,
          html,
        }),
      });
      return sendRes.ok;
    } catch {
      return false;
    }
  };

  // ─── POST: Provision School, Add HQ Team Member, or Impersonate School User ───
  if (req.method === 'POST') {
    if (body.action === 'IMPERSONATE_USER') {
      const userId = String(body.userId || '').trim();
      const targetEmail = String(body.email || '').trim().toLowerCase();
      const redirectBase = String(body.redirectBase || '').trim().replace(/\/$/, '');
      if (!userId && !targetEmail) {
        return jsonResponse({ success: false, error: { code: 'VALIDATION_ERROR', message: 'User ID or email is required.' } }, 400);
      }
      const lookupQuery = userId
        ? `id=eq.${encodeURIComponent(userId)}`
        : `email=eq.${encodeURIComponent(targetEmail)}`;
      const profRes = await fetch(
        `${supabaseUrl}/rest/v1/profiles?${lookupQuery}&select=id,college_id,email,full_name,role,status&limit=1`,
        { headers: restHeaders }
      );
      const profRows = profRes.ok ? await profRes.json() : [];
      const targetProfile = Array.isArray(profRows) ? profRows[0] : null;
      if (!targetProfile?.email) {
        return jsonResponse({ success: false, error: { code: 'USER_NOT_FOUND', message: 'Target school user profile not found.' } }, 404);
      }
      const tRes = await fetch(
        `${supabaseUrl}/rest/v1/tenant_settings?college_id=eq.${encodeURIComponent(targetProfile.college_id)}&select=subdomain,custom_domain,institution_name&limit=1`,
        { headers: restHeaders }
      );
      const tRows = tRes.ok ? await tRes.json() : [];
      const tenant = Array.isArray(tRows) ? tRows[0] : null;
      const portalBase =
        redirectBase ||
        (tenant?.custom_domain
          ? `https://${tenant.custom_domain}`
          : `https://${tenant?.subdomain || targetProfile.college_id}.onecampusos.useoneid.com`);
      const redirectTo = `${portalBase}/dashboard?impersonated=1&imp_by=${encodeURIComponent(authCheck.owner.email)}`;

      const linkRes = await fetch(`${supabaseUrl}/auth/v1/admin/generate_link`, {
        method: 'POST',
        headers: { ...restHeaders, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: 'magiclink',
          email: targetProfile.email,
          options: { redirect_to: redirectTo },
        }),
      });
      const linkJson = await linkRes.json().catch(() => ({}));
      const actionLink = linkJson?.action_link || linkJson?.properties?.action_link || null;
      if (!linkRes.ok || !actionLink) {
        return jsonResponse(
          {
            success: false,
            error: {
              code: 'IMPERSONATE_LINK_FAILED',
              message: linkJson?.msg || linkJson?.message || 'Could not generate secure impersonation session link.',
            },
          },
          500
        );
      }

      // Mandatory audit trail
      await fetch(`${supabaseUrl}/rest/v1/audit_logs`, {
        method: 'POST',
        headers: { ...restHeaders, 'Content-Type': 'application/json', Prefer: 'return=minimal' },
        body: JSON.stringify({
          id: `aud-imp-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
          college_id: targetProfile.college_id,
          actor_id: authCheck.owner.email,
          actor_role: `HQ_${actorRole}`,
          action: 'HQ_IMPERSONATE_USER',
          entity_type: 'USER_PROFILE',
          entity_id: targetProfile.email,
          after_snapshot: {
            targetName: targetProfile.full_name,
            targetRole: targetProfile.role,
            school: tenant?.institution_name || targetProfile.college_id,
          },
          timestamp: new Date().toISOString(),
        }),
      }).catch(() => undefined);

      return jsonResponse({
        success: true,
        data: {
          actionLink,
          targetEmail: targetProfile.email,
          targetName: targetProfile.full_name,
          targetRole: targetProfile.role,
          collegeId: targetProfile.college_id,
        },
      });
    }

    if (body.action === 'ADD_TEAM_MEMBER') {
      if (authCheck.owner.role !== 'OWNER') {
        return jsonResponse({ success: false, error: { code: 'FORBIDDEN', message: 'Only primary Platform Owners can add HQ team members.' } }, 403);
      }
      const memberEmail = String(body.email || '').trim().toLowerCase();
      const memberName = String(body.fullName || '').trim();
      const memberPassword = String(body.password || '');
      const allowedRoles = ['OWNER', 'BILLING', 'ONBOARDING', 'SUPPORT', 'ANALYST'];
      const requestedRole = String(body.role || 'SUPPORT').toUpperCase();
      const memberRole = allowedRoles.includes(requestedRole) ? requestedRole : 'SUPPORT';
      if (!memberEmail || !memberEmail.includes('@') || !memberName || !isStrongPwd(memberPassword)) {
        return jsonResponse({
          success: false,
          error: {
            code: 'VALIDATION_ERROR',
            message: 'Name, valid email, and a strong password (8+ chars, upper, lower, number, symbol) are required.',
          },
        }, 400);
      }
      let uid: string | null = null;
      const createAuthRes = await fetch(`${supabaseUrl}/auth/v1/admin/users`, {
        method: 'POST',
        headers: { ...restHeaders, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: memberEmail,
          password: memberPassword,
          email_confirm: true,
          user_metadata: { full_name: memberName, platform_owner: true },
        }),
      });
      const authCreated = await createAuthRes.json().catch(() => ({}));
      if (createAuthRes.ok && authCreated?.id) {
        uid = authCreated.id;
      } else {
        // Check if auth user already exists and sync their password/metadata so they can sign in immediately
        const listRes = await fetch(
          `${supabaseUrl}/auth/v1/admin/users?page=1&per_page=100`,
          { headers: restHeaders }
        );
        const listJson = listRes.ok ? await listRes.json() : {};
        const usersList: any[] = Array.isArray(listJson?.users) ? listJson.users : [];
        const existingAuth = usersList.find((u) => String(u?.email || '').toLowerCase() === memberEmail);
        if (existingAuth?.id) {
          uid = existingAuth.id;
          await fetch(`${supabaseUrl}/auth/v1/admin/users/${existingAuth.id}`, {
            method: 'PUT',
            headers: { ...restHeaders, 'Content-Type': 'application/json' },
            body: JSON.stringify({
              password: memberPassword,
              email_confirm: true,
              user_metadata: { ...(existingAuth.user_metadata || {}), full_name: memberName, platform_owner: true },
            }),
          }).catch(() => undefined);
        } else {
          return jsonResponse({
            success: false,
            error: {
              code: 'AUTH_CREATE_FAILED',
              message: authCreated?.msg || authCreated?.message || 'Could not create HQ auth account.',
            },
          }, 500);
        }
      }
      const insertOwnerRes = await fetch(`${supabaseUrl}/rest/v1/platform_owners`, {
        method: 'POST',
        headers: { ...restHeaders, 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=representation' },
        body: JSON.stringify({
          id: `po-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
          auth_user_id: uid,
          email: memberEmail,
          full_name: memberName,
          role: memberRole,
          status: 'ACTIVE',
          company_name: authCheck.owner.company_name || 'OneCampusOS HQ',
          company_logo_url: authCheck.owner.company_logo_url || null,
          site_title: authCheck.owner.site_title || null,
          favicon_url: authCheck.owner.favicon_url || null,
          updated_at: new Date().toISOString(),
        }),
      });
      if (!insertOwnerRes.ok) {
        const errText = await insertOwnerRes.text();
        return jsonResponse({ success: false, error: { code: 'TEAM_ADD_FAILED', message: errText || 'Could not add team member.' } }, 500);
      }
      const saved = await insertOwnerRes.json();
      await sendHQResendEmail(
        memberEmail,
        `Welcome to ${authCheck.owner.company_name || 'OneCampusOS HQ'}`,
        `<div style="font-family:Inter,Arial,sans-serif;max-width:560px;margin:0 auto;padding:24px;color:#0f172a;">
          <h2 style="color:#6D28D9;margin:0 0 12px;">Welcome to ${authCheck.owner.company_name || 'OneCampusOS HQ'}</h2>
          <p style="font-size:14px;line-height:1.6;">Hello ${memberName},</p>
          <p style="font-size:14px;line-height:1.6;">You have been added to the OneCampusOS HQ Control Plane with the role <strong>${memberRole}</strong>.</p>
          <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:4px;padding:14px;margin:16px 0;font-size:13px;">
            <div><strong>Login Email:</strong> ${memberEmail}</div>
            <div><strong>Temporary Password:</strong> ${memberPassword}</div>
          </div>
          <p style="font-size:12px;color:#64748b;">Please sign in and update your password from your profile settings.</p>
        </div>`
      );
      return jsonResponse({ success: true, data: Array.isArray(saved) ? saved[0] : saved }, 201);
    }

    if (body.action === 'CREATE_INVOICE') {
      const collegeId = sanitizeSlug(String(body.collegeId || ''));
      const amountKobo = Math.max(0, Number(body.amountKobo || 0));
      const description = String(body.description || 'OneCampusOS Subscription Invoice').trim();
      const dueDate = String(body.dueDate || '').trim() || new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10);
      if (!collegeId || amountKobo <= 0) {
        return jsonResponse({ success: false, error: { code: 'VALIDATION_ERROR', message: 'School and valid amount are required.' } }, 400);
      }
      const invNo = `INV-${new Date().getFullYear()}-${String(Date.now()).slice(-6)}`;
      const res = await fetch(`${supabaseUrl}/rest/v1/saas_invoices`, {
        method: 'POST',
        headers: { ...restHeaders, 'Content-Type': 'application/json', Prefer: 'return=representation' },
        body: JSON.stringify({
          id: `inv-${Date.now()}`,
          invoice_number: invNo,
          college_id: collegeId,
          subscription_id: body.subscriptionId || `sub-${collegeId}`,
          description,
          amount_kobo: amountKobo,
          status: 'ISSUED',
          due_date: dueDate,
        }),
      });
      if (!res.ok) {
        return jsonResponse({ success: false, error: { code: 'INVOICE_CREATE_FAILED', message: await res.text() } }, 500);
      }
      const saved = await res.json();
      return jsonResponse({ success: true, data: Array.isArray(saved) ? saved[0] : saved }, 201);
    }

    if (body.action === 'SAVE_PLAN') {
      const name = String(body.name || '').trim();
      const code = String(body.code || name.toUpperCase().replace(/[^A-Z0-9]+/g, '_')).trim();
      const isCustomPricing = Boolean(body.isCustomPricing);
      const isPrivate = Boolean(body.isPrivate) || String(body.billingCycle || '').toUpperCase() === 'LIFETIME';
      const priceKobo = isCustomPricing ? 0 : Math.max(0, Number(body.priceKobo || 0));
      const billingCycle = ['MONTHLY', 'TERMLY', 'ANNUAL', 'LIFETIME'].includes(String(body.billingCycle || '').toUpperCase())
        ? String(body.billingCycle).toUpperCase()
        : 'TERMLY';
      const maxStudents = Math.max(50, Number(body.maxStudents || (isCustomPricing ? 100000 : 500)));
      const maxStaff = Math.max(10, Number(body.maxStaff || (isCustomPricing ? 10000 : 50)));
      const features = Array.isArray(body.features)
        ? body.features.map((f: unknown) => String(f || '').trim()).filter(Boolean)
        : [];
      const sortOrder = Number.isFinite(Number(body.sortOrder))
        ? Number(body.sortOrder)
        : isCustomPricing
        ? 40
        : 25;
      if (!name) {
        return jsonResponse({ success: false, error: { code: 'VALIDATION_ERROR', message: 'Plan name is required.' } }, 400);
      }
      const id = String(body.id || `plan-${code.toLowerCase()}-${Date.now()}`);
      const res = await fetch(`${supabaseUrl}/rest/v1/saas_plans`, {
        method: 'POST',
        headers: { ...restHeaders, 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=representation' },
        body: JSON.stringify({
          id,
          code,
          name,
          description: String(body.description || '').trim(),
          price_kobo: priceKobo,
          billing_cycle: billingCycle,
          max_students: maxStudents,
          max_staff: maxStaff,
          custom_domain_allowed: body.customDomainAllowed !== false,
          is_custom_pricing: isCustomPricing,
          is_private: isPrivate,
          sort_order: sortOrder,
          features,
          is_active: true,
          updated_at: new Date().toISOString(),
        }),
      });
      if (!res.ok) {
        return jsonResponse({ success: false, error: { code: 'PLAN_SAVE_FAILED', message: await res.text() } }, 500);
      }
      const saved = await res.json();
      return jsonResponse({ success: true, data: Array.isArray(saved) ? saved[0] : saved }, 201);
    }

    if (body.action === 'CREATE_LEAD') {
      const schoolName = String(body.schoolName || '').trim();
      const contactName = String(body.contactName || '').trim();
      const contactEmail = String(body.contactEmail || '').trim().toLowerCase();
      if (!schoolName || !contactName || !contactEmail) {
        return jsonResponse({ success: false, error: { code: 'VALIDATION_ERROR', message: 'School name, contact name, and email are required.' } }, 400);
      }
      const res = await fetch(`${supabaseUrl}/rest/v1/onboarding_leads`, {
        method: 'POST',
        headers: { ...restHeaders, 'Content-Type': 'application/json', Prefer: 'return=representation' },
        body: JSON.stringify({
          id: `lead-${Date.now()}`,
          school_name: schoolName,
          institution_type: String(body.institutionType || 'UNIVERSITY').toUpperCase(),
          contact_name: contactName,
          contact_email: contactEmail,
          contact_phone: String(body.contactPhone || '').trim() || null,
          estimated_students: Math.max(50, Number(body.estimatedStudents || 300)),
          stage: 'NEW',
          notes: String(body.notes || '').trim() || null,
        }),
      });
      if (!res.ok) {
        return jsonResponse({ success: false, error: { code: 'LEAD_CREATE_FAILED', message: await res.text() } }, 500);
      }
      const saved = await res.json();
      return jsonResponse({ success: true, data: Array.isArray(saved) ? saved[0] : saved }, 201);
    }

    if (body.action === 'CREATE_ANNOUNCEMENT') {
      const title = String(body.title || '').trim();
      const message = String(body.body || '').trim();
      const severity = ['INFO', 'RELEASE', 'MAINTENANCE', 'BILLING'].includes(String(body.severity || '').toUpperCase())
        ? String(body.severity).toUpperCase()
        : 'INFO';
      const targetCollegeId = body.targetCollegeId && body.targetCollegeId !== 'ALL'
        ? sanitizeSlug(String(body.targetCollegeId))
        : null;
      if (!title || !message) {
        return jsonResponse({ success: false, error: { code: 'VALIDATION_ERROR', message: 'Title and message are required.' } }, 400);
      }
      const res = await fetch(`${supabaseUrl}/rest/v1/platform_announcements`, {
        method: 'POST',
        headers: { ...restHeaders, 'Content-Type': 'application/json', Prefer: 'return=representation' },
        body: JSON.stringify({
          id: `ann-${Date.now()}`,
          title,
          body: message,
          severity,
          target_college_id: targetCollegeId,
          is_active: true,
          created_by: authCheck.owner.full_name || authCheck.owner.email,
          expires_at: body.expiresAt ? new Date(body.expiresAt).toISOString() : null,
        }),
      });
      if (!res.ok) {
        return jsonResponse({ success: false, error: { code: 'ANNOUNCEMENT_FAILED', message: await res.text() } }, 500);
      }
      const saved = await res.json();
      return jsonResponse({ success: true, data: Array.isArray(saved) ? saved[0] : saved }, 201);
    }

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
    if (!adminEmail || !adminEmail.includes('@') || !adminName || !isStrongPwd(adminPassword)) {
      return jsonResponse({
        success: false,
        error: {
          code: 'ADMIN_REQUIRED',
          message: 'School Super Admin name, valid email, and a strong password (8+ chars, upper, lower, number, symbol) are required.',
        },
      }, 400);
    }

    const dupRes = await fetch(
      `${supabaseUrl}/rest/v1/tenant_settings?college_id=eq.${encodeURIComponent(slug)}&select=college_id&limit=1`,
      { headers: restHeaders }
    );
    const existing = dupRes.ok ? await dupRes.json() : [];
    if (Array.isArray(existing) && existing.length > 0) {
      return jsonResponse({ success: false, error: { code: 'SLUG_EXISTS', message: `A school with slug "${slug}" already exists.` } }, 409);
    }

    // 1. Insert parent row into public.colleges
    const insertCollegeRes = await fetch(`${supabaseUrl}/rest/v1/colleges`, {
      method: 'POST',
      headers: { ...restHeaders, 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: JSON.stringify({
        id: slug,
        name: institutionName,
        short_name: shortAcronym,
        domain: customDomain || `${slug}.onecampusos.com`,
        active_session: activeSession,
        active_semester: activeSemester,
        updated_at: new Date().toISOString(),
      }),
    });
    if (!insertCollegeRes.ok) {
      const errText = await insertCollegeRes.text();
      return jsonResponse({ success: false, error: { code: 'COLLEGE_CREATE_FAILED', message: errText || 'Failed to register school.' } }, 500);
    }

    // 2. Insert isolated tenant_settings row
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
        academic_levels: LEVELS_BY_TYPE[institutionType] || LEVELS_BY_TYPE.HEALTH_COLLEGE,
        academic_semesters: PERIODS_BY_TYPE[institutionType] || PERIODS_BY_TYPE.HEALTH_COLLEGE,
        session_timeout_mins: 90,
        is_active: true,
        updated_at: new Date().toISOString(),
      }),
    });
    if (!insertTenantRes.ok) {
      const errText = await insertTenantRes.text();
      return jsonResponse({ success: false, error: { code: 'TENANT_CREATE_FAILED', message: errText || 'Failed to create school settings.' } }, 500);
    }

    // Auto-register custom domain on Vercel if provided & Vercel API secrets are configured
    if (customDomain) {
      await vercelAddDomain(customDomain);
    }

    const createdTenants = await insertTenantRes.json();
    const createdTenant = Array.isArray(createdTenants) ? createdTenants[0] : createdTenants;

    // 3. Provision that school's own independent School Super Admin (role = SADMIN, strictly scoped to slug by RLS)
    const createAuthRes = await fetch(`${supabaseUrl}/auth/v1/admin/users`, {
      method: 'POST',
      headers: { ...restHeaders, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: adminEmail,
        password: adminPassword,
        email_confirm: true,
        user_metadata: { full_name: adminName, role: 'SADMIN', college_id: slug },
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
          role: 'SADMIN',
          status: 'ACTIVE',
        }),
      });
    } else {
      warning = authCreated?.msg || authCreated?.message || 'School created, but admin email may already exist in Auth.';
    }

    // 4. Send branded Welcome Email via HQ Platform Master Resend Gateway (if enabled)
    const portalUrl = customDomain
      ? `https://${customDomain}`
      : `https://${slug}.onecampusos.com`;
    const welcomeEmailSent = await sendHQResendEmail(
      adminEmail,
      `Your ${institutionName} Portal is Live on OneCampusOS`,
      `<div style="font-family:Inter,Arial,sans-serif;max-width:600px;margin:0 auto;padding:24px;color:#0f172a;background:#ffffff;border:1px solid #e2e8f0;border-radius:4px;">
        <div style="border-bottom:1px solid #e2e8f0;padding-bottom:16px;margin-bottom:16px;">
          <span style="display:inline-block;padding:4px 8px;background:#6D28D9;color:#ffffff;font-size:11px;font-weight:700;border-radius:4px;letter-spacing:0.05em;">ONECAMPUSOS PORTAL PROVISIONED</span>
          <h2 style="margin:12px 0 4px;font-size:20px;color:#0f172a;">Welcome to OneCampusOS, ${institutionName}</h2>
          <p style="margin:0;font-size:13px;color:#64748b;">Your dedicated institutional management portal is live and ready for setup.</p>
        </div>
        <p style="font-size:14px;line-height:1.6;">Hello <strong>${adminName}</strong>,</p>
        <p style="font-size:14px;line-height:1.6;">Your School Super Administrator account has been provisioned. You can sign in immediately using the credentials below:</p>
        <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:4px;padding:16px;margin:16px 0;font-size:13px;line-height:1.8;">
          <div><strong>Portal URL:</strong> <a href="${portalUrl}" style="color:#6D28D9;font-weight:600;">${portalUrl}</a></div>
          <div><strong>Institution Code:</strong> ${shortAcronym}</div>
          <div><strong>Admin Email:</strong> ${adminEmail}</div>
          <div><strong>Temporary Password:</strong> ${adminPassword}</div>
          <div><strong>Active Session:</strong> ${activeSession} (${activeSemester})</div>
        </div>
        <p style="font-size:13px;color:#334155;line-height:1.6;"><strong>Recommended First Steps:</strong></p>
        <ol style="font-size:13px;color:#475569;line-height:1.7;padding-left:18px;margin-top:6px;">
          <li>Sign in and upload your official school logo, favicon, and brand color palette under <strong>Settings &rarr; School Information</strong>.</li>
          <li>Configure your departments, fee schedules, and payment gateway under <strong>Settings &rarr; Payment &amp; Email Setup</strong>.</li>
          <li>Change your temporary password from your Profile settings.</li>
        </ol>
        <p style="font-size:12px;color:#94a3b8;margin-top:20px;border-top:1px solid #e2e8f0;padding-top:12px;">Sent automatically by ${authCheck.owner.company_name || 'OneCampusOS HQ'}.</p>
      </div>`
    );

    // 5. Audit log
    await fetch(`${supabaseUrl}/rest/v1/audit_logs`, {
      method: 'POST',
      headers: { ...restHeaders, 'Content-Type': 'application/json', Prefer: 'return=minimal' },
      body: JSON.stringify({
        id: `aud-hq-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        college_id: slug,
        actor_id: authCheck.owner.email,
        actor_role: 'PLATFORM_OWNER',
        action: 'SCHOOL_PROVISIONED',
        entity_type: 'SCHOOL_TENANT',
        entity_id: slug,
        after_snapshot: { institutionName, institutionType, subdomain: slug, customDomain, adminEmail, welcomeEmailSent },
        timestamp: new Date().toISOString(),
      }),
    }).catch(() => undefined);

    return jsonResponse({ success: true, data: createdTenant, warning, welcomeEmailSent }, 201);
  }

  // ─── PATCH: Update HQ Profile, Toggle Team Member, or Activate/Pause School ───
  if (req.method === 'PATCH') {
    if (body.action === 'UPDATE_PROFILE') {
      const profilePatch: Record<string, any> = { updated_at: new Date().toISOString() };
      if (typeof body.fullName === 'string' && body.fullName.trim()) profilePatch.full_name = body.fullName.trim();
      if (body.phone !== undefined) profilePatch.phone = String(body.phone || '').trim() || null;
      if (body.avatarUrl !== undefined) profilePatch.avatar_url = body.avatarUrl || null;
      if (typeof body.companyName === 'string' && body.companyName.trim()) profilePatch.company_name = body.companyName.trim();
      if (body.companyLogoUrl !== undefined) profilePatch.company_logo_url = body.companyLogoUrl || null;
      if (body.siteTitle !== undefined) profilePatch.site_title = String(body.siteTitle || '').trim() || null;
      if (body.faviconUrl !== undefined) profilePatch.favicon_url = body.faviconUrl || null;

      const updRes = await fetch(
        `${supabaseUrl}/rest/v1/platform_owners?id=eq.${encodeURIComponent(authCheck.owner.id)}`,
        {
          method: 'PATCH',
          headers: { ...restHeaders, 'Content-Type': 'application/json', Prefer: 'return=representation' },
          body: JSON.stringify(profilePatch),
        }
      );
      if (!updRes.ok) {
        return jsonResponse({ success: false, error: { code: 'PROFILE_UPDATE_FAILED', message: 'Could not save HQ profile.' } }, 500);
      }
      const saved = await updRes.json();
      return jsonResponse({ success: true, data: Array.isArray(saved) ? saved[0] : saved });
    }

    if (body.action === 'TOGGLE_TEAM_MEMBER') {
      if (authCheck.owner.role !== 'OWNER') {
        return jsonResponse({ success: false, error: { code: 'FORBIDDEN', message: 'Only primary Platform Owners can manage team status.' } }, 403);
      }
      const memberId = String(body.memberId || '').trim();
      const nextStatus = String(body.status || '').toUpperCase() === 'SUSPENDED' ? 'SUSPENDED' : 'ACTIVE';
      if (!memberId || memberId === authCheck.owner.id) {
        return jsonResponse({ success: false, error: { code: 'INVALID_MEMBER', message: 'Cannot suspend your own active owner account.' } }, 400);
      }
      const updRes = await fetch(
        `${supabaseUrl}/rest/v1/platform_owners?id=eq.${encodeURIComponent(memberId)}`,
        {
          method: 'PATCH',
          headers: { ...restHeaders, 'Content-Type': 'application/json', Prefer: 'return=representation' },
          body: JSON.stringify({ status: nextStatus, updated_at: new Date().toISOString() }),
        }
      );
      if (!updRes.ok) {
        return jsonResponse({ success: false, error: { code: 'TEAM_UPDATE_FAILED', message: 'Could not update team member.' } }, 500);
      }
      const saved = await updRes.json();
      return jsonResponse({ success: true, data: Array.isArray(saved) ? saved[0] : saved });
    }

    if (body.action === 'SAVE_HQ_BILLING_GATEWAY') {
      const isLiveMode = Boolean(body.isLiveMode);
      const incomingPub = String(body.paystackPublicKey || '').trim();
      const incomingSec = typeof body.paystackSecretKey === 'string' ? body.paystackSecretKey.trim() : '';

      // Validate key prefixes when provided so test and live keys are never mixed up
      if (incomingPub) {
        if (isLiveMode && !incomingPub.startsWith('pk_live_')) {
          return jsonResponse({ success: false, error: { code: 'INVALID_KEY', message: 'Live Mode requires a Paystack Live Public Key starting with pk_live_.' } }, 400);
        }
        if (!isLiveMode && !incomingPub.startsWith('pk_test_')) {
          return jsonResponse({ success: false, error: { code: 'INVALID_KEY', message: 'Test Mode requires a Paystack Test Public Key starting with pk_test_.' } }, 400);
        }
      }
      if (incomingSec) {
        if (isLiveMode && !incomingSec.startsWith('sk_live_')) {
          return jsonResponse({ success: false, error: { code: 'INVALID_KEY', message: 'Live Mode requires a Paystack Live Secret Key starting with sk_live_.' } }, 400);
        }
        if (!isLiveMode && !incomingSec.startsWith('sk_test_')) {
          return jsonResponse({ success: false, error: { code: 'INVALID_KEY', message: 'Test Mode requires a Paystack Test Secret Key starting with sk_test_.' } }, 400);
        }
      }

      // Fetch current row so switching modes preserves both environments' saved keys
      const curRes = await fetch(`${supabaseUrl}/rest/v1/hq_billing_settings?id=eq.default&limit=1`, { headers: restHeaders });
      const curRows: any[] = curRes.ok ? await curRes.json() : [];
      const cur = curRows[0] || {};

      const nextTestPub = !isLiveMode ? (incomingPub || cur.paystack_test_public_key || null) : (cur.paystack_test_public_key || null);
      const nextTestSec = !isLiveMode ? (incomingSec || cur.paystack_test_secret_key || null) : (cur.paystack_test_secret_key || null);
      const nextLivePub = isLiveMode ? (incomingPub || cur.paystack_live_public_key || null) : (cur.paystack_live_public_key || null);
      const nextLiveSec = isLiveMode ? (incomingSec || cur.paystack_live_secret_key || null) : (cur.paystack_live_secret_key || null);

      const patch: Record<string, any> = {
        is_enabled: Boolean(body.isEnabled),
        is_live_mode: isLiveMode,
        paystack_test_public_key: nextTestPub,
        paystack_test_secret_key: nextTestSec,
        paystack_live_public_key: nextLivePub,
        paystack_live_secret_key: nextLiveSec,
        // Keep active paystack_public_key / paystack_secret_key synced to active mode for checkout & verification
        paystack_public_key: isLiveMode ? nextLivePub : nextTestPub,
        paystack_secret_key: isLiveMode ? nextLiveSec : nextTestSec,
        billing_email: body.billingEmail !== undefined
          ? (String(body.billingEmail || '').trim() || null)
          : (cur.billing_email || null),
        resend_enabled: body.resendEnabled !== undefined ? Boolean(body.resendEnabled) : Boolean(cur.resend_enabled),
        resend_api_key: String(body.resendApiKey || '').trim() || cur.resend_api_key || null,
        resend_sender_email: body.resendSenderEmail !== undefined
          ? (String(body.resendSenderEmail || '').trim() || null)
          : (cur.resend_sender_email || null),
        updated_at: new Date().toISOString(),
      };

      const res = await fetch(`${supabaseUrl}/rest/v1/hq_billing_settings?id=eq.default`, {
        method: 'PATCH',
        headers: { ...restHeaders, 'Content-Type': 'application/json', Prefer: 'return=representation' },
        body: JSON.stringify(patch),
      });
      if (!res.ok) {
        return jsonResponse({ success: false, error: { code: 'BILLING_GW_FAILED', message: await res.text() } }, 500);
      }
      return jsonResponse({ success: true, data: { saved: true, isLiveMode } });
    }

    if (body.action === 'DELETE_SCHOOL') {
      if (actorRole !== 'OWNER') {
        return jsonResponse({ success: false, error: { code: 'FORBIDDEN', message: 'Only Platform Owners can permanently delete an institution.' } }, 403);
      }
      const collegeId = sanitizeSlug(String(body.collegeId || ''));
      const confirmSlug = sanitizeSlug(String(body.confirmSlug || ''));
      if (!collegeId || collegeId !== confirmSlug) {
        return jsonResponse({ success: false, error: { code: 'CONFIRM_MISMATCH', message: 'Confirmation slug does not match the institution slug.' } }, 400);
      }
      if (collegeId === 'bethsaida') {
        return jsonResponse({ success: false, error: { code: 'PROTECTED_TENANT', message: 'Flagship institution cannot be deleted.' } }, 400);
      }

      // 1. Collect platform owners so we NEVER delete an HQ owner account
      const ownersRes = await fetch(`${supabaseUrl}/rest/v1/platform_owners?select=email,auth_user_id`, { headers: restHeaders });
      const ownersList: any[] = ownersRes.ok ? await ownersRes.json() : [];
      const protectedEmails = new Set(ownersList.map((o) => String(o?.email || '').trim().toLowerCase()).filter(Boolean));
      const protectedAuthIds = new Set(ownersList.map((o) => String(o?.auth_user_id || '')).filter(Boolean));

      // 2. Find all school profiles for this tenant and delete their Supabase Auth accounts
      const profsRes = await fetch(
        `${supabaseUrl}/rest/v1/profiles?college_id=eq.${encodeURIComponent(collegeId)}&select=id,email`,
        { headers: restHeaders }
      );
      const schoolProfs: any[] = profsRes.ok ? await profsRes.json() : [];
      let deletedAuthUsers = 0;
      for (const p of schoolProfs) {
        const em = String(p?.email || '').trim().toLowerCase();
        if (protectedEmails.has(em) || protectedAuthIds.has(String(p?.id || ''))) continue;
        if (p?.id) {
          const delAuth = await fetch(`${supabaseUrl}/auth/v1/admin/users/${encodeURIComponent(p.id)}`, {
            method: 'DELETE',
            headers: restHeaders,
          }).catch(() => null);
          if (delAuth && delAuth.ok) deletedAuthUsers++;
        }
      }

      // 3. Remove any custom domain from Vercel & unlink converted onboarding_leads
      const tenDomainRes = await fetch(
        `${supabaseUrl}/rest/v1/tenant_settings?college_id=eq.${encodeURIComponent(collegeId)}&select=custom_domain&limit=1`,
        { headers: restHeaders }
      ).catch(() => null);
      const tenDomainRows: any[] = tenDomainRes && tenDomainRes.ok ? await tenDomainRes.json() : [];
      const existingCustomDomain = String(tenDomainRows[0]?.custom_domain || '').trim();
      if (existingCustomDomain) {
        await vercelRemoveDomain(existingCustomDomain);
      }

      await fetch(`${supabaseUrl}/rest/v1/onboarding_leads?converted_college_id=eq.${encodeURIComponent(collegeId)}`, {
        method: 'PATCH',
        headers: { ...restHeaders, 'Content-Type': 'application/json', Prefer: 'return=minimal' },
        body: JSON.stringify({ converted_college_id: null }),
      }).catch(() => null);

      // 4. Delete all tenant-scoped rows across every table in dependency order
      const deleteByCol = async (table: string, col = 'college_id') => {
        await fetch(`${supabaseUrl}/rest/v1/${table}?${col}=eq.${encodeURIComponent(collegeId)}`, {
          method: 'DELETE',
          headers: restHeaders,
        }).catch(() => null);
      };

      const orderedTables: [string, string][] = [
        ['saas_invoices', 'college_id'],
        ['school_subscriptions', 'college_id'],
        ['integration_events', 'college_id'],
        ['platform_announcements', 'target_college_id'],
        ['cbt_attempts', 'college_id'],
        ['operational_records', 'college_id'],
        ['app_records', 'college_id'],
        ['support_tickets', 'college_id'],
        ['notifications', 'college_id'],
        ['course_materials', 'college_id'],
        ['cbt_questions', 'college_id'],
        ['admission_candidates', 'college_id'],
        ['candidates', 'college_id'],
        ['college_courses', 'college_id'],
        ['courses', 'college_id'],
        ['college_departments', 'college_id'],
        ['departments', 'college_id'],
        ['hostel_allocations', 'college_id'],
        ['clinical_postings', 'college_id'],
        ['course_scores', 'college_id'],
        ['official_receipts', 'college_id'],
        ['student_ledgers', 'college_id'],
        ['students', 'college_id'],
        ['audit_logs', 'college_id'],
        ['integration_settings', 'college_id'],
        ['profiles', 'college_id'],
        ['tenant_settings', 'college_id'],
        ['colleges', 'id'],
      ];

      for (const [tbl, col] of orderedTables) {
        await deleteByCol(tbl, col);
      }

      return jsonResponse({
        success: true,
        data: { deletedCollegeId: collegeId, deletedAuthUsers },
      });
    }

    if (body.action === 'DELETE_SCHOOL_USER') {
      if (actorRole !== 'OWNER') {
        return jsonResponse({ success: false, error: { code: 'FORBIDDEN', message: 'Only Platform Owners can delete school users.' } }, 403);
      }
      const userId = String(body.userId || '').trim();
      if (!userId) {
        return jsonResponse({ success: false, error: { code: 'USER_ID_REQUIRED', message: 'userId is required.' } }, 400);
      }

      const profRes = await fetch(
        `${supabaseUrl}/rest/v1/profiles?id=eq.${encodeURIComponent(userId)}&select=id,email,college_id,full_name&limit=1`,
        { headers: restHeaders }
      );
      const profRows: any[] = profRes.ok ? await profRes.json() : [];
      const targetProf = profRows[0];
      if (!targetProf) {
        return jsonResponse({ success: false, error: { code: 'NOT_FOUND', message: 'User profile not found.' } }, 404);
      }

      const targetEmail = String(targetProf.email || '').trim().toLowerCase();
      const targetCollege = String(targetProf.college_id || 'bethsaida');

      // Protect HQ Platform Owners
      const ownersRes = await fetch(`${supabaseUrl}/rest/v1/platform_owners?select=email,auth_user_id`, { headers: restHeaders });
      const ownersList: any[] = ownersRes.ok ? await ownersRes.json() : [];
      const isPlatformOwner = ownersList.some(
        (o) => String(o?.email || '').trim().toLowerCase() === targetEmail || String(o?.auth_user_id || '') === userId
      );
      if (isPlatformOwner) {
        return jsonResponse({ success: false, error: { code: 'PROTECTED_USER', message: 'HQ Platform Owners cannot be deleted from School Users.' } }, 400);
      }

      // Clean up related student/candidate rows matching this email + tenant
      if (targetEmail) {
        await fetch(
          `${supabaseUrl}/rest/v1/students?college_id=eq.${encodeURIComponent(targetCollege)}&email=ilike.${encodeURIComponent(targetEmail)}`,
          { method: 'DELETE', headers: restHeaders }
        ).catch(() => null);
        await fetch(
          `${supabaseUrl}/rest/v1/admission_candidates?college_id=eq.${encodeURIComponent(targetCollege)}&email=ilike.${encodeURIComponent(targetEmail)}`,
          { method: 'DELETE', headers: restHeaders }
        ).catch(() => null);
        await fetch(
          `${supabaseUrl}/rest/v1/candidates?college_id=eq.${encodeURIComponent(targetCollege)}&email=ilike.${encodeURIComponent(targetEmail)}`,
          { method: 'DELETE', headers: restHeaders }
        ).catch(() => null);
      }

      // Delete profile row
      await fetch(`${supabaseUrl}/rest/v1/profiles?id=eq.${encodeURIComponent(userId)}`, {
        method: 'DELETE',
        headers: restHeaders,
      });

      // Delete Supabase Auth account so email can be reused cleanly
      await fetch(`${supabaseUrl}/auth/v1/admin/users/${encodeURIComponent(userId)}`, {
        method: 'DELETE',
        headers: restHeaders,
      }).catch(() => null);

      return jsonResponse({ success: true, data: { deletedUserId: userId, email: targetEmail } });
    }

    if (body.action === 'UPDATE_LEAD_STAGE') {
      const leadId = String(body.leadId || '').trim();
      const stage = ['NEW', 'DEMO_SCHEDULED', 'TRIAL', 'CONVERTED', 'LOST'].includes(String(body.stage || '').toUpperCase())
        ? String(body.stage).toUpperCase()
        : 'NEW';
      if (!leadId) {
        return jsonResponse({ success: false, error: { code: 'LEAD_ID_REQUIRED', message: 'leadId is required.' } }, 400);
      }
      const res = await fetch(`${supabaseUrl}/rest/v1/onboarding_leads?id=eq.${encodeURIComponent(leadId)}`, {
        method: 'PATCH',
        headers: { ...restHeaders, 'Content-Type': 'application/json', Prefer: 'return=representation' },
        body: JSON.stringify({
          stage,
          converted_college_id: body.convertedCollegeId || undefined,
          updated_at: new Date().toISOString(),
        }),
      });
      if (!res.ok) {
        return jsonResponse({ success: false, error: { code: 'LEAD_UPDATE_FAILED', message: await res.text() } }, 500);
      }
      const saved = await res.json();
      return jsonResponse({ success: true, data: Array.isArray(saved) ? saved[0] : saved });
    }

    if (body.action === 'TOGGLE_ANNOUNCEMENT') {
      const announcementId = String(body.announcementId || '').trim();
      const isActive = Boolean(body.isActive);
      if (!announcementId) {
        return jsonResponse({ success: false, error: { code: 'ID_REQUIRED', message: 'announcementId is required.' } }, 400);
      }
      const res = await fetch(`${supabaseUrl}/rest/v1/platform_announcements?id=eq.${encodeURIComponent(announcementId)}`, {
        method: 'PATCH',
        headers: { ...restHeaders, 'Content-Type': 'application/json', Prefer: 'return=representation' },
        body: JSON.stringify({ is_active: isActive }),
      });
      if (!res.ok) {
        return jsonResponse({ success: false, error: { code: 'ANNOUNCEMENT_UPDATE_FAILED', message: await res.text() } }, 500);
      }
      const saved = await res.json();
      return jsonResponse({ success: true, data: Array.isArray(saved) ? saved[0] : saved });
    }

    if (body.action === 'ASSIGN_SUBSCRIPTION') {
      const collegeId = sanitizeSlug(String(body.collegeId || ''));
      const planId = String(body.planId || '').trim() || null;
      const status = ['TRIAL', 'ACTIVE', 'PAST_DUE', 'SUSPENDED'].includes(String(body.status || '').toUpperCase())
        ? String(body.status).toUpperCase()
        : 'ACTIVE';
      const billingCycle = ['MONTHLY', 'TERMLY', 'ANNUAL'].includes(String(body.billingCycle || '').toUpperCase())
        ? String(body.billingCycle).toUpperCase()
        : 'TERMLY';
      const amountKobo = Math.max(0, Number(body.amountKobo || 0));
      const periodEnd = String(body.currentPeriodEnd || '').trim() || new Date(Date.now() + 120 * 86400000).toISOString();
      if (!collegeId) {
        return jsonResponse({ success: false, error: { code: 'COLLEGE_ID_REQUIRED', message: 'collegeId is required.' } }, 400);
      }
      const res = await fetch(`${supabaseUrl}/rest/v1/school_subscriptions`, {
        method: 'POST',
        headers: { ...restHeaders, 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=representation' },
        body: JSON.stringify({
          id: `sub-${collegeId}`,
          college_id: collegeId,
          plan_id: planId,
          status,
          billing_cycle: billingCycle,
          amount_kobo: amountKobo,
          current_period_end: periodEnd,
          notes: String(body.notes || '').trim() || null,
          updated_at: new Date().toISOString(),
        }),
      });
      if (!res.ok) {
        return jsonResponse({ success: false, error: { code: 'SUB_SAVE_FAILED', message: await res.text() } }, 500);
      }
      const saved = await res.json();
      return jsonResponse({ success: true, data: Array.isArray(saved) ? saved[0] : saved });
    }

    if (body.action === 'MARK_INVOICE_PAID') {
      const invoiceId = String(body.invoiceId || '').trim();
      const paymentReference = String(body.paymentReference || `HQ-PAID-${Date.now()}`).trim();
      if (!invoiceId) {
        return jsonResponse({ success: false, error: { code: 'INVOICE_ID_REQUIRED', message: 'invoiceId is required.' } }, 400);
      }
      const res = await fetch(`${supabaseUrl}/rest/v1/saas_invoices?id=eq.${encodeURIComponent(invoiceId)}`, {
        method: 'PATCH',
        headers: { ...restHeaders, 'Content-Type': 'application/json', Prefer: 'return=representation' },
        body: JSON.stringify({
          status: 'PAID',
          paid_at: new Date().toISOString(),
          payment_reference: paymentReference,
        }),
      });
      if (!res.ok) {
        return jsonResponse({ success: false, error: { code: 'INVOICE_UPDATE_FAILED', message: await res.text() } }, 500);
      }
      const saved = await res.json();
      return jsonResponse({ success: true, data: Array.isArray(saved) ? saved[0] : saved });
    }

    if (body.action === 'VERIFY_CUSTOM_DOMAIN') {
      const collegeId = sanitizeSlug(String(body.collegeId || ''));
      const domain = String(body.customDomain || '').trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '');
      if (!collegeId || !domain) {
        return jsonResponse({ success: false, error: { code: 'DOMAIN_REQUIRED', message: 'collegeId and customDomain are required.' } }, 400);
      }
      let verified = false;
      let records: string[] = [];
      try {
        const [cnameRes, aRes] = await Promise.all([
          fetch(`https://dns.google/resolve?name=${encodeURIComponent(domain)}&type=CNAME`).then((r) => r.json()).catch(() => ({})),
          fetch(`https://dns.google/resolve?name=${encodeURIComponent(domain)}&type=A`).then((r) => r.json()).catch(() => ({})),
        ]);
        const answers = [...(cnameRes?.Answer || []), ...(aRes?.Answer || [])];
        records = answers.map((a: any) => String(a?.data || '').toLowerCase());
        verified = records.some(
          (val) => val.includes('vercel-dns') || val.includes('76.76.21.21') || val.includes('216.198.79.1')
        );
      } catch {
        verified = false;
      }
      // Also ensure domain is registered & check Vercel's live DNS config (misconfigured === false)
      await vercelAddDomain(domain);
      const vercelCheck = await vercelVerifyDomain(domain);
      if (vercelCheck.configured) {
        // Require Vercel's own DNS check to confirm misconfigured === false
        verified = vercelCheck.dnsConfigured;
      }

      await fetch(`${supabaseUrl}/rest/v1/tenant_settings?college_id=eq.${encodeURIComponent(collegeId)}`, {
        method: 'PATCH',
        headers: { ...restHeaders, 'Content-Type': 'application/json', Prefer: 'return=minimal' },
        body: JSON.stringify({
          custom_domain: domain,
          dns_verified: verified,
          dns_checked_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        }),
      });
      return jsonResponse({
        success: true,
        data: { collegeId, customDomain: domain, verified, records, vercelConfigured: vercelCheck.configured },
      });
    }

    const collegeId = sanitizeSlug(String(body.collegeId || body.college_id || ''));
    if (!collegeId) {
      return jsonResponse({ success: false, error: { code: 'COLLEGE_ID_REQUIRED', message: 'collegeId is required.' } }, 400);
    }
    if (collegeId === 'bethsaida' && body.isActive === false) {
      return jsonResponse({ success: false, error: { code: 'PROTECTED_TENANT', message: 'Flagship tenant cannot be paused.' } }, 400);
    }
    const patch: Record<string, any> = { updated_at: new Date().toISOString() };
    if (typeof body.isActive === 'boolean') patch.is_active = body.isActive;
    if (typeof body.institutionName === 'string' && body.institutionName.trim()) patch.institution_name = body.institutionName.trim();
    if (typeof body.institutionAcronym === 'string' && body.institutionAcronym.trim()) patch.institution_acronym = body.institutionAcronym.trim().toUpperCase();
    if (typeof body.institutionType === 'string' && body.institutionType.trim()) patch.institution_type = body.institutionType.trim().toUpperCase();
    if (typeof body.primaryColor === 'string' && /^#[0-9a-f]{3,8}$/i.test(body.primaryColor.trim())) patch.primary_color = body.primaryColor.trim();
    if (typeof body.sidebarColor === 'string' && /^#[0-9a-f]{3,8}$/i.test(body.sidebarColor.trim())) patch.sidebar_color = body.sidebarColor.trim();
    if (body.customDomain !== undefined) {
      const nextDomain = String(body.customDomain || '').trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '') || null;
      // Fetch previous custom_domain so we cleanly remove replaced/cleared domains from Vercel
      const prevRes = await fetch(
        `${supabaseUrl}/rest/v1/tenant_settings?college_id=eq.${encodeURIComponent(collegeId)}&select=custom_domain&limit=1`,
        { headers: restHeaders }
      ).catch(() => null);
      const prevRows: any[] = prevRes && prevRes.ok ? await prevRes.json() : [];
      const prevDomain = String(prevRows[0]?.custom_domain || '').trim() || null;

      if (prevDomain && prevDomain !== nextDomain) {
        await vercelRemoveDomain(prevDomain);
      }
      if (nextDomain) {
        const addRes = await vercelAddDomain(nextDomain);
        if (addRes.configured && !addRes.ok) {
          return jsonResponse({ success: false, error: { code: 'VERCEL_DOMAIN_FAILED', message: `Vercel could not attach ${nextDomain}: ${addRes.error}` } }, 400);
        }
      }

      patch.custom_domain = nextDomain;
      if (!nextDomain || nextDomain !== prevDomain) patch.dns_verified = false;
    }
    if (Array.isArray(body.enabledModules)) patch.enabled_modules = body.enabledModules;
    if (typeof body.maxStudents === 'number' && body.maxStudents >= 50) patch.max_students = Math.round(body.maxStudents);

    const updateRes = await fetch(
      `${supabaseUrl}/rest/v1/tenant_settings?college_id=eq.${encodeURIComponent(collegeId)}`,
      {
        method: 'PATCH',
        headers: { ...restHeaders, 'Content-Type': 'application/json', Prefer: 'return=representation' },
        body: JSON.stringify(patch),
      }
    );
    if (!updateRes.ok) {
      return jsonResponse({ success: false, error: { code: 'UPDATE_FAILED', message: 'Could not update school.' } }, 500);
    }
    const updated = await updateRes.json();
    return jsonResponse({ success: true, data: Array.isArray(updated) ? updated[0] : updated });
  }

  return jsonResponse({ success: false, error: { code: 'METHOD_NOT_ALLOWED', message: 'Use GET, POST, or PATCH.' } }, 405);
});
