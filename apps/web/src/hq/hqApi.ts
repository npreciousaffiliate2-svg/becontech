import { hqSupabase, SUPABASE_URL, SUPABASE_ANON_KEY } from './hqSupabase.ts';

const HQ_CONTROL_URL = `${SUPABASE_URL.replace(/\/$/, '')}/functions/v1/hq-control`;

export type HQTeamRole = 'OWNER' | 'BILLING' | 'ONBOARDING' | 'SUPPORT' | 'ANALYST';

export interface PlatformOwner {
  id: string;
  email: string;
  full_name: string;
  phone?: string | null;
  avatar_url?: string | null;
  company_name?: string | null;
  company_logo_url?: string | null;
  site_title?: string | null;
  favicon_url?: string | null;
  role: HQTeamRole;
  status: string;
  created_at?: string;
}

export interface HQLead {
  id: string;
  school_name: string;
  institution_type: string;
  contact_name: string;
  contact_email: string;
  contact_phone?: string | null;
  estimated_students: number;
  stage: 'NEW' | 'DEMO_SCHEDULED' | 'TRIAL' | 'CONVERTED' | 'LOST';
  notes?: string | null;
  converted_college_id?: string | null;
  created_at: string;
}

export interface HQSchool {
  college_id: string;
  institution_name: string;
  institution_acronym: string;
  institution_type: string;
  subdomain: string;
  custom_domain: string | null;
  primary_color: string;
  sidebar_color: string;
  active_session: string;
  active_semester: string;
  is_active: boolean;
  official_email?: string | null;
  official_phone?: string | null;
  logo_url?: string | null;
  enabled_modules?: string[] | null;
  max_students?: number | null;
  dns_verified?: boolean | null;
  dns_checked_at?: string | null;
  updated_at?: string;
  student_count: number;
  user_count: number;
  open_ticket_count: number;
  revenue_kobo: number;
  receipt_count?: number;
  records_count?: number;
  integrations_status?: {
    paystack: boolean;
    useoneid: boolean;
    email: boolean;
    sms: boolean;
  };
}

export interface HQPlan {
  id: string;
  code: string;
  name: string;
  description?: string | null;
  price_kobo: number;
  billing_cycle: 'MONTHLY' | 'TERMLY' | 'ANNUAL' | 'LIFETIME';
  max_students: number;
  max_staff: number;
  custom_domain_allowed: boolean;
  is_custom_pricing?: boolean;
  is_private?: boolean;
  sort_order?: number;
  features?: string[];
  default_modules?: string[];
  is_active: boolean;
}

export interface HQSubscription {
  id: string;
  college_id: string;
  plan_id: string | null;
  status: 'TRIAL' | 'ACTIVE' | 'PAST_DUE' | 'SUSPENDED';
  billing_cycle: 'MONTHLY' | 'TERMLY' | 'ANNUAL' | 'LIFETIME';
  amount_kobo: number;
  current_period_start: string;
  current_period_end: string;
  notes?: string | null;
}

export interface HQInvoice {
  id: string;
  invoice_number: string;
  college_id: string;
  subscription_id?: string | null;
  description: string;
  amount_kobo: number;
  status: 'DRAFT' | 'ISSUED' | 'PAID' | 'OVERDUE' | 'VOID';
  due_date: string;
  paid_at?: string | null;
  payment_reference?: string | null;
  created_at: string;
}

export interface HQAnnouncement {
  id: string;
  title: string;
  body: string;
  severity: 'INFO' | 'RELEASE' | 'MAINTENANCE' | 'BILLING';
  target_college_id: string | null;
  is_active: boolean;
  created_by?: string | null;
  expires_at?: string | null;
  created_at: string;
}

export interface HQIntegrationEvent {
  id: string;
  college_id: string;
  gateway_type: string;
  event_type: string;
  status: 'SUCCESS' | 'FAILED';
  recipient_or_ref?: string | null;
  error_message?: string | null;
  created_at: string;
}

