import React, { useEffect, useState } from 'react';
import { Undo2, X } from 'lucide-react';
import { UndoItem } from '../types';

interface UndoSnackbarProps {
  undoItem: UndoItem | null;
  onUndo: () => void;
  onDismiss: () => void;
}

const DURATION_MS = 6500;

export const UndoSnackbar: React.FC<UndoSnackbarProps> = React.memo(({
  undoItem,
  onUndo,
  onDismiss,
}) => {
  const [barStarted, setBarStarted] = useState(false);

  useEffect(() => {
    if (!undoItem) {
      setBarStarted(false);
      return;
    }

    // Trigger GPU-composited scaleX countdown transition on next frame (0 React re-renders while visible!)
    setBarStarted(false);
    const rafId = window.requestAnimationFrame(() => setBarStarted(true));
    const timer = window.setTimeout(onDismiss, DURATION_MS);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(timer);
    };
  }, [undoItem, onDismiss]);

  if (!undoItem) return null;

  return (
    <div
      className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 flex flex-col overflow-hidden rounded-xl bg-ink-primary dark:bg-zinc-900 text-white shadow-2xl border border-zinc-700/60 transition-all duration-300 animate-in fade-in slide-in-from-bottom-5 min-w-[320px] max-w-md"
      role="status"
      aria-live="polite"
    >
      <div className="flex items-center justify-between gap-4 px-4 py-3">
        <div className="flex items-center gap-2 text-sm font-medium">
          <span className="text-zinc-300 truncate max-w-[220px]">
            {undoItem.description}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onUndo}
            className="flex items-center gap-1.5 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-cyan-300 hover:text-cyan-200 bg-cyan-950/60 hover:bg-cyan-900/80 rounded-lg border border-cyan-500/30 transition-colors shadow-sm focus:outline-none focus:ring-2 focus:ring-cyan-400"
          >
            <Undo2 className="w-3.5 h-3.5" />
            Undo
          </button>
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Dismiss snackbar"
            className="p-1 text-zinc-400 hover:text-zinc-200 rounded-md transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>
      {/* GPU-composited countdown bar */}
      <div className="h-0.5 bg-zinc-800 w-full overflow-hidden">
        <div
          key={undoItem.id}
          className="h-full w-full bg-cyan-400 origin-left ease-linear"
          style={{
            transform: barStarted ? 'scaleX(0)' : 'scaleX(1)',
            transitionProperty: 'transform',
            transitionDuration: barStarted ? `${DURATION_MS}ms` : '0ms',
          }}
        />
      </div>
    </div>
  );
});
