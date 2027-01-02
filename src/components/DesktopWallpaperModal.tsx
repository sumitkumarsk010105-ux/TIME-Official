import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Download, Minus, Monitor, Plus, RefreshCw, RotateCcw, Undo2, X } from 'lucide-react';
import {
  ALIGNMENT_OPTIONS,
  DEFAULT_DESKTOP_WALLPAPER_CONFIG,
  buildCurrentDesktopSnapshot,
  buildDesktopWallpaperFingerprint,
  clampMargin,
  clampSizePct,
  downloadDesktopWallpaperPng,
  renderDesktopHeatmapCanvas,
  type DesktopWallpaperConfig,
  type DisplayMetrics,
} from '../utils/windowsDesktopWallpaper';
import { getTrustedTimeSnapshot } from '../utils/trustedTime';
import { useBackLayer } from '../utils/backNavigation';

function formatTime(ms: number | null): string {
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

export const DesktopWallpaperModal: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const bridge = window.timeDesktop?.wallpaper;
  useBackLayer(true, onClose);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const previewRef = useRef<HTMLCanvasElement>(null);

  const [config, setConfig] = useState<DesktopWallpaperConfig>(DEFAULT_DESKTOP_WALLPAPER_CONFIG);
  const [display, setDisplay] = useState<DisplayMetrics>({
    width: window.screen.width || 1366,
    height: window.screen.height || 768,
    scaleFactor: window.devicePixelRatio || 1,
    workArea: { x: 0, y: 0, width: window.screen.availWidth || 1366, height: window.screen.availHeight || 728 },
  });
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'info' | 'err'; text: string } | null>(null);

  const data = useMemo(() => buildCurrentDesktopSnapshot(), []);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    dialog.showModal();
    return () => {
      if (dialog.open) dialog.close();
    };
  }, []);

  useEffect(() => {
    if (!bridge) return;
    let mounted = true;
    bridge
      .getState()
      .then((res) => {
        if (!mounted) return;
        setConfig(res.config);
        setDisplay(res.display);
      })
      .catch(() => {});
    const off = bridge.onConfigChanged((next) => {
      if (mounted) setConfig(next);
    });
    return () => {
      mounted = false;
      off();
    };
  }, [bridge]);

  useEffect(() => {
    const canvas = previewRef.current;
    if (!canvas) return;
    const dpr = Math.min(2, Math.max(1, window.devicePixelRatio || 1));
    const targetW = Math.round(Math.max(600, canvas.clientWidth || 620) * dpr);
    const rendered = renderDesktopHeatmapCanvas(data.snapshot, config, display, targetW);
    canvas.width = rendered.width;
    canvas.height = rendered.height;
    canvas.getContext('2d')?.drawImage(rendered, 0, 0);
  }, [data.snapshot, config, display]);

  const updateLocalAndSave = async (partial: Partial<DesktopWallpaperConfig>) => {
    const next = { ...config, ...partial };
    setConfig(next);
    if (bridge) {
      const saved = await bridge.saveConfig(partial).catch(() => next);
      setConfig(saved);
    }
  };

  const handleApply = async (refreshOnly = false) => {
    setBusy(true);
    setFeedback(null);
    try {
      const fresh = buildCurrentDesktopSnapshot();
      const canvas = renderDesktopHeatmapCanvas(fresh.snapshot, config, display);
      const pngDataUrl = canvas.toDataURL('image/png');
      const fp = buildDesktopWallpaperFingerprint(fresh.summary, config, display);

      if (!bridge) {
        downloadDesktopWallpaperPng(canvas, fresh.summary.year);
        setFeedback({ kind: 'info', text: 'Desktop bridge unavailable. Downloaded PNG fallback.' });
        return;
      }

      const res = await bridge.applyWallpaper({
        pngDataUrl,
        fingerprint: fp,
        year: fresh.summary.year,
        snapshot: fresh.snapshot,
        config,
      });

      if (res.config) setConfig(res.config);
      setFeedback({
        kind: res.success ? 'ok' : 'err',
        text: res.success
          ? refreshOnly
            ? 'Desktop wallpaper refreshed.'
            : res.message
          : res.message,
      });
    } catch (err) {
      setFeedback({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Failed to apply desktop wallpaper.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleDownload = () => {
    const fresh = buildCurrentDesktopSnapshot();
    const canvas = renderDesktopHeatmapCanvas(fresh.snapshot, config, display);
    downloadDesktopWallpaperPng(canvas, fresh.summary.year);
    setFeedback({ kind: 'info', text: 'Saved PNG wallpaper to your Downloads folder.' });
  };

  const handleRestore = async () => {
    if (!bridge) return;
    setBusy(true);
    setFeedback(null);
    try {
      const res = await bridge.restorePrevious();
      if (res.config) setConfig(res.config);
      setFeedback({ kind: res.success ? 'ok' : 'err', text: res.message });
    } finally {
      setBusy(false);
    }
  };

  const handleReset = () => {
    void updateLocalAndSave({
      sizePct: DEFAULT_DESKTOP_WALLPAPER_CONFIG.sizePct,
      alignment: DEFAULT_DESKTOP_WALLPAPER_CONFIG.alignment,
      marginX: DEFAULT_DESKTOP_WALLPAPER_CONFIG.marginX,
      marginY: DEFAULT_DESKTOP_WALLPAPER_CONFIG.marginY,
    });
    setFeedback(null);
  };

  return createPortal(
    <dialog
      ref={dialogRef}
      aria-label="Desktop Wallpaper"
      onCancel={onClose}
      className="m-auto w-[92vw] max-w-2xl max-h-[92vh] overflow-y-auto rounded-2xl border border-[var(--border-paper)] bg-paper-card p-5 text-ink-primary shadow-2xl backdrop:bg-black/55"
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-3 pb-3 border-b border-[var(--border-paper-inner)]">
        <div>
          <h3 className="font-serif text-base font-bold text-ink-primary flex items-center gap-2">
            <Monitor className="w-4 h-4 text-[var(--gold-ink)]" />
            <span>Desktop Wallpaper</span>
          </h3>
          <p className="text-[11px] text-ink-secondary mt-0.5">
            {data.summary.year} yearly heatmap ({data.summary.dayOfYear}/{data.summary.totalDays} days ·{' '}
            {data.summary.progressPct}%) · {display.width}×{display.height} @ {Math.round(display.scaleFactor * 100)}%
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="p-1.5 rounded-lg hover:bg-paper-hover text-ink-secondary"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Live Preview */}
      <div className="mt-4 rounded-xl bg-black border border-[var(--border-paper)] p-2">
        <canvas ref={previewRef} className="block w-full h-auto rounded-lg" />
      </div>

      {/* Controls Grid */}
      <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Size + Margins */}
        <div className="space-y-3 rounded-xl border border-[var(--border-paper)] bg-paper-inset p-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-ink-primary">Heatmap Size</span>
            <span className="font-mono text-xs font-bold text-ink-primary">{config.sizePct}%</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void updateLocalAndSave({ sizePct: clampSizePct(config.sizePct - 5) })}
              className="p-1.5 rounded-lg border border-[var(--border-paper)] bg-paper-card hover:bg-paper-hover text-ink-primary"
              aria-label="Decrease size"
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
            <input
              type="range"
              min={30}
              max={100}
              step={5}
              value={config.sizePct}
              onChange={(e) => setConfig((c) => ({ ...c, sizePct: clampSizePct(Number(e.target.value)) }))}
              onMouseUp={(e) => void updateLocalAndSave({ sizePct: clampSizePct(Number((e.target as HTMLInputElement).value)) })}
              onKeyUp={(e) => void updateLocalAndSave({ sizePct: clampSizePct(Number((e.target as HTMLInputElement).value)) })}
              className="flex-1 accent-[var(--ink-primary)]"
              aria-label="Heatmap size percentage"
            />
            <button
              type="button"
              onClick={() => void updateLocalAndSave({ sizePct: clampSizePct(config.sizePct + 5) })}
              className="p-1.5 rounded-lg border border-[var(--border-paper)] bg-paper-card hover:bg-paper-hover text-ink-primary"
              aria-label="Increase size"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2 pt-1">
            <label className="text-[11px] text-ink-secondary space-y-1 block">
              <span>Horizontal Margin (px)</span>
              <input
                type="number"
                min={0}
                max={400}
                step={8}
                value={config.marginX}
                onChange={(e) => setConfig((c) => ({ ...c, marginX: clampMargin(Number(e.target.value)) }))}
                onBlur={() => void updateLocalAndSave({ marginX: clampMargin(config.marginX) })}
                className="w-full rounded-lg border border-[var(--border-paper)] bg-paper-card px-2 py-1 text-xs font-mono text-ink-primary"
              />
            </label>
            <label className="text-[11px] text-ink-secondary space-y-1 block">
              <span>Vertical Margin (px)</span>
              <input
                type="number"
                min={0}
                max={400}
                step={8}
                value={config.marginY}
                onChange={(e) => setConfig((c) => ({ ...c, marginY: clampMargin(Number(e.target.value)) }))}
                onBlur={() => void updateLocalAndSave({ marginY: clampMargin(config.marginY) })}
                className="w-full rounded-lg border border-[var(--border-paper)] bg-paper-card px-2 py-1 text-xs font-mono text-ink-primary"
              />
            </label>
          </div>

          <button
            type="button"
            onClick={handleReset}
            className="w-full rounded-lg border border-[var(--border-paper)] bg-paper-card px-2.5 py-1.5 text-[11px] font-medium text-ink-secondary hover:bg-paper-hover flex items-center justify-center gap-1.5"
          >
            <RotateCcw className="w-3 h-3" />
            <span>Reset to Default (65%, Center)</span>
          </button>
        </div>

        {/* 3x3 Alignment + Toggles */}
        <div className="space-y-3 rounded-xl border border-[var(--border-paper)] bg-paper-inset p-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-ink-primary">Screen Alignment</span>
            <span className="text-[11px] text-ink-secondary">
              {ALIGNMENT_OPTIONS.find((a) => a.id === config.alignment)?.label}
            </span>
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            {ALIGNMENT_OPTIONS.map((opt) => {
              const active = config.alignment === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => void updateLocalAndSave({ alignment: opt.id })}
                  title={opt.label}
                  className={`h-8 rounded-lg border text-[10px] font-medium transition-colors ${
                    active
                      ? 'bg-[var(--ink-primary)] text-[var(--card-paper)] border-[var(--ink-primary)]'
                      : 'bg-paper-card text-ink-secondary border-[var(--border-paper)] hover:bg-paper-hover'
                  }`}
                >
                  {opt.label.replace('Center ', 'C-').replace('Top ', 'T-').replace('Bottom ', 'B-')}
                </button>
              );
            })}
          </div>

          <label className="flex items-center justify-between gap-2 pt-1 cursor-pointer">
            <div className="min-w-0">
              <span className="block text-xs font-medium text-ink-primary">Auto-update Wallpaper</span>
              <span className="block text-[10px] text-ink-secondary">Keeps TIME in system tray when closed</span>
            </div>
            <input
              type="checkbox"
              checked={config.autoUpdate}
              onChange={(e) => void updateLocalAndSave({ autoUpdate: e.target.checked })}
              className="h-4 w-4 accent-[var(--ink-primary)] flex-shrink-0"
            />
          </label>

          <label className="flex items-center justify-between gap-2 cursor-pointer">
            <div className="min-w-0">
              <span className="block text-xs font-medium text-ink-primary">Start with Windows</span>
              <span className="block text-[10px] text-ink-secondary">Optional background launch on login</span>
            </div>
            <input
              type="checkbox"
              checked={config.startWithWindows}
              onChange={(e) => void updateLocalAndSave({ startWithWindows: e.target.checked })}
              className="h-4 w-4 accent-[var(--ink-primary)] flex-shrink-0"
            />
          </label>
        </div>
      </div>

      {/* Action Buttons */}
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={busy}
          onClick={() => void handleApply(false)}
          className="flex-1 min-w-[160px] rounded-xl bg-[var(--ink-primary)] px-3 py-2 text-xs font-semibold text-[var(--card-paper)] hover:opacity-90 disabled:opacity-50"
        >
          Set Desktop Wallpaper
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => void handleApply(true)}
          className="rounded-xl border border-[var(--border-paper)] bg-paper-card px-3 py-2 text-xs font-semibold text-ink-primary hover:bg-paper-hover disabled:opacity-50 flex items-center gap-1.5"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${busy ? 'animate-spin' : ''}`} />
          <span>Update Now</span>
        </button>
        <button
          type="button"
          onClick={handleDownload}
          className="rounded-xl border border-[var(--border-paper)] bg-paper-card px-3 py-2 text-xs font-semibold text-ink-primary hover:bg-paper-hover flex items-center gap-1.5"
        >
          <Download className="w-3.5 h-3.5" />
          <span>PNG</span>
        </button>
        <button
          type="button"
          disabled={busy || !config.hasPreviousWallpaper}
          onClick={() => void handleRestore()}
          className="rounded-xl border border-[var(--border-paper)] bg-paper-card px-3 py-2 text-xs font-semibold text-ink-primary hover:bg-paper-hover disabled:opacity-40 flex items-center gap-1.5"
          title="Restore previous Windows desktop wallpaper"
        >
          <Undo2 className="w-3.5 h-3.5" />
          <span>Restore</span>
        </button>
      </div>

      <p className="mt-3 text-[10.5px] font-mono text-ink-muted text-center">
        Last updated: {formatTime(config.lastUpdatedAt)}
        {!getTrustedTimeSnapshot().verified && ' · Device date unverified until TIME reconnects.'}
      </p>

      {feedback && (
        <p
          className={`mt-2 rounded-xl px-3 py-2 text-xs border ${
            feedback.kind === 'ok'
              ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
              : feedback.kind === 'err'
              ? 'border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300'
              : 'border-[var(--border-paper)] bg-paper-inset text-ink-secondary'
          }`}
        >
          {feedback.text}
        </p>
      )}
    </dialog>,
    document.body
  );
};