export interface HQUser {
  id: string;
  college_id: string;
  email: string;
  full_name: string;
  role: string;
  status: string;
  created_at: string;
}

export interface HQTicket {
  id: string;
  ticket_number: string;
  college_id: string;
  user_name: string;
  user_role: string;
  subject: string;
  priority: string;
  status: string;
  created_at: string;
}

export interface HQAudit {
  id: string;
  college_id: string;
  actor_id: string;
  actor_role: string;
  action: string;
  entity_type: string;
  entity_id: string;
  timestamp: string;
}

export interface HQBillingGateway {
  is_enabled: boolean;
  is_live_mode: boolean;
  paystack_public_key: string;
  test_public_key?: string;
  live_public_key?: string;
  has_test_secret_key?: boolean;
  has_live_secret_key?: boolean;
  billing_email: string;
  has_secret_key: boolean;
  resend_enabled?: boolean;
  has_resend_key?: boolean;
  resend_sender_email?: string;
}

export interface HQSnapshot {
  owner: PlatformOwner;
  summary: {
    totalSchools: number;
    activeSchools: number;
    totalStudents: number;
    totalUsers: number;
    openTickets: number;
    totalRevenueKobo: number;
    saasCollectedKobo?: number;
    saasPendingKobo?: number;
  };
  schools: HQSchool[];
  users: HQUser[];
  tickets: HQTicket[];
  audits: HQAudit[];
  team: PlatformOwner[];
  plans?: HQPlan[];
  subscriptions?: HQSubscription[];
  invoices?: HQInvoice[];
  announcements?: HQAnnouncement[];
  integrationEvents?: HQIntegrationEvent[];
  leads?: HQLead[];
  billingGateway?: HQBillingGateway;
}

export class HQApiError extends Error {
  status: number;
  constructor(message: string, status = 500) {
    super(message);
    this.name = 'HQApiError';
    this.status = status;
  }
}

async function getAuthHeaders() {
  const { data } = await hqSupabase.auth.getSession();
  const token = data?.session?.access_token;
  if (!token) throw new HQApiError('Not signed in.', 401);
  return {
    Authorization: `Bearer ${token}`,
    apikey: SUPABASE_ANON_KEY,
    'Content-Type': 'application/json',
    Accept: 'application/json',
  };
}

export async function fetchHQSnapshot(externalSignal?: AbortSignal): Promise<HQSnapshot> {
  const headers = await getAuthHeaders();
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 15000);
  const onExternalAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) {
      clearTimeout(timeoutId);
      throw new DOMException('Aborted', 'AbortError');
    }
    externalSignal.addEventListener('abort', onExternalAbort, { once: true });
  }
  try {
    const res = await fetch(HQ_CONTROL_URL, {
      method: 'GET',
      headers,
      signal: controller.signal,
    });
    const json = await res.json().catch(() => null);
    if (!res.ok || !json?.success) {
      throw new HQApiError(json?.error?.message || `Access refused (${res.status}).`, res.status);
    }
    return json.data as HQSnapshot;
  } catch (err: any) {
    if (err?.name === 'AbortError') {
      if (externalSignal?.aborted) throw err;
      throw new HQApiError('Request timed out. Please check your connection and try again.', 504);
    }
    if (err instanceof HQApiError) throw err;
    throw new HQApiError(err?.message || 'Network error while reaching HQ Control Plane.', 0);
  } finally {
    clearTimeout(timeoutId);
    if (externalSignal) externalSignal.removeEventListener('abort', onExternalAbort);
  }
}

export async function provisionNewSchool(payload: {
  institutionName: string;
  institutionAcronym: string;
  institutionType: string;
  slug: string;
  customDomain?: string;
  primaryColor: string;
  sidebarColor: string;
  activeSession: string;
  officialEmail?: string;
  officialPhone?: string;
  campusAddress?: string;
  adminName: string;
  adminEmail: string;
  adminPassword: string;
}) {
  const headers = await getAuthHeaders();
  const res = await fetch(HQ_CONTROL_URL, {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });
  const json = await res.json().catch(() => null);
  if (!res.ok || !json?.success) {
    throw new Error(json?.error?.message || 'School provisioning failed.');
  }
  return json as { success: true; data: any; warning?: string };
}

