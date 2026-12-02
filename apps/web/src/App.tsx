import React, { Suspense, lazy } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { ToastProvider } from '@campusone/ui';

/**
 * Industry-standard lazy chunk loader with single-shot auto-reload recovery
 * when a new Vercel deploy invalidates previously cached hashed JS bundles.
 */
const CHUNK_RELOAD_KEY = 'onecampus_chunk_reload_at';
function triggerSafeChunkReload(): void {
  if (typeof window === 'undefined') return;
  try {
    const last = Number(sessionStorage.getItem(CHUNK_RELOAD_KEY) || '0');
    if (Date.now() - last > 15000) {
      sessionStorage.setItem(CHUNK_RELOAD_KEY, String(Date.now()));
      window.location.reload();
    }
  } catch {
    window.location.reload();
  }
}

if (typeof window !== 'undefined') {
  window.addEventListener('vite:preloadError', (event) => {
    event.preventDefault();
    triggerSafeChunkReload();
  });
}

function lazyWithRetry<T extends React.ComponentType<any>>(
  factory: () => Promise<{ default: T }>
): React.LazyExoticComponent<T> {
  return lazy(() =>
    factory().catch((err) => {
      const msg = String(err?.message || err || '');
      if (
        msg.includes('Failed to fetch dynamically imported module') ||
        msg.includes('Importing a module script failed') ||
        msg.includes('Loading chunk') ||
        msg.includes('MIME type')
      ) {
        triggerSafeChunkReload();
      }
      throw err;
    })
  );
}

const HQPortalApp = lazyWithRetry(() => import('./hq/HQPortalApp.tsx'));
const OneCampusLandingPage = lazyWithRetry(() => import('./marketing/OneCampusLandingPage.tsx'));

function isHQHostname(): boolean {
  if (typeof window === 'undefined') return false;
  const host = (window.location.hostname || '').toLowerCase();
  const configuredHost = String((import.meta as any).env?.VITE_HQ_HOST || '').trim().toLowerCase();
  if (configuredHost && host === configuredHost) return true;
  if (host.startsWith('hq.')) return true;
  // Allow ?hq=1 preview ONLY on localhost or *.vercel.app (never on custom school domains)
  if (host === 'localhost' || host === '127.0.0.1' || host.endsWith('.vercel.app')) {
    try {
      const params = new URLSearchParams(window.location.search);
      if (params.get('hq') === '1') return true;
    } catch {}
  }
  return false;
}

/**
 * Root marketing domain detection (strictly isolated from all school portals):
 * Matches onecampusos.useoneid.com, www.onecampusos.useoneid.com, onecampusos.com, www.onecampusos.com
 * unless an explicit ?school=<slug> preview param is passed.
 */
function isMarketingRootHost(): boolean {
  if (typeof window === 'undefined') return false;
  const host = (window.location.hostname || '').toLowerCase();
  const rootHosts = new Set([
    'onecampusos.useoneid.com',
    'www.onecampusos.useoneid.com',
    'onecampusos.com',
    'www.onecampusos.com',
  ]);
  const envRoot = String((import.meta as any).env?.VITE_ROOT_DOMAIN || '').trim().toLowerCase();
  if (envRoot) {
    rootHosts.add(envRoot);
    rootHosts.add(`www.${envRoot}`);
  }
  if (!rootHosts.has(host)) return false;
  try {
    const params = new URLSearchParams(window.location.search);
    if (params.get('school')) return false;
  } catch {}
  return true;
}
import { AppProvider } from './context/AppContext.tsx';
import { AppLayout } from './components/layout/AppLayout.tsx';
import { ProtectedRoute } from './components/auth/ProtectedRoute.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';

