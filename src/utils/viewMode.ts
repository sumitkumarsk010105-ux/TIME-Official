export type ViewMode = 'mobile' | 'desktop';

export const VIEW_MODE_STORAGE_KEY = 'time_view_mode';

export const MOBILE_VIEWPORT_CONTENT =
  'width=device-width, initial-scale=1.0, viewport-fit=cover';

export const DESKTOP_VIEWPORT_CONTENT =
  'width=1280, initial-scale=0.35, minimum-scale=0.25, maximum-scale=3.0, user-scalable=yes, viewport-fit=cover';

let desktopResizeAttached = false;

export function getViewMode(): ViewMode {
  if (typeof window === 'undefined') return 'mobile';
  try {
    return localStorage.getItem(VIEW_MODE_STORAGE_KEY) === 'desktop' ? 'desktop' : 'mobile';
  } catch {
    return 'mobile';
  }
}

function updateDesktopZoom(): void {
  if (typeof document === 'undefined' || typeof window === 'undefined') return;
  const html = document.documentElement;
  if (html.getAttribute('data-view-mode') !== 'desktop') {
    html.style.removeProperty('--desktop-zoom');
    return;
  }
  const vw = window.screen?.availWidth || window.innerWidth || 1280;
  const ratio = vw < 1280 ? Math.max(0.28, Math.min(1, vw / 1280)) : 1;
  html.style.setProperty('--desktop-zoom', String(Number(ratio.toFixed(4))));
}

function ensureResizeListener(): void {
  if (desktopResizeAttached || typeof window === 'undefined') return;
  desktopResizeAttached = true;
  window.addEventListener('resize', updateDesktopZoom);
  window.addEventListener('orientationchange', updateDesktopZoom);
}

export function applyViewMode(mode: ViewMode): void {
  if (typeof document === 'undefined') return;
  const html = document.documentElement;
  let meta = document.querySelector('meta[name="viewport"]') as HTMLMetaElement | null;
  if (!meta) {
    meta = document.createElement('meta');
    meta.name = 'viewport';
    document.head.appendChild(meta);
  }

  if (mode === 'desktop') {
    html.setAttribute('data-view-mode', 'desktop');
    meta.content = DESKTOP_VIEWPORT_CONTENT;
    updateDesktopZoom();
    ensureResizeListener();
  } else {
    html.removeAttribute('data-view-mode');
    html.style.removeProperty('--desktop-zoom');
    meta.content = MOBILE_VIEWPORT_CONTENT;
  }

  try {
    localStorage.setItem(VIEW_MODE_STORAGE_KEY, mode);
  } catch {
    // ignore
  }
}

export function initViewMode(): void {
  const mode = getViewMode();
  if (mode === 'desktop') {
    applyViewMode('desktop');
  }
}

export function toggleViewMode(): ViewMode {
  const next: ViewMode = getViewMode() === 'desktop' ? 'mobile' : 'desktop';
  applyViewMode(next);
  return next;
}