export async function updateSchoolStatus(collegeId: string, isActive: boolean) {
  const headers = await getAuthHeaders();
  const res = await fetch(HQ_CONTROL_URL, {
    method: 'PATCH',
    headers,
    body: JSON.stringify({ collegeId, isActive }),
  });
  const json = await res.json().catch(() => null);
  if (!res.ok || !json?.success) {
    throw new Error(json?.error?.message || 'Could not update institution status.');
  }
  return json.data;
}

export async function updateSchoolDetails(payload: {
  collegeId: string;
  institutionName?: string;
  institutionAcronym?: string;
  institutionType?: string;
  primaryColor?: string;
  sidebarColor?: string;
  customDomain?: string;
  enabledModules?: string[];
  maxStudents?: number;
}) {
  const headers = await getAuthHeaders();
  const res = await fetch(HQ_CONTROL_URL, {
    method: 'PATCH',
    headers,
    body: JSON.stringify(payload),
  });
  const json = await res.json().catch(() => null);
  if (!res.ok || !json?.success) {
    throw new Error(json?.error?.message || 'Could not update school settings.');
  }
  return json.data;
}

export async function verifyCustomDomain(collegeId: string, customDomain: string) {
  const headers = await getAuthHeaders();
  const res = await fetch(HQ_CONTROL_URL, {
    method: 'PATCH',
    headers,
    body: JSON.stringify({ action: 'VERIFY_CUSTOM_DOMAIN', collegeId, customDomain }),
  });
  const json = await res.json().catch(() => null);
  if (!res.ok || !json?.success) {
    throw new Error(json?.error?.message || 'DNS verification failed.');
  }
  return json.data as { collegeId: string; customDomain: string; verified: boolean; records: string[] };
}

export async function assignSubscription(payload: {
  collegeId: string;
  planId: string;
  status: 'TRIAL' | 'ACTIVE' | 'PAST_DUE' | 'SUSPENDED';
  billingCycle: 'MONTHLY' | 'TERMLY' | 'ANNUAL' | 'LIFETIME';
  amountKobo: number;
  currentPeriodEnd?: string;
  notes?: string;
}) {
  const headers = await getAuthHeaders();
  const res = await fetch(HQ_CONTROL_URL, {
    method: 'PATCH',
    headers,
    body: JSON.stringify({ action: 'ASSIGN_SUBSCRIPTION', ...payload }),
  });
  const json = await res.json().catch(() => null);
  if (!res.ok || !json?.success) {
    throw new Error(json?.error?.message || 'Could not update subscription.');
  }
  return json.data as HQSubscription;
}

export async function createInvoice(payload: {
  collegeId: string;
  description: string;
  amountKobo: number;
  dueDate: string;
}) {
  const headers = await getAuthHeaders();
  const res = await fetch(HQ_CONTROL_URL, {
    method: 'POST',
    headers,
    body: JSON.stringify({ action: 'CREATE_INVOICE', ...payload }),
  });
  const json = await res.json().catch(() => null);
  if (!res.ok || !json?.success) {
    throw new Error(json?.error?.message || 'Could not create invoice.');
  }
  return json.data as HQInvoice;
}

export async function markInvoicePaid(invoiceId: string, paymentReference?: string) {
  const headers = await getAuthHeaders();
  const res = await fetch(HQ_CONTROL_URL, {
    method: 'PATCH',
    headers,
    body: JSON.stringify({ action: 'MARK_INVOICE_PAID', invoiceId, paymentReference }),
  });
  const json = await res.json().catch(() => null);
  if (!res.ok || !json?.success) {
    throw new Error(json?.error?.message || 'Could not mark invoice paid.');
  }
  return json.data as HQInvoice;
}

