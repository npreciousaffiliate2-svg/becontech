import { supabase } from './supabase.ts';
import { getActiveCollegeId } from './tenant.ts';

const SUPABASE_URL =
  ((import.meta as any).env?.VITE_SUPABASE_URL as string) ||
  'https://fkurdkmokuvifgzrdlvm.supabase.co';
const SUPABASE_ANON_KEY =
  ((import.meta as any).env?.VITE_SUPABASE_ANON_KEY as string) ||
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImZrdXJka21va3V2aWZnenJkbHZtIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzM0MTQzNjUsImV4cCI6MjA4ODk5MDM2NX0.i1a9w-3-80x2B0937e7k2f3Y2a91_p6n0Z_lP9Y5G9Y';

const INTEGRATIONS_URL = `${SUPABASE_URL.replace(/\/$/, '')}/functions/v1/tenant-integrations`;

export type SchoolEmailTemplate =
  | 'PASSWORD_RESET'
  | 'APPLICATION_RECEIVED'
  | 'ADMISSION_OFFER'
  | 'FEE_RECEIPT'
  | 'WELCOME_STUDENT'
  | 'WELCOME_STAFF'
  | 'CBT_EXAM_NOTICE'
  | 'GENERAL_ANNOUNCEMENT';

/**
 * Attempts to send a per-school branded Password Reset email using the school's own Resend key.
 * Returns { sentViaSchoolEmail: true } if sent with school branding, or { fallbackRequired: true }
 * so caller can fall back to Supabase's default recovery email when Resend isn't configured yet.
 */
export async function requestBrandedPasswordReset(
  email: string,
  collegeId: string,
  redirectTo: string
): Promise<{ sentViaSchoolEmail: boolean; fallbackRequired: boolean }> {
  try {
    const res = await fetch(`${INTEGRATIONS_URL}?action=school-password-reset`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: SUPABASE_ANON_KEY,
      },
      body: JSON.stringify({
        action: 'school-password-reset',
        email: email.trim().toLowerCase(),
        collegeId: collegeId.trim().toLowerCase(),
        redirectTo,
      }),
    });
    const json = await res.json().catch(() => null);
    if (res.ok && json?.success && json?.data) {
      return {
        sentViaSchoolEmail: Boolean(json.data.sentViaSchoolEmail),
        fallbackRequired: Boolean(json.data.fallbackRequired),
      };
    }
  } catch {
    // Fall back gracefully
  }
  return { sentViaSchoolEmail: false, fallbackRequired: true };
}

/**
 * Dispatches a Xiroly-style, per-school branded transactional email via THAT school's own Resend gateway.
 * Non-throwing helper for background triggers (application received, admission offer, fee receipt, etc.).
 */
export async function sendSchoolTemplateEmail(
  template: SchoolEmailTemplate,
  to: string,
  data: Record<string, any>,
  collegeIdOverride?: string
): Promise<{ sent: boolean; configured: boolean }> {
  const recipient = (to || '').trim().toLowerCase();
  if (!recipient || !recipient.includes('@')) return { sent: false, configured: false };

  try {
    const { data: sess } = await supabase.auth.getSession();
    const token = sess?.session?.access_token;
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      apikey: SUPABASE_ANON_KEY,
    };
    if (token) headers.Authorization = `Bearer ${token}`;

    const res = await fetch(`${INTEGRATIONS_URL}?action=send-school-email`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        action: 'send-school-email',
        template,
        to: recipient,
        collegeId: (collegeIdOverride || getActiveCollegeId() || 'bethsaida').toLowerCase(),
        portalOrigin: typeof window !== 'undefined' ? window.location.origin : undefined,
        data,
      }),
    });
    const json = await res.json().catch(() => null);
    if (res.ok && json?.success && json?.data) {
      return { sent: Boolean(json.data.sent), configured: Boolean(json.data.configured) };
    }
  } catch {
    // Non-blocking background email trigger
  }
  return { sent: false, configured: false };
}
