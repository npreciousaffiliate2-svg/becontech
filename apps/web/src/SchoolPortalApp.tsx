import React, { Suspense, useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { ToastProvider } from '@campusone/ui';
import { AppProvider } from './context/AppContext.tsx';
import { AppLayout } from './components/layout/AppLayout.tsx';
import { ProtectedRoute } from './components/auth/ProtectedRoute.tsx';
import { lazyWithRetry, RouteSkeleton } from './lib/lazyChunk.tsx';

// Route-level code splitting for ultra-fast initial load across all school portals
const LoginView = lazyWithRetry(() => import('./views/LoginView.tsx').then((m) => ({ default: m.LoginView })));
const ForgotPasswordView = lazyWithRetry(() => import('./views/ForgotPasswordView.tsx').then((m) => ({ default: m.ForgotPasswordView })));
const ResetPasswordView = lazyWithRetry(() => import('./views/ResetPasswordView.tsx').then((m) => ({ default: m.ResetPasswordView })));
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
const InventoryView = lazyWithRetry(() => import('./views/InventoryView.tsx').then((m) => ({ default: m.InventoryView })));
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
const VerifyDocumentView = lazyWithRetry(() => import('./views/VerifyDocumentView.tsx').then((m) => ({ default: m.VerifyDocumentView })));

const CORE_PREFETCHERS = [
  () => import('./views/DashboardView.tsx'),
  () => import('./views/DepartmentsView.tsx'),
  () => import('./views/AdmissionsView.tsx'),
  () => import('./views/StudentsView.tsx'),
  () => import('./views/BursaryView.tsx'),
  () => import('./views/StaffView.tsx'),
  () => import('./views/AcademicsView.tsx'),
  () => import('./views/AdminView.tsx'),
  () => import('./views/AttendanceView.tsx'),
  () => import('./views/LearningView.tsx'),
  () => import('./views/TimetableView.tsx'),
  () => import('./views/CommunicationsView.tsx'),
];

const SchoolPortalApp: React.FC = () => {
  // Warm browser module cache during idle time after initial paint so sidebar clicks open instantaneously
  useEffect(() => {
    let cancelled = false;
    const warmChunks = () => {
      if (cancelled) return;
      CORE_PREFETCHERS.forEach((load, idx) => {
        window.setTimeout(() => {
          if (!cancelled) {
            load().catch(() => {});
          }
        }, idx * 120);
      });
    };

    const idleApi = window as unknown as {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };

    if (typeof idleApi.requestIdleCallback === 'function') {
      const idleId = idleApi.requestIdleCallback(warmChunks, { timeout: 2000 });
      return () => {
        cancelled = true;
        idleApi.cancelIdleCallback?.(idleId);
      };
    }

    const timerId = window.setTimeout(warmChunks, 1200);
    return () => {
      cancelled = true;
      window.clearTimeout(timerId);
    };
  }, []);

  return (
    <ToastProvider>
      <AppProvider>
        <BrowserRouter future={{ v7_relativeSplatPath: true }}>
          <Suspense fallback={<RouteSkeleton />}>
            <Routes>
              {/* Public Portal, Auth & Legal Routes */}
              <Route path="/portal" element={<PortalHomeView />} />
              <Route path="/login" element={<LoginView />} />
              <Route path="/register" element={<ApplyView />} />
              <Route path="/apply" element={<ApplyView />} />
              <Route path="/forgot-password" element={<ForgotPasswordView />} />
              <Route path="/reset-password" element={<ResetPasswordView />} />
              <Route path="/check-admission" element={<AdmissionStatusView />} />
              <Route path="/prospective-students" element={<AdmissionStatusView />} />
              <Route path="/terms" element={<TermsView />} />
              <Route path="/privacy" element={<PrivacyView />} />
              <Route path="/verify" element={<VerifyDocumentView />} />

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
                  path="/inventory"
                  element={
                    <ProtectedRoute path="/inventory" moduleName="Inventory & Asset Management">
                      <InventoryView />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/inventory/:tab"
                  element={
                    <ProtectedRoute path="/inventory" moduleName="Inventory & Asset Management">
                      <InventoryView />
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
  );
};

export default SchoolPortalApp;