export async function savePlan(payload: {
  id?: string;
  code: string;
  name: string;
  description?: string;
  priceKobo: number;
  billingCycle: 'MONTHLY' | 'TERMLY' | 'ANNUAL' | 'LIFETIME';
  maxStudents: number;
  maxStaff: number;
  customDomainAllowed: boolean;
  isCustomPricing?: boolean;
  isPrivate?: boolean;
  sortOrder?: number;
  features?: string[];
}) {
  const headers = await getAuthHeaders();
  const res = await fetch(HQ_CONTROL_URL, {
    method: 'POST',
    headers,
    body: JSON.stringify({ action: 'SAVE_PLAN', ...payload }),
  });
  const json = await res.json().catch(() => null);
  if (!res.ok || !json?.success) {
    throw new Error(json?.error?.message || 'Could not save plan.');
  }
  return json.data as HQPlan;
}

export async function createAnnouncement(payload: {
  title: string;
  body: string;
  severity: 'INFO' | 'RELEASE' | 'MAINTENANCE' | 'BILLING';
  targetCollegeId: string;
  expiresAt?: string;
}) {
  const headers = await getAuthHeaders();
  const res = await fetch(HQ_CONTROL_URL, {
    method: 'POST',
    headers,
    body: JSON.stringify({ action: 'CREATE_ANNOUNCEMENT', ...payload }),
  });
  const json = await res.json().catch(() => null);
  if (!res.ok || !json?.success) {
    throw new Error(json?.error?.message || 'Could not publish announcement.');
  }
  return json.data as HQAnnouncement;
}

export async function toggleAnnouncement(announcementId: string, isActive: boolean) {
  const headers = await getAuthHeaders();
  const res = await fetch(HQ_CONTROL_URL, {
    method: 'PATCH',
    headers,
    body: JSON.stringify({ action: 'TOGGLE_ANNOUNCEMENT', announcementId, isActive }),
  });
  const json = await res.json().catch(() => null);
  if (!res.ok || !json?.success) {
    throw new Error(json?.error?.message || 'Could not update announcement.');
  }
  return json.data as HQAnnouncement;
}

export async function deleteSchool(collegeId: string, confirmSlug: string) {
  const headers = await getAuthHeaders();
  const res = await fetch(HQ_CONTROL_URL, {
    method: 'PATCH',
    headers,
    body: JSON.stringify({ action: 'DELETE_SCHOOL', collegeId, confirmSlug }),
  });
  const json = await res.json().catch(() => null);
  if (!res.ok || !json?.success) {
    throw new Error(json?.error?.message || 'Could not delete institution.');
  }
  return json.data as { deletedCollegeId: string; deletedAuthUsers: number };
}

export async function deleteSchoolUser(userId: string) {
  const headers = await getAuthHeaders();
  const res = await fetch(HQ_CONTROL_URL, {
    method: 'PATCH',
    headers,
    body: JSON.stringify({ action: 'DELETE_SCHOOL_USER', userId }),
  });
  const json = await res.json().catch(() => null);
  if (!res.ok || !json?.success) {
    throw new Error(json?.error?.message || 'Could not delete school user.');
  }
  return json.data as { deletedUserId: string; email: string };
}

export async function createLead(payload: {
  schoolName: string;
  institutionType: string;
  contactName: string;
  contactEmail: string;
  contactPhone?: string;
  estimatedStudents: number;
  notes?: string;
}) {
  const headers = await getAuthHeaders();
  const res = await fetch(HQ_CONTROL_URL, {
    method: 'POST',
    headers,
    body: JSON.stringify({ action: 'CREATE_LEAD', ...payload }),
  });
  const json = await res.json().catch(() => null);
  if (!res.ok || !json?.success) {
    throw new Error(json?.error?.message || 'Could not create lead.');
  }
  return json.data as HQLead;
}

