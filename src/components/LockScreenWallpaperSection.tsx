import { getTrustedNowMs, getTrustedTimeSnapshot } from '../utils/trustedTime';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { RefreshCw, Smartphone } from 'lucide-react';
import {
  buildCurrentYearHeatmap,
  canvasToPngDataUrl,
  downloadWallpaperPng,
  loadWallpaperPrefs,
  renderYearHeatmapWallpaperCanvas,
  saveWallpaperPrefs,
} from '../utils/yearHeatmapWallpaper';
import {
  applyLockScreenWallpaper,
  isIOSDevice,
  isNativeLockScreenWallpaperSupported,
} from '../utils/lockScreenWallpaperBridge';

function formatTimestamp(ms: number | null): string {
  if (!ms) return 'Never updated';
  try {
    return new Date(ms).toLocaleString(undefined, {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return 'Never updated';
  }
}

export const LockScreenWallpaperSection: React.FC = () => {
  const [prefs, setPrefs] = useState(() => {
    const saved = loadWallpaperPrefs();
    const native = window.TimeWallpaper?.getWallpaperUpdatedAt?.() || 0;
    return { ...saved, lastUpdatedAt: Math.max(saved.lastUpdatedAt || 0, native) || null };
  });
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'info' | 'err'; text: string } | null>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const nativeSupported = isNativeLockScreenWallpaperSupported();
  const isIOS = isIOSDevice();

  const summary = useMemo(() => buildCurrentYearHeatmap(), []);

  useEffect(() => {
    const canvas = previewCanvasRef.current;
    if (!canvas) return;
    const rendered = renderYearHeatmapWallpaperCanvas(summary, { width: 540, height: 1170 });
    canvas.width = rendered.width;
    canvas.height = rendered.height;
    const ctx = canvas.getContext('2d');
    if (ctx) ctx.drawImage(rendered, 0, 0);
  }, [summary]);

  const handleToggleAuto = () => {
    const next = { ...prefs, autoUpdate: !prefs.autoUpdate };
    setPrefs(next);
    saveWallpaperPrefs(next);
    if (!next.autoUpdate) window.TimeWallpaper?.configureAutoUpdate?.(false, '');
    window.dispatchEvent(new Event('time-wallpaper-data'));
    if (next.autoUpdate && !nativeSupported) {
      setFeedback({
        kind: 'info',
        text: isIOS
          ? 'Auto-Update saved. On iOS, pair with a Shortcuts Time-of-Day automation to refresh the Lock Screen.'
          : 'Auto-Update saved. Automatic lock screen updates activate inside the updated Android APK.',
      });
    } else {
      setFeedback(null);
    }
  };

  const handleApplyOrUpdate = (isManualRefresh: boolean) => {
    setBusy(true);
    setFeedback(null);
    try {
      const fresh = buildCurrentYearHeatmap();
      const canvas = renderYearHeatmapWallpaperCanvas(fresh);
      const dataUrl = canvasToPngDataUrl(canvas);

      if (nativeSupported) {
        const res = applyLockScreenWallpaper(dataUrl);
        if (res.success) {
          const next = {
            ...prefs,
            lastUpdatedAt: getTrustedNowMs(),
            lastYear: fresh.year,
            lastFingerprint: fresh.fingerprint,
          };
          setPrefs(next);
          saveWallpaperPrefs(next);
          setFeedback({
            kind: 'ok',
            text: isManualRefresh
              ? 'Lock screen wallpaper refreshed. Home screen unchanged.'
              : res.message,
          });
        } else {
          setFeedback({ kind: 'err', text: res.message });
        }
      } else {
        // Honest fallback: download PNG without claiming the OS lock screen was automatically changed
        downloadWallpaperPng(canvas, fresh.year);
        const res = applyLockScreenWallpaper(dataUrl);
        setFeedback({ kind: 'info', text: res.message });
      }
    } catch (err) {
      setFeedback({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Could not generate lock screen wallpaper.',
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="md:hidden rounded-xl border border-[var(--border-paper)] bg-paper-light/60 p-3.5 space-y-3">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="font-serif text-sm font-bold text-ink-primary flex items-center gap-1.5">
            <Smartphone className="w-4 h-4 text-ink-secondary flex-shrink-0" />
            <span>Lock Screen Wallpaper</span>
          </h3>
          <p className="text-[11px] text-ink-secondary mt-0.5 leading-snug">
            {summary.year} heatmap ({summary.dayOfYear}/{summary.totalDays} days · {summary.progressPct}%) · Lock screen only
          </p>
        </div>
        <span className="text-[10px] font-mono text-ink-muted whitespace-nowrap">
          {nativeSupported ? 'Android Native' : isIOS ? 'iOS Fallback' : 'Manual PNG'}
        </span>
      </div>

      {/* Realistic Lock Screen Preview (OS clock overlay is preview-only, never embedded in exported PNG) */}
      <div className="mx-auto w-[142px] aspect-[9/19.5] rounded-[22px] border-[3px] border-[var(--border-paper-strong)] overflow-hidden relative shadow-md bg-paper-card">
        <canvas ref={previewCanvasRef} className="w-full h-full block object-cover" />
        {/* Preview-only translucent OS clock frame */}
        <div className="pointer-events-none absolute inset-x-0 top-3 flex flex-col items-center opacity-55">
          <span className="text-[7px] font-sans font-semibold tracking-wide text-ink-secondary">
            OS CLOCK AREA
          </span>
          <span className="font-mono text-lg font-light leading-none text-ink-primary mt-0.5">
            9:41
          </span>
        </div>
        <div className="pointer-events-none absolute inset-x-0 bottom-2 flex justify-center opacity-45">
          <span className="w-10 h-1 rounded-full bg-ink-secondary" />
        </div>
      </div>

      {/* Auto-Update Toggle (OFF by default) */}
      <label className="flex items-center justify-between gap-3 rounded-lg border border-[var(--border-paper)] bg-paper-card px-3 py-2 cursor-pointer">
        <div className="min-w-0">
          <span className="block text-xs font-semibold text-ink-primary">Auto-Update</span>
          <span className="block text-[10.5px] text-ink-secondary leading-tight">
            Refresh when heatmap data changes or a new day begins
          </span>
        </div>
        <input
          type="checkbox"
          checked={prefs.autoUpdate}
          onChange={handleToggleAuto}
          className="h-4 w-4 accent-[var(--ink-primary)] flex-shrink-0"
          aria-label="Auto-update lock screen wallpaper"
        />
      </label>

      {/* Actions (Lock Screen only — no home-screen wallpaper options) */}
      <div className="grid grid-cols-1 gap-2">
        <button
          type="button"
          disabled={busy}
          onClick={() => handleApplyOrUpdate(false)}
          className="w-full rounded-lg bg-[var(--ink-primary)] px-3 py-2 text-xs font-semibold text-[var(--card-paper)] hover:opacity-90 disabled:opacity-50"
        >
          Set Lock Screen Wallpaper
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => handleApplyOrUpdate(true)}
          className="w-full rounded-lg border border-[var(--border-paper)] bg-paper-card px-3 py-2 text-xs font-semibold text-ink-primary hover:bg-paper-hover disabled:opacity-50 flex items-center justify-center gap-1.5"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${busy ? 'animate-spin' : ''}`} />
          <span>Update Wallpaper Now</span>
        </button>
      </div>

      <p className="text-[10.5px] font-mono text-ink-muted text-center">
        Last updated: {formatTimestamp(prefs.lastUpdatedAt)}
        {!getTrustedTimeSnapshot().verified && ' · Device date is unverified until TIME reconnects.'}
      </p>

      {feedback && (
        <p
          className={`rounded-lg px-2.5 py-1.5 text-[11px] leading-snug border ${
            feedback.kind === 'ok'
              ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
              : feedback.kind === 'err'
              ? 'border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300'
              : 'border-[var(--border-paper)] bg-paper-card text-ink-secondary'
          }`}
        >
          {feedback.text}
        </p>
      )}
    </section>
  );
};
