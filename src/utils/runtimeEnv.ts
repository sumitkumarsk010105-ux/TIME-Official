/**
 * Detects whether TIME is running against the local desktop Vite server (127.0.0.1 / localhost)
 * vs a static public browser deployment (e.g. Vercel).
 */
export function isLocalDesktopRuntime(): boolean {
  if (import.meta.env.VITE_PUBLIC_WEB === 'true') return false;
  if (typeof window === 'undefined') return false;
  const host = window.location.hostname.toLowerCase();
  return host === '127.0.0.1' || host === 'localhost';
}
