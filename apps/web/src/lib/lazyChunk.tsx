import React, { lazy } from 'react';

const CHUNK_RELOAD_KEY = 'onecampus_chunk_reload_at';

export function triggerSafeChunkReload(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const last = Number(sessionStorage.getItem(CHUNK_RELOAD_KEY) || '0');
    if (Date.now() - last > 8000) {
      sessionStorage.setItem(CHUNK_RELOAD_KEY, String(Date.now()));
      window.location.reload();
      return true;
    }
    return false;
  } catch {
    window.location.reload();
    return true;
  }
}

if (typeof window !== 'undefined') {
  // Do NOT call event.preventDefault() here — in Vite 5 that causes import() to resolve with `undefined`
  // instead of rejecting, triggering "Cannot read properties of undefined (reading '<ViewName>')".
  window.addEventListener('vite:preloadError', () => {
    triggerSafeChunkReload();
  });
}

function isStaleChunkError(err: unknown): boolean {
  const msg = String((err as any)?.message || err || '');
  return (
    msg.includes('Failed to fetch dynamically imported module') ||
    msg.includes('Importing a module script failed') ||
    msg.includes('Loading chunk') ||
    msg.includes('MIME type') ||
    msg.includes('Cannot read properties of undefined') ||
    msg.includes('Chunk module resolved empty')
  );
}

export function lazyWithRetry<T extends React.ComponentType<any>>(
  factory: () => Promise<{ default: T }>
): React.LazyExoticComponent<T> {
  return lazy(() =>
    factory()
      .then((mod) => {
        if (!mod || !mod.default) {
          throw new Error('Chunk module resolved empty');
        }
        return mod;
      })
      .catch((err) => {
        if (isStaleChunkError(err)) {
          const reloaded = triggerSafeChunkReload();
          if (reloaded) {
            // Keep Suspense skeleton visible while browser reloads instead of flashing ErrorBoundary
            return new Promise<{ default: T }>(() => {});
          }
        }
        throw err;
      })
  );
}

export const RouteSkeleton: React.FC = () => (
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
