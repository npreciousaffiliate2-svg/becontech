import { supabase } from '../lib/supabase.ts';

const SUPABASE_URL =
  ((import.meta as any).env?.VITE_SUPABASE_URL as string) ||
  'https://fkurdkmokuvifgzrdlvm.supabase.co';

const SUPABASE_ANON_KEY =
  ((import.meta as any).env?.VITE_SUPABASE_ANON_KEY as string) ||
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImZrdXJka21va3V2aWZnenJkbHZtIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzU5ODg5MDgsImV4cCI6MjA5MTU2NDkwOH0.pQ5v32g_c2cE2f0m0v5n6l5_p6eK8T1x6b3a9Y5r4I0';

const HQ_CONTROL_URL = `${SUPABASE_URL.replace(/\/$/, '')}/functions/v1/hq-control`;

export interface PlatformOwner {
  id: string;
  email: string;
  full_name: string;
  role: 'OWNER' | 'SUPPORT';
  status: string;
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
  updated_at?: string;
  student_count: number;
  user_count: number;
  open_ticket_count: number;
  revenue_kobo: number;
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

export interface HQSnapshot {
  owner: PlatformOwner;
  summary: {
    totalSchools: number;
    activeSchools: number;
    totalStudents: number;
    totalUsers: number;
    openTickets: number;
    totalRevenueKobo: number;
  };
  schools: HQSchool[];
  users: HQUser[];
  tickets: HQTicket[];
  audits: HQAudit[];
}

async function getAuthHeaders() {
  const { data } = await supabase.auth.getSession();
  const token = data?.session?.access_token;
  if (!token) throw new Error('Not signed in.');
  return {
    Authorization: `Bearer ${token}`,
    apikey: SUPABASE_ANON_KEY,
    'Content-Type': 'application/json',
    Accept: 'application/json',
  };
}

export async function fetchHQSnapshot(): Promise<HQSnapshot> {
  const headers = await getAuthHeaders();
  const res = await fetch(HQ_CONTROL_URL, { method: 'GET', headers });
  const json = await res.json().catch(() => null);
  if (!res.ok || !json?.success) {
    throw new Error(json?.error?.message || `Access refused (${res.status}).`);
  }
  return json.data as HQSnapshot;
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
