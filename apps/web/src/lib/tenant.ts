import { supabase } from './supabase.ts';

export interface ResolvedTenantInfo {
  collegeId: string;
  institutionName: string;
  institutionAcronym: string;
  institutionType: string;
  subdomain: string;
  customDomain: string | null;
  primaryColor: string;
  sidebarColor: string;
  logoUrl: string | null;
  officialEmail?: string;
  officialPhone?: string;
  campusAddress?: string;
  websiteUrl?: string;
  activeSession: string;
  activeSemester: string;
  isActive?: boolean;
  maintenanceMode?: boolean;
  maintenanceTitle?: string | null;
  maintenanceMessage?: string | null;
  maintenanceEta?: string | null;
  privacyPolicyText?: string | null;
  termsOfServiceText?: string | null;
}

const TENANT_STORAGE_KEY = 'campusone_active_college_id';
let activeCollegeIdCache: string | null = null;

function readQuerySchoolSlug(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const params = new URLSearchParams(window.location.search);
    const slug = params.get('school') || params.get('tenant');
    if (slug && /^[a-z0-9-]+$/i.test(slug.trim())) {
      return slug.trim().toLowerCase();
    }
  } catch {}
  return null;
}

export function getActiveCollegeId(): string {
  if (activeCollegeIdCache) return activeCollegeIdCache;
  const fromQuery = readQuerySchoolSlug();
  if (fromQuery) {
    activeCollegeIdCache = fromQuery;
    try {
      sessionStorage.setItem(TENANT_STORAGE_KEY, fromQuery);
    } catch {}
    return fromQuery;
  }
  try {
    const stored = sessionStorage.getItem(TENANT_STORAGE_KEY) || localStorage.getItem(TENANT_STORAGE_KEY);
    if (stored && /^[a-z0-9-]+$/i.test(stored.trim())) {
      activeCollegeIdCache = stored.trim().toLowerCase();
      return activeCollegeIdCache;
    }
  } catch {}
  activeCollegeIdCache = 'bethsaida';
  return activeCollegeIdCache;
}

export function setActiveCollegeId(collegeId: string): string {
  const clean = String(collegeId || 'bethsaida').trim().toLowerCase() || 'bethsaida';
  activeCollegeIdCache = clean;
  try {
    sessionStorage.setItem(TENANT_STORAGE_KEY, clean);
    localStorage.setItem(TENANT_STORAGE_KEY, clean);
  } catch {}
  return clean;
}

export function applyTenantBrandColors(primaryColor?: string | null, sidebarColor?: string | null) {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const cleanPrimary = primaryColor && /^#[0-9a-f]{3,8}$/i.test(primaryColor.trim()) ? primaryColor.trim() : '#0F7640';
  const cleanSidebar = sidebarColor && /^#[0-9a-f]{3,8}$/i.test(sidebarColor.trim()) ? sidebarColor.trim() : '#093322';
  root.style.setProperty('--brand-primary', cleanPrimary);
  root.style.setProperty('--brand-sidebar', cleanSidebar);
  root.style.setProperty('--brand-primary-hover', `color-mix(in srgb, ${cleanPrimary} 84%, black)`);
  root.style.setProperty('--brand-primary-tint', `color-mix(in srgb, ${cleanPrimary} 10%, white)`);
  root.style.setProperty('--brand-primary-border', `color-mix(in srgb, ${cleanPrimary} 26%, white)`);
  if (cleanPrimary.toLowerCase() !== '#0f7640' || cleanSidebar.toLowerCase() !== '#093322') {
    root.setAttribute('data-custom-brand', 'true');
  } else {
    root.removeAttribute('data-custom-brand');
  }
}

export async function resolveTenantFromHost(): Promise<ResolvedTenantInfo | null> {
  if (typeof window === 'undefined') return null;
  const host = (window.location.hostname || 'localhost').toLowerCase();
  const isSharedPreviewHost =
    host === 'localhost' || host === '127.0.0.1' || host.endsWith('.vercel.app');
  const querySlug = readQuerySchoolSlug() || (isSharedPreviewHost ? getActiveCollegeId() : null);
  try {
    const { data, error } = await supabase.rpc('resolve_tenant_by_host', {
      p_host: host,
      p_slug: querySlug,
    });
    if (!error && data && typeof data === 'object' && (data as any).collegeId) {
      const resolved = data as ResolvedTenantInfo;
      setActiveCollegeId(resolved.collegeId);
      applyTenantBrandColors(resolved.primaryColor, resolved.sidebarColor);
      return resolved;
    }
  } catch {}
  return null;
}
