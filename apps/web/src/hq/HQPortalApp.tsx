import React, { useEffect, useRef, useState } from 'react';
import {
  BrowserRouter,
  Routes,
  Route,
  Navigate,
  useNavigate,
  useLocation,
} from 'react-router-dom';
import { Button, Input, Modal, ToastProvider, useToast } from '@campusone/ui';
import {
  LayoutDashboard,
  Building2,
  Users,
  LifeBuoy,
  FileCheck,
  ShieldCheck,
  LogOut,
  Plus,
  RefreshCw,
  Globe,
  CreditCard,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Menu,
  X,
  Settings,
  UserPlus,
  User,
  Megaphone,
  Activity,
  Rocket,
  BarChart3,
} from 'lucide-react';
import { hqSupabase as supabase } from './hqSupabase.ts';
import { applyBrowserBranding } from '../utils/headBranding.ts';
import {
  fetchHQSnapshot,
  updateSchoolStatus,
  deleteSchool,
  HQApiError,
  type HQSnapshot,
  type HQSchool,
  type HQLead,
} from './hqApi.ts';
import { HQLoginView } from './HQLoginView.tsx';
import { HQOverviewSection } from './HQOverviewSection.tsx';
import { HQAnalyticsSection } from './HQAnalyticsSection.tsx';
import { HQInstitutionsSection } from './HQInstitutionsSection.tsx';
import { HQOnboardingPipelineSection } from './HQOnboardingPipelineSection.tsx';
import { HQBillingSection } from './HQBillingSection.tsx';
import { HQDomainsAndFeaturesSection } from './HQDomainsAndFeaturesSection.tsx';
import { HQHealthAndUsageSection } from './HQHealthAndUsageSection.tsx';
import { HQAnnouncementsSection } from './HQAnnouncementsSection.tsx';
import { HQUsersSection } from './HQUsersSection.tsx';
import { HQSupportSection } from './HQSupportSection.tsx';
import { HQAuditSection } from './HQAuditSection.tsx';
import { HQTeamSection } from './HQTeamSection.tsx';
import { HQProfileSection } from './HQProfileSection.tsx';
import { HQProvisionSchoolModal } from './HQProvisionSchoolModal.tsx';
import { HQSchoolDrawer } from './HQSchoolDrawer.tsx';
import { HQSchoolInspectorModal } from './HQSchoolInspectorModal.tsx';

const SCHOOL_PORTAL_BASE_URL =
  typeof window !== 'undefined' ? window.location.origin : 'https://onecampusos.vercel.app';

type HQRouteKey =
  | 'overview'
  | 'analytics'
  | 'schools'
  | 'pipeline'
  | 'billing'
  | 'domains'
  | 'health'
  | 'broadcasts'
  | 'users'
  | 'support'
  | 'audit'
  | 'team'
  | 'profile';

const ROUTE_PATHS: Record<HQRouteKey, string> = {
  overview: '/overview',
  analytics: '/analytics',
  schools: '/institutions',
  pipeline: '/onboarding',
  billing: '/billing',
  domains: '/domains',
  health: '/health',
  broadcasts: '/broadcasts',
  users: '/users',
  support: '/support',
  audit: '/audit',
  team: '/team',
  profile: '/profile',
};

