/**
 * Dynamically updates the browser tab title and favicon (<link rel="icon">,
 * shortcut icon, and apple-touch-icon) so every school portal, HQ control plane,
 * and the OneCampusOS marketing site carries its own distinct browser identity.
 */
export function applyBrowserBranding(opts: {
  title?: string | null;
  faviconUrl?: string | null;
  themeColor?: string | null;
}): void {
  if (typeof document === 'undefined') return;

  if (opts.title && opts.title.trim()) {
    document.title = opts.title.trim();
  }

  const href = (opts.faviconUrl || '').trim();
  if (href) {
    const rels = ['icon', 'shortcut icon', 'apple-touch-icon'];
    for (const rel of rels) {
      let link = document.querySelector(`link[rel="${rel}"]`) as HTMLLinkElement | null;
      if (!link) {
        link = document.createElement('link');
        link.rel = rel;
        document.head.appendChild(link);
      }
      if (href.startsWith('data:image/svg+xml') || href.endsWith('.svg')) {
        link.type = 'image/svg+xml';
      } else if (href.endsWith('.ico')) {
        link.type = 'image/x-icon';
      } else {
        link.type = 'image/png';
      }
      link.href = href;
    }
  }

  if (opts.themeColor && opts.themeColor.trim()) {
    let meta = document.querySelector('meta[name="theme-color"]') as HTMLMetaElement | null;
    if (!meta) {
      meta = document.createElement('meta');
      meta.name = 'theme-color';
      document.head.appendChild(meta);
    }
    meta.content = opts.themeColor.trim();
  }
}
