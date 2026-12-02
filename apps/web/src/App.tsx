import React, { Suspense } from 'react';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { lazyWithRetry, RouteSkeleton } from './lib/lazyChunk.tsx';

// Strictly isolated top-level surfaces so the marketing site NEVER downloads Supabase or school portal bundles
const HQPortalApp = lazyWithRetry(() => import('./hq/HQPortalApp.tsx'));
const OneCampusLandingPage = lazyWithRetry(() => import('./marketing/OneCampusLandingPage.tsx'));
const SchoolPortalApp = lazyWithRetry(() => import('./SchoolPortalApp.tsx'));

function isHQHostname(): boolean {
  if (typeof window === 'undefined') return false;
  const host = (window.location.hostname || '').toLowerCase();
  const configuredHost = String((import.meta as any).env?.VITE_HQ_HOST || '').trim().toLowerCase();
  if (configuredHost && host === configuredHost) return true;
  if (host.startsWith('hq.')) return true;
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
      <Suspense fallback={<RouteSkeleton />}>
        <SchoolPortalApp />
      </Suspense>
    </ErrorBoundary>
  );
};