export async function updateLeadStage(
  leadId: string,
  stage: HQLead['stage'],
  convertedCollegeId?: string
) {
  const headers = await getAuthHeaders();
  const res = await fetch(HQ_CONTROL_URL, {
    method: 'PATCH',
    headers,
    body: JSON.stringify({ action: 'UPDATE_LEAD_STAGE', leadId, stage, convertedCollegeId }),
  });
  const json = await res.json().catch(() => null);
  if (!res.ok || !json?.success) {
    throw new Error(json?.error?.message || 'Could not update lead stage.');
  }
  return json.data as HQLead;
}

export async function saveHQBillingGateway(payload: {
  isEnabled: boolean;
  isLiveMode: boolean;
  paystackPublicKey: string;
  paystackSecretKey?: string;
  billingEmail?: string;
  resendEnabled?: boolean;
  resendApiKey?: string;
  resendSenderEmail?: string;
}) {
  const headers = await getAuthHeaders();
  const res = await fetch(HQ_CONTROL_URL, {
    method: 'PATCH',
    headers,
    body: JSON.stringify({ action: 'SAVE_HQ_BILLING_GATEWAY', ...payload }),
  });
  const json = await res.json().catch(() => null);
  if (!res.ok || !json?.success) {
    throw new Error(json?.error?.message || 'Could not save billing gateway settings.');
  }
  return json.data;
}

export async function updateHQProfile(payload: {
  fullName?: string;
  phone?: string;
  avatarUrl?: string | null;
  companyName?: string;
  companyLogoUrl?: string | null;
  siteTitle?: string | null;
  faviconUrl?: string | null;
}) {
  const headers = await getAuthHeaders();
  const res = await fetch(HQ_CONTROL_URL, {
    method: 'PATCH',
    headers,
    body: JSON.stringify({ action: 'UPDATE_PROFILE', ...payload }),
  });
  const json = await res.json().catch(() => null);
  if (!res.ok || !json?.success) {
    throw new Error(json?.error?.message || 'Could not save HQ profile.');
  }
  return json.data as PlatformOwner;
}

export async function impersonateSchoolUser(payload: {
  userId?: string;
  email?: string;
  redirectBase?: string;
}): Promise<{
  actionLink: string;
  targetEmail: string;
  targetName: string;
  targetRole: string;
  collegeId: string;
}> {
  const headers = await getAuthHeaders();
  const res = await fetch(HQ_CONTROL_URL, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      action: 'IMPERSONATE_USER',
      userId: payload.userId,
      email: payload.email,
      redirectBase: payload.redirectBase,
    }),
  });
  const json = await res.json().catch(() => null);
  if (!res.ok || !json?.success) {
    throw new HQApiError(json?.error?.message || 'Could not start impersonation session.', res.status);
  }
  return json.data;
}

export async function addHQTeamMember(payload: {
  fullName: string;
  email: string;
  password: string;
  role: HQTeamRole;
}) {
  const headers = await getAuthHeaders();
  const res = await fetch(HQ_CONTROL_URL, {
    method: 'POST',
    headers,
    body: JSON.stringify({ action: 'ADD_TEAM_MEMBER', ...payload }),
  });
  const json = await res.json().catch(() => null);
  if (!res.ok || !json?.success) {
    throw new Error(json?.error?.message || 'Could not add team member.');
  }
  return json.data as PlatformOwner;
}

export async function toggleHQTeamMember(memberId: string, status: 'ACTIVE' | 'SUSPENDED') {
  const headers = await getAuthHeaders();
  const res = await fetch(HQ_CONTROL_URL, {
    method: 'PATCH',
    headers,
    body: JSON.stringify({ action: 'TOGGLE_TEAM_MEMBER', memberId, status }),
  });
  const json = await res.json().catch(() => null);
  if (!res.ok || !json?.success) {
    throw new Error(json?.error?.message || 'Could not update team member.');
  }
  return json.data as PlatformOwner;
}
