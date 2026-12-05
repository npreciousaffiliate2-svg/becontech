import { supabase } from './supabase.ts';

function getManageUsersUrl(): string {
  const supabaseUrl = ((import.meta as any).env?.VITE_SUPABASE_URL || 'https://fkurdkmokuvifgzrdlvm.supabase.co').replace(/\/$/, '');
  return `${supabaseUrl}/functions/v1/tenant-integrations?action=manage-school-users`;
}

async function getHeaders(): Promise<Record<string, string>> {
  const { data } = await supabase.auth.getSession();
  const token = data?.session?.access_token || '';
  const anonKey = (import.meta as any).env?.VITE_SUPABASE_ANON_KEY || '';
  return {
    'Content-Type': 'application/json',
    Accept: 'application/json',
    ...(anonKey ? { apikey: anonKey } : {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

export async function callManageSchoolUsers<T = any>(payload: Record<string, unknown>): Promise<{ ok: boolean; status: number; json: { success?: boolean; data?: T; error?: { message?: string } } | null }> {
  const headers = await getHeaders();
  const res = await fetch(getManageUsersUrl(), {
    method: 'POST',
    headers,
    body: JSON.stringify({ action: 'manage-school-users', ...payload }),
  });
  const json = await res.json().catch(() => null);
  return { ok: res.ok && Boolean(json?.success), status: res.status, json };
}