// Route-level code splitting for ultra-fast initial load across all school portals
const LoginView = lazyWithRetry(() => import('./views/LoginView.tsx').then((m) => ({ default: m.LoginView })));
const ForgotPasswordView = lazyWithRetry(() => import('./views/ForgotPasswordView.tsx').then((m) => ({ default: m.ForgotPasswordView })));
const DashboardView = lazyWithRetry(() => import('./views/DashboardView.tsx').then((m) => ({ default: m.DashboardView })));
const AdmissionsView = lazyWithRetry(() => import('./views/AdmissionsView.tsx').then((m) => ({ default: m.AdmissionsView })));
const StudentsView = lazyWithRetry(() => import('./views/StudentsView.tsx').then((m) => ({ default: m.StudentsView })));
const BursaryView = lazyWithRetry(() => import('./views/BursaryView.tsx').then((m) => ({ default: m.BursaryView })));
const AcademicsView = lazyWithRetry(() => import('./views/AcademicsView.tsx').then((m) => ({ default: m.AcademicsView })));
const AttendanceView = lazyWithRetry(() => import('./views/AttendanceView.tsx').then((m) => ({ default: m.AttendanceView })));
const ClinicalPostingsView = lazyWithRetry(() => import('./views/ClinicalPostingsView.tsx').then((m) => ({ default: m.ClinicalPostingsView })));
const LearningView = lazyWithRetry(() => import('./views/LearningView.tsx').then((m) => ({ default: m.LearningView })));
const StaffView = lazyWithRetry(() => import('./views/StaffView.tsx').then((m) => ({ default: m.StaffView })));
const HostelsView = lazyWithRetry(() => import('./views/HostelsView.tsx').then((m) => ({ default: m.HostelsView })));
const TimetableView = lazyWithRetry(() => import('./views/TimetableView.tsx').then((m) => ({ default: m.TimetableView })));
const CommunicationsView = lazyWithRetry(() => import('./views/CommunicationsView.tsx').then((m) => ({ default: m.CommunicationsView })));
const ReportsView = lazyWithRetry(() => import('./views/ReportsView.tsx').then((m) => ({ default: m.ReportsView })));
const DepartmentsView = lazyWithRetry(() => import('./views/DepartmentsView.tsx').then((m) => ({ default: m.DepartmentsView })));
const AnalyticsView = lazyWithRetry(() => import('./views/AnalyticsView.tsx').then((m) => ({ default: m.AnalyticsView })));
const AdminView = lazyWithRetry(() => import('./views/AdminView.tsx').then((m) => ({ default: m.AdminView })));
const ProfileView = lazyWithRetry(() => import('./views/ProfileView.tsx').then((m) => ({ default: m.ProfileView })));
const SupportView = lazyWithRetry(() => import('./views/SupportView.tsx').then((m) => ({ default: m.SupportView })));
const TermsView = lazyWithRetry(() => import('./views/TermsView.tsx').then((m) => ({ default: m.TermsView })));
const PrivacyView = lazyWithRetry(() => import('./views/PrivacyView.tsx').then((m) => ({ default: m.PrivacyView })));
const AdmissionStatusView = lazyWithRetry(() => import('./views/AdmissionStatusView.tsx').then((m) => ({ default: m.AdmissionStatusView })));
const PortalHomeView = lazyWithRetry(() => import('./views/PortalHomeView.tsx').then((m) => ({ default: m.PortalHomeView })));
const ApplyView = lazyWithRetry(() => import('./views/ApplyView.tsx').then((m) => ({ default: m.ApplyView })));

const RouteSkeleton: React.FC = () => (
  <div className="min-h-[60vh] p-6 font-sans">
    <div className="w-full space-y-4">
      <div className="h-10 w-64 rounded-[4px] bg-slate-200 animate-pulse" />
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="h-24 rounded-[4px] bg-slate-200 animate-pulse" />
        ))}
      </div>
      <div className="h-64 rounded-[4px] bg-slate-200 animate-pulse" />
    </div>
  </div>
);

