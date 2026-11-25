import React, { useEffect, useState } from 'react';
import { Undo2, X } from 'lucide-react';
import { UndoItem } from '../types';

interface UndoSnackbarProps {
  undoItem: UndoItem | null;
  onUndo: () => void;
  onDismiss: () => void;
}

export const UndoSnackbar: React.FC<UndoSnackbarProps> = ({
  undoItem,
  onUndo,
  onDismiss,
}) => {
  const [progress, setProgress] = useState(100);

  useEffect(() => {
    if (!undoItem) return;
    setProgress(100);

    const duration = 6500; // 6.5s
    const start = Date.now();

    const interval = setInterval(() => {
      const elapsed = Date.now() - start;
      const remaining = Math.max(0, 100 - (elapsed / duration) * 100);
      setProgress(remaining);
      if (remaining <= 0) {
        clearInterval(interval);
        onDismiss();
      }
    }, 50);

    return () => clearInterval(interval);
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
      {/* Visual countdown bar */}
      <div className="h-0.5 bg-zinc-800 w-full overflow-hidden">
        <div
          className="h-full bg-cyan-400 transition-all duration-75 ease-linear"
          style={{ width: `${progress}%` }}
        />
      </div>
    </div>
  );
};