function getInitials(name?: string | null): string {
  const parts = String(name || 'HQ').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'HQ';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

const HQShell: React.FC = () => {
  const { showToast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();

  // Preserve ?hq=1 when previewing on localhost / vercel.app; clean paths on hq.onecampusos.com
  const preservedSearch = location.search.includes('hq=1') ? '?hq=1' : '';
  const goTo = (route: HQRouteKey) => {
    navigate({ pathname: ROUTE_PATHS[route], search: preservedSearch });
  };

  // Auth & Snapshot state (with SWR-style background refresh & abort deduplication)
  const [authChecking, setAuthChecking] = useState(true);
  const [signedIn, setSignedIn] = useState(false);
  const [snapshot, setSnapshot] = useState<HQSnapshot | null>(null);
  const [loadingData, setLoadingData] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<number | null>(null);
  const [loginLoading, setLoginLoading] = useState(false);
  const fetchAbortRef = useRef<AbortController | null>(null);

  // Layout state
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [isMobileOpen, setIsMobileOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const profileMenuRef = useRef<HTMLDivElement>(null);

  // Global modals / drawers
  const [showProvisionModal, setShowProvisionModal] = useState(false);
  const [leadToConvert, setLeadToConvert] = useState<HQLead | null>(null);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [inspectSchool, setInspectSchool] = useState<HQSchool | null>(null);
  const [drawerSchool, setDrawerSchool] = useState<HQSchool | null>(null);
  const [deleteSchoolTarget, setDeleteSchoolTarget] = useState<HQSchool | null>(null);
  const [deleteConfirmSlug, setDeleteConfirmSlug] = useState('');
  const [deletingSchool, setDeletingSchool] = useState(false);

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.setAttribute('data-hq-brand', 'true');
      let cachedTitle = '';
      let cachedFavicon = '';
      try {
        cachedTitle = localStorage.getItem('onecampus_hq_site_title') || '';
        cachedFavicon = localStorage.getItem('onecampus_hq_favicon_url') || '';
      } catch {}
      const liveTitle = snapshot?.owner?.site_title || cachedTitle || 'OneCampusOS HQ — Control Plane';
      const liveFavicon =
        snapshot?.owner?.favicon_url ||
        snapshot?.owner?.company_logo_url ||
        cachedFavicon ||
        '/onecampus-favicon.svg';
      if (snapshot?.owner) {
        try {
          if (snapshot.owner.site_title) localStorage.setItem('onecampus_hq_site_title', snapshot.owner.site_title);
          const favToSave = snapshot.owner.favicon_url || snapshot.owner.company_logo_url || '';
          if (favToSave) localStorage.setItem('onecampus_hq_favicon_url', favToSave);
        } catch {}
      }
      applyBrowserBranding({
        title: liveTitle,
        faviconUrl: liveFavicon,
        themeColor: '#6D28D9',
      });
    }
    return () => {
      if (typeof document !== 'undefined') {
        document.documentElement.removeAttribute('data-hq-brand');
      }
    };
  }, [snapshot?.owner?.site_title, snapshot?.owner?.favicon_url, snapshot?.owner?.company_logo_url]);

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (profileMenuRef.current && !profileMenuRef.current.contains(e.target as Node)) {
        setProfileMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, []);

  const loadSnapshot = async (options?: { manual?: boolean; silent?: boolean }) => {
    // Cancel any superseded in-flight request so rapid clicks never race
    if (fetchAbortRef.current) {
      fetchAbortRef.current.abort();
    }
    const controller = new AbortController();
    fetchAbortRef.current = controller;

    if (!options?.silent) setLoadingData(true);
    try {
      const data = await fetchHQSnapshot(controller.signal);
      if (controller.signal.aborted) return;
      setSnapshot(data);
      setSignedIn(true);
      setLastSyncedAt(Date.now());
      if (options?.manual) {
        showToast({ type: 'success', title: 'Synced', message: 'Latest live platform data loaded.' });
      }
    } catch (err: any) {
      if (err?.name === 'AbortError') return;
      const isAuthFailure = err instanceof HQApiError && (err.status === 401 || err.status === 403);
      if (isAuthFailure || !snapshot) {
        if (isAuthFailure) {
          await supabase.auth.signOut();
          setSignedIn(false);
          setSnapshot(null);
        }
        showToast({
          type: 'danger',
          title: isAuthFailure ? 'Platform Owner Access Required' : 'Sync Failed',
          message: err?.message || 'Could not load HQ data.',
        });
      } else if (!options?.silent) {
        // Keep existing data on screen during transient network errors
        showToast({
          type: 'warning',
          title: 'Refresh Delayed',
          message: err?.message || 'Could not refresh right now. Showing last synced data.',
        });
      }
    } finally {
      if (fetchAbortRef.current === controller) {
        fetchAbortRef.current = null;
        setLoadingData(false);
        setAuthChecking(false);
      }
    }
  };

  // Industry-standard silent background revalidation on tab focus if stale (>45s)
  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === 'visible' && signedIn && lastSyncedAt && Date.now() - lastSyncedAt > 45000) {
        void loadSnapshot({ silent: true });
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [signedIn, lastSyncedAt]);

  const [isRecoveryMode, setIsRecoveryMode] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.location.hash.includes('type=recovery');
  });

  useEffect(() => {
    const { data: authSub } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'PASSWORD_RECOVERY') {
        setIsRecoveryMode(true);
        setAuthChecking(false);
      }
    });
    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (window.location.hash.includes('type=recovery')) {
          setIsRecoveryMode(true);
          setAuthChecking(false);
          return;
        }
        if (data?.session?.access_token) {
          void loadSnapshot();
        } else {
          setAuthChecking(false);
        }
      })
      .catch(() => setAuthChecking(false));
    return () => {
      authSub?.subscription?.unsubscribe();
    };
  }, []);

  const handleRequestPasswordReset = async (email: string): Promise<boolean> => {
    setLoginLoading(true);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: window.location.origin,
      });
      if (error) throw new Error(error.message);
      showToast({
        type: 'success',
        title: 'Reset Email Sent',
        message: `Check ${email.trim()} for your OneCampusOS HQ password recovery link.`,
      });
      return true;
    } catch (err: any) {
      showToast({
        type: 'danger',
        title: 'Reset Request Failed',
        message: err?.message || 'Could not send password reset email.',
      });
      return false;
    } finally {
      setLoginLoading(false);
    }
  };

  const handleCompletePasswordReset = async (newPassword: string): Promise<boolean> => {
    setLoginLoading(true);
    try {
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) throw new Error(error.message);
      setIsRecoveryMode(false);
      if (window.location.hash) {
        window.history.replaceState(null, '', window.location.pathname + window.location.search);
      }
      showToast({
        type: 'success',
        title: 'Password Updated',
        message: 'Your HQ password has been updated. Signing you in...',
      });
      await loadSnapshot();
      return true;
    } catch (err: any) {
      showToast({
        type: 'danger',
        title: 'Password Update Failed',
        message: err?.message || 'Could not update password. Request a fresh reset link.',
      });
      return false;
    } finally {
      setLoginLoading(false);
    }
  };

  const handleLogin = async (email: string, password: string) => {
    setLoginLoading(true);
    try {
      const { error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (error) throw new Error(error.message);
      await loadSnapshot();
    } catch (err: any) {
      showToast({
        type: 'danger',
        title: 'Sign-In Refused',
        message: err?.message || 'Invalid credentials.',
      });
    } finally {
      setLoginLoading(false);
    }
  };

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    setSignedIn(false);
    setSnapshot(null);
    setProfileMenuOpen(false);
  };

  const handleToggleSchool = async (school: HQSchool) => {
    if (school.college_id === 'bethsaida') {
      showToast({ type: 'warning', title: 'Protected Tenant', message: 'Flagship institution cannot be paused.' });
      return;
    }
    setTogglingId(school.college_id);
    try {
      await updateSchoolStatus(school.college_id, !school.is_active);
      showToast({
        type: 'success',
        title: 'Institution Updated',
        message: `${school.institution_name} is now ${!school.is_active ? 'Active' : 'Paused'}.`,
      });
      await loadSnapshot();
    } catch (err: any) {
      showToast({ type: 'danger', title: 'Update Failed', message: err?.message || 'Could not update institution.' });
    } finally {
      setTogglingId(null);
    }
  };

  const handleConfirmDeleteSchool = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!deleteSchoolTarget) return;
    setDeletingSchool(true);
    try {
      const res = await deleteSchool(deleteSchoolTarget.college_id, deleteConfirmSlug.trim().toLowerCase());
      showToast({
        type: 'success',
        title: 'Institution Permanently Deleted',
        message: `${deleteSchoolTarget.institution_name} and all tenant data (${res.deletedAuthUsers} auth logins) were cleanly wiped.`,
      });
      setDeleteSchoolTarget(null);
      setDeleteConfirmSlug('');
      setDrawerSchool(null);
      await loadSnapshot();
    } catch (err: any) {
      showToast({
        type: 'danger',
        title: 'Delete Failed',
        message: err?.message || 'Could not delete institution.',
      });
    } finally {
      setDeletingSchool(false);
    }
  };

  if (authChecking) {
    return (
      <div className="min-h-screen bg-slate-50 p-6 font-sans">
        <div className="w-full space-y-4">
          <div className="h-14 rounded-[4px] bg-slate-200 animate-pulse" />
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
            {[1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="h-24 rounded-[4px] bg-slate-200 animate-pulse" />
            ))}
          </div>
          <div className="h-64 rounded-[4px] bg-slate-200 animate-pulse" />
        </div>
      </div>
    );
  }

  if (isRecoveryMode || !signedIn || !snapshot) {
    return (
      <HQLoginView
        onLogin={handleLogin}
        onRequestPasswordReset={handleRequestPasswordReset}
        onCompletePasswordReset={handleCompletePasswordReset}
        isRecoveryMode={isRecoveryMode}
        onCancelRecovery={() => {
          setIsRecoveryMode(false);
          if (window.location.hash) {
            window.history.replaceState(null, '', window.location.pathname + window.location.search);
          }
        }}
        loading={loginLoading}
      />
    );
  }

  const schools = snapshot.schools || [];
  const users = snapshot.users || [];
  const tickets = snapshot.tickets || [];
  const audits = snapshot.audits || [];
  const team = snapshot.team || [];
  const summary = snapshot.summary;
  const owner = snapshot.owner;

  const companyName = owner?.company_name || 'OneCampusOS HQ';
  const companyLogoUrl = owner?.company_logo_url || '';

  const navGroups: {
    group: string;
    items: { id: HQRouteKey; path: string; label: string; icon: React.ReactNode; badge?: number }[];
  }[] = [
    {
      group: 'General',
      items: [
        { id: 'overview', path: ROUTE_PATHS.overview, label: 'Overview', icon: <LayoutDashboard size={19} /> },
        { id: 'analytics', path: ROUTE_PATHS.analytics, label: 'Analytics', icon: <BarChart3 size={19} /> },
        { id: 'schools', path: ROUTE_PATHS.schools, label: 'Institutions', icon: <Building2 size={19} />, badge: schools.length },
        {
          id: 'pipeline',
          path: ROUTE_PATHS.pipeline,
          label: 'Onboarding',
          icon: <Rocket size={19} />,
          badge: (snapshot.leads || []).filter((l) => l.stage !== 'CONVERTED' && l.stage !== 'LOST').length,
        },
        { id: 'billing', path: ROUTE_PATHS.billing, label: 'Billing', icon: <CreditCard size={19} /> },
        { id: 'domains', path: ROUTE_PATHS.domains, label: 'Domains & Features', icon: <Globe size={19} /> },
      ],
    },
    {
      group: 'Operations & Support',
      items: [
        { id: 'health', path: ROUTE_PATHS.health, label: 'Health & Usage', icon: <Activity size={19} /> },
        { id: 'broadcasts', path: ROUTE_PATHS.broadcasts, label: 'Broadcasts', icon: <Megaphone size={19} /> },
        { id: 'users', path: ROUTE_PATHS.users, label: 'School Users', icon: <Users size={19} />, badge: users.length },
        { id: 'support', path: ROUTE_PATHS.support, label: 'Support', icon: <LifeBuoy size={19} />, badge: summary?.openTickets || 0 },
        { id: 'audit', path: ROUTE_PATHS.audit, label: 'Audit Trail', icon: <FileCheck size={19} /> },
      ],
    },
    {
      group: 'HQ Administration',
      items: [
        { id: 'team', path: ROUTE_PATHS.team, label: 'HQ Team', icon: <UserPlus size={19} />, badge: team.length },
        { id: 'profile', path: ROUTE_PATHS.profile, label: 'Profile', icon: <Settings size={19} /> },
      ],
    },
  ];

  const allNavItems = navGroups.flatMap((g) => g.items);
  const currentNav =
    allNavItems.find((item) => location.pathname === item.path || location.pathname.startsWith(`${item.path}/`)) ||
    allNavItems[0];

  const getSchoolUrl = (s: HQSchool) => {
    if (s.custom_domain) return `https://${s.custom_domain}`;
    const slug = encodeURIComponent(s.subdomain || s.college_id);
    if (typeof window !== 'undefined') {
      const host = (window.location.hostname || '').toLowerCase();
      if (host.startsWith('hq.')) {
        const rootDomain = host.slice(3); // e.g., onecampusos.useoneid.com or onecampusos.com
        return `https://${slug}.${rootDomain}`;
      }
    }
    return `${SCHOOL_PORTAL_BASE_URL.replace(/\/$/, '')}/?school=${slug}`;
  };

  const getSchoolLogo = (s: HQSchool) =>
    (s as any).logo_url || (s.college_id === 'bethsaida' ? '/BeonTech-Logo.png' : '/school-logo-placeholder.png');

  return (
    <div className="min-h-screen bg-slate-50 font-sans text-slate-900 flex">
      {/* Mobile Backdrop */}
      {isMobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/60 backdrop-blur-sm lg:hidden"
          onClick={() => setIsMobileOpen(false)}
        />
      )}

      {/* Velvet Forest Green Sidebar */}
      <aside
        style={{
          width: isCollapsed ? '68px' : '260px',
          background: 'linear-gradient(180deg, #0D0A1A 0%, #1E1145 100%)',
        }}
        className={`fixed inset-y-0 left-0 z-40 flex flex-col justify-between text-white transition-all duration-200 select-none border-r border-white/10 ${
          isMobileOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div className="flex flex-col flex-1 min-h-0">
          <div className="h-14 px-4 border-b border-white/10 flex items-center justify-between">
            {!isCollapsed ? (
              <div className="flex items-center gap-2.5 min-w-0">
                {companyLogoUrl ? (
                  <img
                    src={companyLogoUrl}
                    alt={companyName}
                    className="w-8 h-8 rounded-[4px] bg-white object-contain p-0.5 shrink-0 shadow-sm"
                  />
                ) : (
                  <div className="w-8 h-8 rounded-[4px] bg-white text-[#6D28D9] flex items-center justify-center shrink-0 shadow-sm">
                    <ShieldCheck className="w-4 h-4" />
                  </div>
                )}
                <div className="min-w-0">
                  <span className="text-sm font-extrabold tracking-wider uppercase text-white block leading-tight truncate">
                    {companyName}
                  </span>
                  <span className="text-[11px] text-violet-200/80 block truncate">
                    Control Plane
                  </span>
                </div>
              </div>
            ) : companyLogoUrl ? (
              <img
                src={companyLogoUrl}
                alt={companyName}
                className="w-8 h-8 mx-auto rounded-[4px] bg-white object-contain p-0.5"
              />
            ) : (
              <div className="w-8 h-8 mx-auto rounded-[4px] bg-white text-[#6D28D9] flex items-center justify-center">
                <ShieldCheck className="w-4 h-4" />
              </div>
            )}
            <button
              type="button"
              onClick={() => setIsMobileOpen(false)}
              className="lg:hidden text-violet-200 hover:text-white"
            >
              <X size={18} />
            </button>
          </div>

          <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
            {navGroups.map((grp) => (
              <div key={grp.group} className="space-y-1">
                {!isCollapsed && (
                  <p className="px-3 pb-1 text-xs font-bold uppercase tracking-wider text-violet-200/60">
                    {grp.group}
                  </p>
                )}
                {grp.items.map((item) => {
                  const active = currentNav.id === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        goTo(item.id);
                        setIsMobileOpen(false);
                      }}
                      title={item.label}
                      className={`w-full flex items-center ${
                        isCollapsed ? 'justify-center px-2' : 'justify-between px-3'
                      } py-2.5 rounded-[4px] text-[14.5px] font-medium transition-colors cursor-pointer ${
                        active
                          ? 'bg-white/[0.12] text-white font-semibold'
                          : 'text-violet-100/85 hover:bg-white/[0.06] hover:text-white'
                      }`}
                    >
                      <span className="flex items-center gap-3 min-w-0">
                        <span className={active ? 'text-white' : 'text-violet-200/80'}>{item.icon}</span>
                        {!isCollapsed && <span className="truncate">{item.label}</span>}
                      </span>
                      {!isCollapsed && item.badge !== undefined && item.badge > 0 && (
                        <span className="px-1.5 py-0.5 rounded-[4px] bg-white/15 text-xs font-bold text-white">
                          {item.badge}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            ))}
          </nav>
        </div>

        <div className="p-3 border-t border-white/10 space-y-2">
          <button
            type="button"
            onClick={() => setIsCollapsed((v) => !v)}
            className="hidden lg:flex w-full items-center justify-center gap-2 px-3 py-2 rounded-[4px] bg-white/[0.06] hover:bg-white/[0.12] text-sm font-medium text-violet-100 cursor-pointer"
          >
            {isCollapsed ? <ChevronRight size={16} /> : <ChevronLeft size={16} />}
            {!isCollapsed && <span>Collapse</span>}
          </button>
          <button
            type="button"
            onClick={handleSignOut}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-[4px] bg-white/[0.08] hover:bg-white/[0.15] text-sm font-semibold text-white cursor-pointer"
          >
            <LogOut size={16} />
            {!isCollapsed && <span>Sign Out</span>}
          </button>
        </div>
      </aside>

      {/* Main Content Shell */}
      <div
        className={`flex-1 flex flex-col min-w-0 transition-all duration-200 ${
          isCollapsed ? 'lg:pl-[68px]' : 'lg:pl-[260px]'
        }`}
      >
        <header className="h-14 bg-white border-b border-slate-200 sticky top-0 z-30 px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setIsMobileOpen(true)}
              className="lg:hidden p-1.5 rounded-[4px] text-slate-600 hover:bg-slate-100"
            >
              <Menu size={18} />
            </button>
            <div className="flex items-center gap-2 text-[13px] text-slate-500 truncate">
              <span className="font-semibold text-slate-900">{companyName}</span>
              <span>/</span>
              <span className="font-semibold text-[#6D28D9]">{currentNav.label}</span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <Button
              variant="secondary"
              size="sm"
              title={lastSyncedAt ? `Last synced ${new Date(lastSyncedAt).toLocaleTimeString()}` : 'Sync latest data'}
              onClick={() => void loadSnapshot({ manual: true })}
              disabled={loadingData}
            >
              <RefreshCw size={13} className={loadingData ? 'animate-spin' : ''} />
              <span className="hidden sm:inline">{loadingData ? 'Syncing...' : 'Refresh'}</span>
            </Button>
            <Button
              variant="primary"
              size="sm"
              className="bg-[#6D28D9] hover:bg-[#5B21B6]"
              onClick={() => {
                setLeadToConvert(null);
                setShowProvisionModal(true);
              }}
            >
              <Plus size={14} />
              <span>New School</span>
            </Button>

            <div className="relative pl-2 border-l border-slate-200" ref={profileMenuRef}>
              <button
                type="button"
                onClick={() => setProfileMenuOpen((v) => !v)}
                className="flex items-center gap-2.5 p-1 pr-2 rounded-[4px] hover:bg-slate-100 transition-colors cursor-pointer"
              >
                {owner?.avatar_url ? (
                  <img
                    src={owner.avatar_url}
                    alt={owner.full_name}
                    className="w-8 h-8 rounded-[4px] object-cover border border-slate-200 shrink-0"
                  />
                ) : (
                  <div className="w-8 h-8 rounded-[4px] bg-[#6D28D9] text-white flex items-center justify-center text-xs font-bold shrink-0">
                    {getInitials(owner?.full_name)}
                  </div>
                )}
                <div className="hidden sm:block text-left min-w-0">
                  <p className="text-xs font-bold text-slate-900 leading-tight truncate max-w-[140px]">
                    {owner?.full_name || 'Platform Owner'}
                  </p>
                  <p className="text-[11px] text-slate-500 leading-tight truncate max-w-[140px]">
                    {owner?.role === 'OWNER' ? 'Platform Owner' : owner?.role || 'HQ Staff'}
                  </p>
                </div>
                <ChevronDown size={14} className="text-slate-400 hidden sm:block" />
              </button>

              {profileMenuOpen && (
                <div className="absolute right-0 mt-2 w-56 rounded-[4px] border border-slate-200 bg-white shadow-md z-50 py-1 text-xs">
                  <div className="px-3 py-2 border-b border-slate-100">
                    <p className="font-bold text-slate-900 truncate">{owner?.full_name}</p>
                    <p className="text-[11px] text-slate-500 truncate">{owner?.email}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      goTo('profile');
                      setProfileMenuOpen(false);
                    }}
                    className="w-full text-left px-3 py-2 hover:bg-slate-50 flex items-center gap-2 text-slate-700 font-medium cursor-pointer"
                  >
                    <User size={14} className="text-slate-400" />
                    <span>Profile &amp; Company Logo</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      goTo('team');
                      setProfileMenuOpen(false);
                    }}
                    className="w-full text-left px-3 py-2 hover:bg-slate-50 flex items-center gap-2 text-slate-700 font-medium cursor-pointer"
                  >
                    <UserPlus size={14} className="text-slate-400" />
                    <span>HQ Team &amp; Access</span>
                  </button>
                  <div className="border-t border-slate-100 mt-1 pt-1">
                    <button
                      type="button"
                      onClick={handleSignOut}
                      className="w-full text-left px-3 py-2 hover:bg-red-50 flex items-center gap-2 text-red-600 font-semibold cursor-pointer"
                    >
                      <LogOut size={14} />
                      <span>Sign Out</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Industry-Standard Page Routing via React Router v6 */}
        <main className="flex-1 w-full px-4 sm:px-6 lg:px-8 py-6 space-y-6">
          <Routes>
            <Route
              path="/overview"
              element={
                <HQOverviewSection
                  snapshot={snapshot}
                  togglingId={togglingId}
                  getSchoolUrl={getSchoolUrl}
                  getSchoolLogo={getSchoolLogo}
                  onViewDrawer={(s) => setDrawerSchool(s)}
                  onToggleSchool={(s) => void handleToggleSchool(s)}
                  onNavigate={(route) => goTo(route)}
                />
              }
            />
            <Route
              path="/analytics"
              element={
                <HQAnalyticsSection
                  snapshot={snapshot}
                  onInspectSchool={(s) => setInspectSchool(s)}
                  onOpenDrawer={(s) => setDrawerSchool(s)}
                />
              }
            />
            <Route
              path="/institutions"
              element={
                <HQInstitutionsSection
                  schools={schools}
                  plans={snapshot.plans || []}
                  subscriptions={snapshot.subscriptions || []}
                  togglingId={togglingId}
                  canDelete={owner?.role === 'OWNER'}
                  getSchoolUrl={getSchoolUrl}
                  getSchoolLogo={getSchoolLogo}
                  onViewDrawer={(s) => setDrawerSchool(s)}
                  onEditSchool={(s) => setInspectSchool(s)}
                  onToggleSchool={(s) => void handleToggleSchool(s)}
                  onDeleteSchool={(s) => {
                    setDeleteConfirmSlug('');
                    setDeleteSchoolTarget(s);
                  }}
                />
              }
            />
            <Route
              path="/onboarding"
              element={
                <HQOnboardingPipelineSection
                  schools={schools}
                  leads={snapshot.leads || []}
                  onRefresh={loadSnapshot}
                  onConvertLead={(lead: HQLead) => {
                    setLeadToConvert(lead);
                    setShowProvisionModal(true);
                  }}
                />
              }
            />
            <Route
              path="/billing"
              element={
                <HQBillingSection
                  schools={schools}
                  plans={snapshot.plans || []}
                  subscriptions={snapshot.subscriptions || []}
                  invoices={snapshot.invoices || []}
                  billingGateway={snapshot.billingGateway}
                  onRefresh={loadSnapshot}
                />
              }
            />
            <Route
              path="/domains"
              element={
                <HQDomainsAndFeaturesSection
                  schools={schools}
                  onRefresh={loadSnapshot}
                />
              }
            />
            <Route
              path="/health"
              element={
                <HQHealthAndUsageSection
                  schools={schools}
                  integrationEvents={snapshot.integrationEvents || []}
                />
              }
            />
            <Route
              path="/broadcasts"
              element={
                <HQAnnouncementsSection
                  schools={schools}
                  announcements={snapshot.announcements || []}
                  onRefresh={loadSnapshot}
                />
              }
            />
            <Route
              path="/users"
              element={
                <HQUsersSection
                  schools={schools}
                  users={users}
                  canDelete={owner?.role === 'OWNER'}
                  onRefresh={loadSnapshot}
                />
              }
            />
            <Route path="/support" element={<HQSupportSection schools={schools} tickets={tickets} />} />
            <Route path="/audit" element={<HQAuditSection schools={schools} audits={audits} />} />
            <Route
              path="/team"
              element={<HQTeamSection owner={owner} team={team} onRefresh={loadSnapshot} />}
            />
            <Route
              path="/profile"
              element={<HQProfileSection owner={owner} onRefresh={loadSnapshot} />}
            />
            <Route
              path="*"
              element={<Navigate to={{ pathname: '/overview', search: preservedSearch }} replace />}
            />
          </Routes>
        </main>
      </div>

      {/* Provision New School Modal */}
      <HQProvisionSchoolModal
        isOpen={showProvisionModal}
        leadToConvert={leadToConvert}
        onClose={() => {
          setShowProvisionModal(false);
          setLeadToConvert(null);
        }}
        onSuccess={loadSnapshot}
      />

      {/* Full Institution Slide-Over Drawer */}
      <HQSchoolDrawer
        school={drawerSchool ? schools.find((s) => s.college_id === drawerSchool.college_id) || drawerSchool : null}
        subscription={drawerSchool ? (snapshot.subscriptions || []).find((sub) => sub.college_id === drawerSchool.college_id) : undefined}
        plan={
          drawerSchool
            ? (snapshot.plans || []).find(
                (p) => p.id === (snapshot.subscriptions || []).find((sub) => sub.college_id === drawerSchool.college_id)?.plan_id
              )
            : undefined
        }
        users={users}
        audits={audits}
        togglingId={togglingId}
        canDelete={owner?.role === 'OWNER'}
        schoolUrl={drawerSchool ? getSchoolUrl(drawerSchool) : ''}
        schoolLogo={drawerSchool ? getSchoolLogo(drawerSchool) : ''}
        onClose={() => setDrawerSchool(null)}
        onEdit={(s) => {
          setDrawerSchool(null);
          setInspectSchool(s);
        }}
        onToggleStatus={(s) => void handleToggleSchool(s)}
        onDeleteSchool={(s) => {
          setDeleteConfirmSlug('');
          setDeleteSchoolTarget(s);
        }}
      />

      {/* Permanent Delete Institution Confirmation Modal */}
      <Modal
        isOpen={Boolean(deleteSchoolTarget)}
        onClose={() => !deletingSchool && setDeleteSchoolTarget(null)}
        title={`Permanently Delete — ${deleteSchoolTarget?.institution_name || ''}`}
        size="md"
      >
        <form onSubmit={handleConfirmDeleteSchool} className="space-y-4">
          <div className="p-3.5 rounded-[4px] bg-rose-50 border border-rose-200 text-xs text-rose-900 space-y-1.5">
            <p className="font-bold">Irreversible Complete Tenant Wipe</p>
            <p>
              This will permanently delete <strong>{deleteSchoolTarget?.institution_name}</strong> and wipe all associated records from PostgreSQL and Supabase Auth: student records, portal users, fee ledgers, receipts, subscriptions, invoices, domains, integrations, audit logs, and school settings. Nothing will remain in the database.
            </p>
          </div>

          <Input
            label={`Type "${deleteSchoolTarget?.college_id || ''}" to confirm permanent deletion`}
            placeholder={deleteSchoolTarget?.college_id || ''}
            value={deleteConfirmSlug}
            onChange={(e) => setDeleteConfirmSlug(e.target.value)}
            required
          />

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setDeleteSchoolTarget(null)}
              disabled={deletingSchool}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="danger"
              size="sm"
              isLoading={deletingSchool}
              disabled={deleteConfirmSlug.trim().toLowerCase() !== (deleteSchoolTarget?.college_id || '')}
            >
              Delete School
            </Button>
          </div>
        </form>
      </Modal>

      {/* 360° School Inspector Modal */}
      <HQSchoolInspectorModal
        school={inspectSchool}
        onClose={() => setInspectSchool(null)}
        onRefresh={loadSnapshot}
      />
    </div>
  );
};

export const HQPortalApp: React.FC = () => (
  <ToastProvider>
    <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <HQShell />
    </BrowserRouter>
  </ToastProvider>
);

export default HQPortalApp;
