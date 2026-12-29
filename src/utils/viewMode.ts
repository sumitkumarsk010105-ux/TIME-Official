export type ViewMode = 'mobile' | 'desktop';

export const VIEW_MODE_STORAGE_KEY = 'time_view_mode';

export const MOBILE_VIEWPORT_CONTENT =
  'width=device-width, initial-scale=1.0, viewport-fit=cover';

export const DESKTOP_VIEWPORT_CONTENT =
  'width=1280, initial-scale=0.35, minimum-scale=0.25, maximum-scale=3.0, user-scalable=yes, viewport-fit=cover';

export function getViewMode(): ViewMode {
  if (typeof window === 'undefined') return 'mobile';
  try {
    return localStorage.getItem(VIEW_MODE_STORAGE_KEY) === 'desktop' ? 'desktop' : 'mobile';
  } catch {
    return 'mobile';
  }
}

export function applyViewMode(mode: ViewMode): void {
  if (typeof document === 'undefined') return;
  let meta = document.querySelector('meta[name="viewport"]') as HTMLMetaElement | null;
  if (!meta) {
    meta = document.createElement('meta');
    meta.name = 'viewport';
    document.head.appendChild(meta);
  }
  meta.content = mode === 'desktop' ? DESKTOP_VIEWPORT_CONTENT : MOBILE_VIEWPORT_CONTENT;
  try {
    localStorage.setItem(VIEW_MODE_STORAGE_KEY, mode);
  } catch {
    // ignore
  }
}

export function toggleViewMode(): ViewMode {
  const next: ViewMode = getViewMode() === 'desktop' ? 'mobile' : 'desktop';
  applyViewMode(next);
  return next;
}
