import { createClient } from '@supabase/supabase-js';

export const SUPABASE_URL =
  ((import.meta as any).env?.VITE_SUPABASE_URL as string) ||
  'https://fkurdkmokuvifgzrdlvm.supabase.co';

export const SUPABASE_ANON_KEY =
  ((import.meta as any).env?.VITE_SUPABASE_ANON_KEY as string) ||
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImZrdXJka21va3V2aWZnenJkbHZtIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzU5ODg5MDgsImV4cCI6MjA5MTU2NDkwOH0.pQ5v32g_c2cE2f0m0v5n6l5_p6eK8T1x6b3a9Y5r4I0';

export const HQ_CONTROL_URL = `${SUPABASE_URL.replace(/\/$/, '')}/functions/v1/hq-control`;

export const SCHOOL_PORTAL_BASE_URL =
  ((import.meta as any).env?.VITE_SCHOOL_PORTAL_URL as string) ||
  'https://becontech.vercel.app';

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    storageKey: 'campusone_hq_auth',
  },
});