export const App: React.FC = () => {
  if (isHQHostname()) {
    return (
      <ErrorBoundary>
        <Suspense fallback={<RouteSkeleton />}>
          <HQPortalApp />
        </Suspense>
      </ErrorBoundary>
    );
  }

  if (isMarketingRootHost()) {
    return (
      <ErrorBoundary>
        <Suspense fallback={<RouteSkeleton />}>
          <OneCampusLandingPage />
        </Suspense>
      </ErrorBoundary>
    );
  }

  return (
    <ErrorBoundary>
      <ToastProvider>
        <AppProvider>
          <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
            <Suspense fallback={<RouteSkeleton />}>
              <Routes>
            {/* Public Portal, Auth & Legal Routes */}
            <Route path="/portal" element={<PortalHomeView />} />
            <Route path="/login" element={<LoginView />} />
            <Route path="/register" element={<ApplyView />} />
            <Route path="/apply" element={<ApplyView />} />
            <Route path="/forgot-password" element={<ForgotPasswordView />} />
            <Route path="/check-admission" element={<AdmissionStatusView />} />
            <Route path="/prospective-students" element={<AdmissionStatusView />} />
            <Route path="/terms" element={<TermsView />} />
            <Route path="/privacy" element={<PrivacyView />} />

            {/* Authenticated Application Layout */}
            <Route element={<AppLayout />}>
              <Route
                path="/"
                element={
                  <ProtectedRoute path="/" moduleName="Dashboard">
                    <DashboardView />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/departments"
                element={
                  <ProtectedRoute path="/departments" moduleName="Departments & Programmes">
                    <DepartmentsView />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/departments/:tab"
                element={
                  <ProtectedRoute path="/departments" moduleName="Departments & Programmes">
                    <DepartmentsView />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/admissions"
                element={
                  <ProtectedRoute path="/admissions" moduleName="Admissions & Registration">
                    <AdmissionsView />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/admissions/:tab"
                element={
                  <ProtectedRoute path="/admissions" moduleName="Admissions & Registration">
                    <AdmissionsView />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/students"
                element={
                  <ProtectedRoute path="/students" moduleName="Student Information System">
                    <StudentsView />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/students/:tab"
                element={
                  <ProtectedRoute path="/students" moduleName="Student Information System">
                    <StudentsView />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/bursary"
                element={
                  <ProtectedRoute path="/bursary" moduleName="Fees & Bursary">
                    <BursaryView />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/bursary/:tab"
                element={
                  <ProtectedRoute path="/bursary" moduleName="Fees & Bursary">
                    <BursaryView />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/academics"
                element={
                  <ProtectedRoute path="/academics" moduleName="Academics & Examinations">
                    <AcademicsView />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/academics/:tab"
                element={
                  <ProtectedRoute path="/academics" moduleName="Academics & Examinations">
                    <AcademicsView />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/attendance"
                element={
                  <ProtectedRoute path="/attendance" moduleName="Attendance Register">
                    <AttendanceView />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/attendance/:tab"
                element={
                  <ProtectedRoute path="/attendance" moduleName="Attendance Register">
                    <AttendanceView />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/postings"
                element={
                  <ProtectedRoute path="/postings" moduleName="Clinical Postings & Rotations">
                    <ClinicalPostingsView />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/postings/:tab"
                element={
                  <ProtectedRoute path="/postings" moduleName="Clinical Postings & Rotations">
                    <ClinicalPostingsView />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/learning"
                element={
                  <ProtectedRoute path="/learning" moduleName="E-Learning & CBT">
                    <LearningView />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/learning/:tab"
                element={
                  <ProtectedRoute path="/learning" moduleName="E-Learning & CBT">
                    <LearningView />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/staff"
                element={
                  <ProtectedRoute path="/staff" moduleName="Staff & Human Resources">
                    <StaffView />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/staff/:tab"
                element={
                  <ProtectedRoute path="/staff" moduleName="Staff & Human Resources">
                    <StaffView />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/hostels"
                element={
                  <ProtectedRoute path="/hostels" moduleName="Hostel & Accommodation">
                    <HostelsView />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/hostels/:tab"
                element={
                  <ProtectedRoute path="/hostels" moduleName="Hostel & Accommodation">
                    <HostelsView />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/timetable"
                element={
                  <ProtectedRoute path="/timetable" moduleName="Timetable & Scheduling">
                    <TimetableView />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/timetable/:tab"
                element={
                  <ProtectedRoute path="/timetable" moduleName="Timetable & Scheduling">
                    <TimetableView />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/analytics"
                element={
                  <ProtectedRoute path="/analytics" moduleName="Executive Analytics">
                    <AnalyticsView />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/analytics/:tab"
                element={
                  <ProtectedRoute path="/analytics" moduleName="Executive Analytics">
                    <AnalyticsView />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/reports"
                element={
                  <ProtectedRoute path="/reports" moduleName="Reports & Regulatory Compliance">
                    <ReportsView />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/reports/:tab"
                element={
                  <ProtectedRoute path="/reports" moduleName="Reports & Regulatory Compliance">
                    <ReportsView />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/messages"
                element={
                  <ProtectedRoute path="/messages" moduleName="Communications & Notices">
                    <CommunicationsView />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/messages/:tab"
                element={
                  <ProtectedRoute path="/messages" moduleName="Communications & Notices">
                    <CommunicationsView />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/settings"
                element={
                  <ProtectedRoute path="/settings" moduleName="Settings & Platform Governance">
                    <AdminView />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/settings/:tab"
                element={
                  <ProtectedRoute path="/settings" moduleName="Settings & Platform Governance">
                    <AdminView />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/profile"
                element={
                  <ProtectedRoute path="/profile" moduleName="My Profile & Account">
                    <ProfileView />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/profile/:tab"
                element={
                  <ProtectedRoute path="/profile" moduleName="My Profile & Account">
                    <ProfileView />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/support"
                element={
                  <ProtectedRoute path="/support" moduleName="Help Desk & Support">
                    <SupportView />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/support/:tab"
                element={
                  <ProtectedRoute path="/support" moduleName="Help Desk & Support">
                    <SupportView />
                  </ProtectedRoute>
                }
              />
              <Route path="/admin" element={<Navigate to="/settings" replace />} />
              <Route path="/admin/:tab" element={<Navigate to="/settings" replace />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Route>
              </Routes>
            </Suspense>
          </BrowserRouter>
        </AppProvider>
      </ToastProvider>
    </ErrorBoundary>
  );
};
