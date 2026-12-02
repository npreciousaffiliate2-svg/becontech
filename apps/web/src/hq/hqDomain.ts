/**
 * Dynamically resolves the active OneCampusOS root domain:
 * 1. Explicit VITE_ROOT_DOMAIN env var if configured in Vercel
 * 2. Current HQ hostname stripped of "hq." (e.g. hq.onecampusos.useoneid.com -> onecampusos.useoneid.com,
 *    or hq.onecampusos.com -> onecampusos.com when you transition later)
 * 3. Falls back to onecampusos.useoneid.com
 */
export function getRootDomain(): string {
  const envRoot = String((import.meta as any).env?.VITE_ROOT_DOMAIN || '')
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/\/.*$/, '');
  if (envRoot) return envRoot;

  if (typeof window !== 'undefined') {
    const host = (window.location.hostname || '').toLowerCase();
    if (host.startsWith('hq.') && host.length > 3) {
      return host.slice(3);
    }
    if (host && host !== 'localhost' && host !== '127.0.0.1' && !host.endsWith('.vercel.app')) {
      return host;
    }
  }
  return 'onecampusos.useoneid.com';
}

export function formatSubdomain(subdomain: string): string {
  return `${subdomain}.${getRootDomain()}`;
}
