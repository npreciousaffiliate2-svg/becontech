import React, { useState, useEffect, useRef, Suspense } from 'react';
import { Navigate, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Sidebar } from './Sidebar.tsx';
import { Topbar } from './Topbar.tsx';
import { useApp } from '../../context/AppContext.tsx';
import { useToast, Modal, Button } from '@campusone/ui';
import { SAVE_ERROR_EVENT } from '../../lib/sharedRecords.ts';
import { lazyWithRetry, RouteSkeleton } from '../../lib/lazyChunk.tsx';
import { supabase } from '../../lib/supabase.ts';
import { ShieldAlert, LogOut, Wrench, RefreshCw, Clock, Phone, Mail, Megaphone, X } from 'lucide-react';

const PortalHomeView = lazyWithRetry(() =>
  import('../../views/PortalHomeView.tsx').then((m) => ({ default: m.PortalHomeView }))
);

export const AppLayout: React.FC = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [isMobileOpen, setIsMobileOpen] = useState(false);
  const [platformNotice, setPlatformNotice] = useState<{ id: string; title: string; body: string; severity: string } | null>(null);
  const [isResetDemoModalOpen, setIsResetDemoModalOpen] = useState(false);
  const [isResettingDemo, setIsResettingDemo] = useState(false);
  const {
    isImpersonating,
    hqImpersonatedBy,
    stopImpersonating,
    session,
    persona,
    schoolProfile,
    schoolSubscription,
    activeCollegeId,
    updateSchoolProfile,
    isSuperAdmin,
    authReady,
    isAuthenticated,
    signOut,
  } = useApp();

  const trialDaysLeft = React.useMemo(() => {
    if (!schoolSubscription || schoolSubscription.status !== 'TRIAL' || !schoolSubscription.currentPeriodEnd) {
      return null;
    }
    const diffMs = new Date(schoolSubscription.currentPeriodEnd).getTime() - Date.now();
    return Math.ceil(diffMs / 86400000);
  }, [schoolSubscription]);

  const isTrialExpired = Boolean(
    schoolSubscription &&
      schoolSubscription.status === 'TRIAL' &&
      trialDaysLeft !== null &&
      trialDaysLeft <= 0
  );
  const isSubscriptionSuspended = schoolSubscription?.status === 'SUSPENDED';
  const isSubscriptionLocked =
    (isTrialExpired || isSubscriptionSuspended) && !Boolean(hqImpersonatedBy);
  const canManageBilling =
    isSuperAdmin || session.activeRole === 'SADMIN' || String(session.activeRole) === 'ICT';
  const showDemoResetBar =
    activeCollegeId === 'demo' && (isSuperAdmin || session.activeRole === 'SADMIN');

  const handleConfirmResetDemo = async () => {
    setIsResettingDemo(true);
    try {
      const { data: sessData } = await supabase.auth.getSession();
      const token = sessData?.session?.access_token || '';
      const supabaseUrl = ((import.meta as any).env?.VITE_SUPABASE_URL || '').replace(/\/$/, '');
      const supabaseAnonKey = (import.meta as any).env?.VITE_SUPABASE_ANON_KEY || '';
      const res = await fetch(`${supabaseUrl}/functions/v1/tenant-integrations?action=reset-demo-sandbox`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(supabaseAnonKey ? { apikey: supabaseAnonKey } : {}),
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ action: 'reset-demo-sandbox' }),
      });
      const payload = await res.json().catch(() => null);
      if (!res.ok || !payload?.success) {
        throw new Error(payload?.error?.message || 'Could not reset demo sandbox.');
      }
      // Clear cached demo localStorage keys so fresh seeded data hydrates cleanly on reload
      try {
        Object.keys(localStorage).forEach((k) => {
          if (k.includes('_demo_') || k.includes(':demo:')) {
            localStorage.removeItem(k);
          }
        });
      } catch {}
      showToast({
        type: 'success',
        title: 'Demo Sandbox Reset',
        message: 'Fresh demo walkthrough data restored. Reloading portal...',
      });
      setIsResetDemoModalOpen(false);
      window.setTimeout(() => window.location.reload(), 400);
    } catch (err: any) {
      showToast({
        type: 'danger',
        title: 'Reset Failed',
        message: err?.message || 'Unable to reset demo data right now.',
      });
    } finally {
      setIsResettingDemo(false);
    }
  };
  const isOnBillingOrSupportRoute =
    location.pathname.startsWith('/settings/billing') || location.pathname.startsWith('/support');

  // Fetch active HQ platform broadcast for School Admins (strictly filtered by RLS to all schools or this school)
  useEffect(() => {
    const isAdminRole = ['SADMIN', 'PROV', 'REG', 'BUR'].includes(session.activeRole);
    if (!isAuthenticated || !isAdminRole) {
      setPlatformNotice(null);
      return;
    }
    let cancelled = false;
    supabase
      .from('platform_announcements')
      .select('id, title, body, severity')
      .eq('is_active', true)
      .order('created_at', { ascending: false })
      .limit(1)
      .then(({ data }) => {
        if (cancelled) return;
        const first = Array.isArray(data) ? data[0] : null;
        if (first) {
          const dismissed = sessionStorage.getItem(`dismissed_hq_notice_${first.id}`);
          if (!dismissed) setPlatformNotice(first);
        } else {
          setPlatformNotice(null);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [isAuthenticated, session.activeRole, activeCollegeId]);

  // Dynamic Browser Title Bar & Favicon Synchronization
  useEffect(() => {
    const logoUrl =
      schoolProfile?.faviconUrl ||
      schoolProfile?.logoUrl ||
      '/school-logo-placeholder.png';
    // Update all icon link tags in document head
    const iconLinks = document.querySelectorAll("link[rel*='icon']");
    if (iconLinks.length > 0) {
      iconLinks.forEach((link) => {
        (link as HTMLLinkElement).href = logoUrl;
      });
    } else {
      const link = document.createElement('link');
      link.rel = 'icon';
      link.type = 'image/png';
      link.href = logoUrl;
      document.head.appendChild(link);
    }

    // Set browser title bar text (100% white-labeled to the active school)
    if (schoolProfile?.institutionName) {
      document.title = `${schoolProfile.institutionName.replace(' Ltd', '')} — Official Portal`;
    }
  }, [schoolProfile?.logoUrl, schoolProfile?.institutionName]);

  const signOutRef = useRef(signOut);
  signOutRef.current = signOut;

  const { showToast } = useToast();
  useEffect(() => {
    const onSaveError = (e: Event) => {
      const detail = (e as CustomEvent<{ kind: string; message: string }>).detail;
      showToast({
        type: 'danger',
        title: 'Changes not saved',
        message: `The database rejected the last change (${detail?.message || 'unknown error'}). It will be lost on refresh.`,
      });
    };
    window.addEventListener(SAVE_ERROR_EVENT, onSaveError);
    return () => window.removeEventListener(SAVE_ERROR_EVENT, onSaveError);
  }, [showToast]);

  useEffect(() => {
    if (!isAuthenticated) return;
    const configured = Number(schoolProfile?.sessionTimeoutMins);
    const minutes = configured && configured >= 30 ? configured : 90;
    const timeoutMs = minutes * 60 * 1000;
    const ACTIVITY_KEY = 'campusone_last_activity_at';

    let lastActivityAt = Date.now();
    try {
      const saved = Number(localStorage.getItem(ACTIVITY_KEY));
      if (saved && Date.now() - saved < timeoutMs) {
        lastActivityAt = saved;
      } else {
        localStorage.setItem(ACTIVITY_KEY, String(lastActivityAt));
      }
    } catch {}

    let lastSavedAt = Date.now();
    const recordActivity = () => {
      const now = Date.now();
      lastActivityAt = now;
      if (now - lastSavedAt > 15000) {
        lastSavedAt = now;
        try {
          localStorage.setItem(ACTIVITY_KEY, String(now));
        } catch {}
      }
    };

    const interval = window.setInterval(() => {
      let latest = lastActivityAt;
      try {
        const stored = Number(localStorage.getItem(ACTIVITY_KEY));
        if (stored && stored > latest) latest = stored;
      } catch {}
      if (Date.now() - latest >= timeoutMs) {
        void signOutRef.current();
      }
    }, 30000);

    const onVisibilityChange = () => {
      if (!document.hidden) {
        let latest = lastActivityAt;
        try {
          const stored = Number(localStorage.getItem(ACTIVITY_KEY));
          if (stored && stored > latest) latest = stored;
        } catch {}
        if (Date.now() - latest >= timeoutMs) {
          void signOutRef.current();
        } else {
          recordActivity();
        }
      }
    };

    window.addEventListener('pointerdown', recordActivity, { passive: true });
    window.addEventListener('keydown', recordActivity, { passive: true });
    window.addEventListener('mousemove', recordActivity, { passive: true });
    window.addEventListener('scroll', recordActivity, { passive: true, capture: true });
    window.addEventListener('touchstart', recordActivity, { passive: true });
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener('pointerdown', recordActivity);
      window.removeEventListener('keydown', recordActivity);
      window.removeEventListener('mousemove', recordActivity);
      window.removeEventListener('scroll', recordActivity, true);
      window.removeEventListener('touchstart', recordActivity);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [isAuthenticated, schoolProfile?.sessionTimeoutMins]);

  if (!authReady) {
    return <RouteSkeleton />;
  }

  if (!isAuthenticated) {
    if (location.pathname === '/') {
      return (
        <Suspense fallback={<RouteSkeleton />}>
          <PortalHomeView />
        </Suspense>
      );
    }
    return <Navigate to="/login" replace />;
  }

  const isMaintenanceActive = Boolean(schoolProfile?.maintenanceMode);
  const canBypassMaintenance =
    session.activeRole === 'SADMIN' || session.activeRole === 'PROVOST' || isSuperAdmin;

  // Full-Screen Industry-Standard Maintenance Gate for Regular Users
  if (isMaintenanceActive && !canBypassMaintenance) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-6 font-sans text-slate-800">
        <div className="w-full max-w-lg bg-white border border-slate-200 rounded-[4px] shadow-sm overflow-hidden">
          <div className="bg-[#093322] text-white p-6 text-center space-y-2">
            {schoolProfile?.logoUrl ? (
              <img
                src={schoolProfile.logoUrl}
                alt={`${schoolProfile?.institutionName || 'School'} Logo`}
                className="w-14 h-14 mx-auto rounded-[4px] bg-white object-contain p-1 shadow-xs"
              />
            ) : (
              <div
                className="w-14 h-14 mx-auto rounded-[4px] bg-white/15 border border-white/25 flex items-center justify-center text-white text-sm font-extrabold"
              >
                {(schoolProfile?.institutionAcronym || 'SCH').slice(0, 4).toUpperCase()}
              </div>
            )}
            <h1 className="text-base font-extrabold uppercase tracking-wider">
              {schoolProfile?.institutionName?.replace(' Ltd', '') || 'Official School Portal'}
            </h1>
            <div className="inline-flex items-center gap-1.5 px-3 py-1 bg-amber-500 text-slate-950 rounded-[4px] text-[11px] font-extrabold uppercase">
              <Wrench className="w-3.5 h-3.5" />
              Scheduled Maintenance In Progress
            </div>
          </div>

          <div className="p-6 space-y-4 text-xs">
            <div className="text-center space-y-1.5">
              <h2 className="text-lg font-bold text-slate-900">
                {schoolProfile?.maintenanceTitle || 'Scheduled System Maintenance'}
              </h2>
              <p className="text-slate-600 leading-relaxed">
                {schoolProfile?.maintenanceMessage ||
                  'The school portal is currently undergoing scheduled maintenance and system upgrades. Normal access will resume shortly.'}
              </p>
            </div>

            <div className="p-3.5 bg-amber-50 border border-amber-200 rounded-[4px] flex items-center justify-between text-amber-950">
              <span className="font-semibold flex items-center gap-1.5">
                <Clock className="w-4 h-4 text-amber-700" />
                Estimated Restoration Window:
              </span>
              <span className="font-extrabold">{schoolProfile?.maintenanceEta || 'Within 2 hours'}</span>
            </div>

            {(schoolProfile?.officialPhone || schoolProfile?.officialEmail) && (
              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-[4px] space-y-1.5 text-[11px] text-slate-600">
                <span className="font-bold text-slate-900 uppercase tracking-wider text-[10px] block">
                  Need Urgent Assistance?
                </span>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  {schoolProfile?.officialPhone && (
                    <span className="flex items-center gap-1">
                      <Phone className="w-3.5 h-3.5 text-[#0F7640]" />
                      {schoolProfile.officialPhone}
                    </span>
                  )}
                  {schoolProfile?.officialEmail && (
                    <span className="flex items-center gap-1">
                      <Mail className="w-3.5 h-3.5 text-[#0F7640]" />
                      {schoolProfile.officialEmail}
                    </span>
                  )}
                </div>
              </div>
            )}

            <div className="pt-2 border-t border-slate-200 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="px-3.5 py-2 bg-[#0F7640] hover:bg-[#093322] text-white rounded-[4px] font-bold text-xs flex items-center gap-1.5 transition-colors"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Check System Status
              </button>
              <button
                type="button"
                onClick={() => void signOut()}
                className="px-3.5 py-2 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 rounded-[4px] font-semibold text-xs flex items-center gap-1.5 transition-colors"
              >
                <LogOut className="w-3.5 h-3.5" />
                Sign Out
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const hasTopBanner = isImpersonating || Boolean(hqImpersonatedBy) || isMaintenanceActive;

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col font-sans w-full max-w-full overflow-x-hidden">
      {/* ─── HQ SUPPORT IMPERSONATION BANNER ─── */}
      {Boolean(hqImpersonatedBy) && !isImpersonating && (
        <div className="fixed top-0 left-0 right-0 h-9 z-50 bg-amber-500 text-slate-950 px-3 sm:px-6 border-b border-amber-600 shadow-sm flex items-center justify-between text-xs">
          <div className="flex items-center gap-2 min-w-0">
            <ShieldAlert className="w-4 h-4 text-slate-950 shrink-0" />
            <span className="truncate">
              <strong>HQ Support Impersonation ({hqImpersonatedBy}):</strong> Signed in as{' '}
              <strong>{persona.fullName}</strong> ({session.activeRole}).
            </span>
          </div>
          <button
            type="button"
            onClick={() => void signOut()}
            className="px-2.5 py-1 bg-slate-950 text-white hover:bg-slate-800 rounded-[4px] font-bold text-xs flex items-center gap-1.5 shrink-0 transition-colors shadow-xs ml-3 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            End Support Session
          </button>
        </div>
      )}

      {/* ─── SYSTEM MAINTENANCE MODE BANNER (FOR ADMINISTRATORS) ─── */}
      {isMaintenanceActive && !isImpersonating && !hqImpersonatedBy && (
        <div className="fixed top-0 left-0 right-0 h-9 z-50 bg-amber-500 text-slate-950 px-3 sm:px-6 border-b border-amber-600 shadow-sm flex items-center justify-between text-xs">
          <div className="flex items-center gap-2 min-w-0">
            <Wrench className="w-4 h-4 text-slate-950 shrink-0" />
            <span className="truncate">
              <strong>Maintenance Mode Active:</strong> Regular users currently see the maintenance notice ({schoolProfile?.maintenanceEta || 'Within 2 hours'}). You have administrator bypass access.
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              void updateSchoolProfile({ maintenanceMode: false });
            }}
            className="px-2.5 py-1 bg-slate-950 text-white hover:bg-slate-800 rounded-[4px] font-bold text-xs flex items-center gap-1.5 shrink-0 transition-colors shadow-xs ml-3"
          >
            Restore Live Access
          </button>
        </div>
      )}

      {/* ─── ADMINISTRATIVE IMPERSONATION MODE BANNER ─── */}
      {isImpersonating && (
        <div className="fixed top-0 left-0 right-0 h-9 z-50 bg-amber-500 text-slate-950 px-3 sm:px-6 border-b border-amber-600 shadow-sm flex items-center justify-between text-xs">
          <div className="flex items-center gap-2 min-w-0">
            <ShieldAlert className="w-4 h-4 text-slate-950 shrink-0" />
            <span className="truncate">
              <strong>Administrative Impersonation Mode:</strong> Currently viewing system as{' '}
              <strong>{persona.fullName}</strong> ({persona.scopeBadge || session.activeRole}).
            </span>
          </div>
          <button
            onClick={stopImpersonating}
            className="px-2.5 py-1 bg-slate-950 text-white hover:bg-slate-800 rounded-[4px] font-bold text-xs flex items-center gap-1.5 shrink-0 transition-colors shadow-xs ml-3"
            title="Exit impersonation and return to Super Administrator account"
          >
            <LogOut className="w-3.5 h-3.5" />
            Exit Impersonation
          </button>
        </div>
      )}

      <Sidebar
        isCollapsed={isSidebarCollapsed}
        onToggleCollapse={() => setIsSidebarCollapsed(!isSidebarCollapsed)}
        isMobileOpen={isMobileOpen}
        onCloseMobile={() => setIsMobileOpen(false)}
      />
      <Topbar
        onOpenMobile={() => setIsMobileOpen(true)}
        isSidebarCollapsed={isSidebarCollapsed}
      />
      <main
        className={`flex-1 ${hasTopBanner ? 'pt-24' : 'pt-14'} w-full max-w-full overflow-x-hidden transition-all duration-200 ${
          isSidebarCollapsed ? 'pl-0 lg:pl-[68px]' : 'pl-0 lg:pl-[260px]'
        }`}
      >
        <div className="w-full max-w-[1720px] mx-auto px-3 sm:px-6 lg:px-8 py-4 sm:py-6 overflow-x-hidden">
          {platformNotice && (
            <div
              className={`mb-4 px-4 py-3 rounded-[4px] border text-xs flex items-start justify-between gap-3 ${
                platformNotice.severity === 'MAINTENANCE' || platformNotice.severity === 'BILLING'
                  ? 'bg-amber-50 border-amber-200 text-amber-950'
                  : 'bg-emerald-50/70 border-emerald-200 text-emerald-950'
              }`}
            >
              <div className="flex items-start gap-2.5 min-w-0">
                <Megaphone className="w-4 h-4 shrink-0 mt-0.5 text-[#0F7640]" />
                <div className="min-w-0">
                  <span className="font-bold block">{platformNotice.title}</span>
                  <span className="opacity-90 leading-relaxed">{platformNotice.body}</span>
                </div>
              </div>
              <button
                type="button"
                aria-label="Dismiss notice"
                onClick={() => {
                  sessionStorage.setItem(`dismissed_hq_notice_${platformNotice.id}`, '1');
                  setPlatformNotice(null);
                }}
                className="p-1 rounded-[4px] hover:bg-black/5 shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
          {schoolSubscription?.status === 'TRIAL' &&
            trialDaysLeft !== null &&
            trialDaysLeft > 0 &&
            canManageBilling && (
              <div className="mb-4 px-4 py-2.5 rounded-[4px] border border-amber-200 bg-amber-50/90 text-amber-950 text-xs flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <Clock className="w-4 h-4 text-amber-700 shrink-0" />
                  <span>
                    <strong>14-Day Free Trial:</strong>{' '}
                    {trialDaysLeft} {trialDaysLeft === 1 ? 'day' : 'days'} remaining (ends{' '}
                    {schoolSubscription.currentPeriodEnd?.slice(0, 10)}). Upgrade anytime to keep uninterrupted access.
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => navigate('/settings/billing')}
                  className="px-3 py-1 rounded-[4px] bg-slate-900 hover:bg-slate-800 text-white font-bold text-[11px] shrink-0 cursor-pointer"
                >
                  Upgrade Plan
                </button>
              </div>
            )}

          {showDemoResetBar && (
            <div className="mb-4 px-4 py-2.5 rounded-[4px] border border-emerald-200 bg-emerald-50/80 text-emerald-950 text-xs flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <RefreshCw className="w-4 h-4 text-[#0F7640] shrink-0" />
                <span>
                  <strong>Sandbox Demo Portal:</strong> Isolated walkthrough environment — changes made here never affect any real school.
                </span>
              </div>
              <button
                type="button"
                onClick={() => setIsResetDemoModalOpen(true)}
                className="px-3 py-1 rounded-[4px] bg-[#0F7640] hover:bg-[#093322] text-white font-bold text-[11px] shrink-0 cursor-pointer flex items-center gap-1.5 transition-colors"
              >
                <RefreshCw className="w-3 h-3" />
                Reset Demo Data
              </button>
            </div>
          )}

          {isSubscriptionLocked && !isOnBillingOrSupportRoute ? (
            <div className="max-w-xl mx-auto my-10 bg-white border border-slate-200 rounded-[4px] p-6 shadow-sm text-center space-y-4">
              <div className="w-12 h-12 mx-auto rounded-[4px] bg-amber-50 border border-amber-200 text-amber-700 flex items-center justify-center">
                <Clock className="w-6 h-6" />
              </div>
              <div className="space-y-1.5">
                <h2 className="text-lg font-extrabold text-slate-900">
                  {isSubscriptionSuspended
                    ? 'School Portal Subscription Paused'
                    : 'Your 14-Day Free Trial Has Ended'}
                </h2>
                <p className="text-xs text-slate-600 leading-relaxed max-w-md mx-auto">
                  {canManageBilling
                    ? 'All your school data, students, and settings are safely preserved. Activate a subscription plan in Billing to restore full portal access immediately.'
                    : 'This school portal is temporarily paused pending subscription renewal. Please contact your school administration.'}
                </p>
              </div>
              {canManageBilling && (
                <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={() => navigate('/settings/billing')}
                    className="px-4 py-2 rounded-[4px] bg-[var(--brand-primary,#0F7640)] text-white text-xs font-bold hover:opacity-95 cursor-pointer"
                  >
                    Activate Subscription Now
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate('/support')}
                    className="px-4 py-2 rounded-[4px] border border-slate-200 bg-white text-slate-700 text-xs font-bold hover:bg-slate-50 cursor-pointer"
                  >
                    Contact Support
                  </button>
                </div>
              )}
            </div>
          ) : (
            <Suspense key={location.pathname.split('/')[1] || 'dashboard'} fallback={<RouteSkeleton />}>
              <Outlet />
            </Suspense>
          )}
        </div>
      </main>
      {/* Demo Sandbox 1-Click Reset Confirmation Modal (Strictly Demo Tenant Only) */}
      {showDemoResetBar && (
        <Modal
          isOpen={isResetDemoModalOpen}
          onClose={() => !isResettingDemo && setIsResetDemoModalOpen(false)}
          title="Reset Sandbox Demo Data"
          description="Restore the demo portal back to its clean starting state."
          size="sm"
        >
          <div className="space-y-4 text-xs text-slate-600">
            <p className="leading-relaxed">
              This will clear any test records created during walkthroughs inside <strong className="text-slate-900">OneCampusOS Demo College</strong> and restore the default campuses, departments, students, receipts, hostel rooms, and inventory items.
            </p>
            <p className="p-2.5 rounded-[4px] bg-slate-50 border border-slate-200 text-[11px] text-slate-600">
              Your demo login account remains active, and no real school data on OneCampusOS is ever affected.
            </p>
            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
              <Button
                variant="secondary"
                size="sm"
                disabled={isResettingDemo}
                onClick={() => setIsResetDemoModalOpen(false)}
              >
                Cancel
              </Button>
              <Button
                size="sm"
                className="bg-[#0F7640] hover:bg-[#093322]"
                isLoading={isResettingDemo}
                leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
                onClick={() => void handleConfirmResetDemo()}
              >
                Confirm Reset
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
};
