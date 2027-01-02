import { getTrustedNowMs, getTrustedTimeSnapshot } from '../utils/trustedTime';
import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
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
import { useBackLayer } from '../utils/backNavigation';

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

export const LockScreenWallpaperSection: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const dialogRef = useRef<HTMLDialogElement>(null);
  useBackLayer(true, onClose);
  useEffect(() => {
    const dialog = dialogRef.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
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

  const [summary, setSummary] = useState(() => buildCurrentYearHeatmap());

  useEffect(() => {
    const canvas = previewCanvasRef.current;
    if (!canvas) return;
    const rendered = renderYearHeatmapWallpaperCanvas(summary);
    canvas.width = rendered.width;
    canvas.height = rendered.height;
    canvas.getContext('2d')?.drawImage(rendered, 0, 0);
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
      setSummary(fresh);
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

  return createPortal(
    <dialog ref={dialogRef} aria-label="Lock Screen Wallpaper" onCancel={onClose}
      className="md:hidden m-auto w-[92vw] max-w-sm max-h-[92dvh] overflow-y-auto overscroll-contain rounded-xl bg-paper-card text-ink-primary p-4 space-y-3 backdrop:bg-black/50">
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
        <button type="button" onClick={onClose} className="text-xs text-ink-secondary p-2">Close</button>
      </div>

      <canvas ref={previewCanvasRef} className="block mx-auto w-auto max-w-full h-auto max-h-[43dvh] rounded-xl bg-black" />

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
    </dialog>,
    document.body
  );
};
