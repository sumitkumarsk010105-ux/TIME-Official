export interface WallpaperApplyResult {
  success: boolean;
  mode: 'android-native' | 'ios-download' | 'web-download' | 'unsupported';
  message: string;
}

interface NativeTimeWallpaper {
  configureAutoUpdate?: (enabled: boolean, schedule: string) => boolean;
  getWallpaperUpdatedAt?: () => number;
  getTrustedEpoch?: () => number;
  requestTrustedEpoch?: () => void;
  isSupported?: () => boolean;
  setLockScreenWallpaper?: (base64Png: string) => string;
  setAutomaticLockScreenWallpaper?: (base64Png: string) => boolean;
}

declare global {
  interface Window {
    TimeWallpaper?: NativeTimeWallpaper;
  }
}

export function isNativeLockScreenWallpaperSupported(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return Boolean(window.TimeWallpaper?.isSupported?.());
  } catch {
    return false;
  }
}

export function applyAutomaticWallpaper(dataUrl: string): boolean {
  // Older APKs expose only the manual setter. Never call it while hidden or unfocused.
  if (document.visibilityState !== 'visible' || !document.hasFocus()) return false;
  const native = window.TimeWallpaper;
  if (native?.setAutomaticLockScreenWallpaper) {
    return native.setAutomaticLockScreenWallpaper(dataUrl.slice(dataUrl.indexOf(',') + 1));
  }
  return applyLockScreenWallpaper(dataUrl).success;
}

export function isIOSDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

/**
 * Applies the rendered PNG strictly to the LOCK SCREEN (FLAG_LOCK on Android).
 * Never touches the home-screen wallpaper and never simulates success when
 * native capabilities are unavailable.
 */
export function applyLockScreenWallpaper(dataUrl: string): WallpaperApplyResult {
  if (isNativeLockScreenWallpaperSupported() && window.TimeWallpaper?.setLockScreenWallpaper) {
    try {
      const base64 = dataUrl.includes(',') ? dataUrl.split(',')[1] : dataUrl;
      const rawRes = window.TimeWallpaper.setLockScreenWallpaper(base64);
      const parsed = JSON.parse(rawRes) as { ok?: boolean; error?: string };
      if (parsed.ok) {
        return {
          success: true,
          mode: 'android-native',
          message: 'Lock screen wallpaper updated. Home screen unchanged.',
        };
      }
      return {
        success: false,
        mode: 'unsupported',
        message: parsed.error || 'Android could not update the lock screen wallpaper.',
      };
    } catch (err) {
      return {
        success: false,
        mode: 'unsupported',
        message: err instanceof Error ? err.message : 'Native wallpaper update failed.',
      };
    }
  }

  if (isIOSDevice()) {
    return {
      success: false,
      mode: 'ios-download',
      message: 'Direct auto-update requires iOS Shortcuts. PNG downloaded — set it as Lock Screen wallpaper (or automate with Shortcuts).',
    };
  }

  return {
    success: false,
    mode: 'web-download',
    message: 'Automatic lock screen updates require the Android APK bridge. PNG downloaded for manual Lock Screen setup.',
  };
}
