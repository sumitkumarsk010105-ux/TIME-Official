import React, { useEffect, useRef, useState } from 'react';
import { Undo2, X } from 'lucide-react';
import { UndoItem } from '../types';

interface UndoSnackbarProps {
  undoItem: UndoItem | null;
  onUndo: () => void;
  onDismiss: () => void;
}

const DURATION_MS = 6500;
const HEADER_GAP_PX = 6;

function formatCompactDescription(text: string): string {
  // Shorten verbose prefixes like `Activity "Reading" deleted` -> `"Reading" deleted` on mobile only.
  return text.replace(/^(Activity|Habit)\s+(?=[\u201C"'])/, '');
}

function measureHeaderOffset(): number {
  if (typeof document === 'undefined') return 56;
  const header = document.querySelector('header');
  if (!header) return 12;
  const bottom = header.getBoundingClientRect().bottom;
  return Math.max(8, Math.round(bottom) + HEADER_GAP_PX);
}

export const UndoSnackbar: React.FC<UndoSnackbarProps> = React.memo(({
  undoItem,
  onUndo,
  onDismiss,
}) => {
  const [barStarted, setBarStarted] = useState(false);
  const [topOffset, setTopOffset] = useState<number | null>(null);
  const onDismissRef = useRef(onDismiss);
  onDismissRef.current = onDismiss;

  useEffect(() => {
    if (!undoItem) {
      setBarStarted(false);
      setTopOffset(null);
      return;
    }

    const updateTop = () => setTopOffset(measureHeaderOffset());
    updateTop();
    window.addEventListener('resize', updateTop, { passive: true });
    window.addEventListener('scroll', updateTop, { passive: true });

    // Trigger GPU-composited scaleX countdown transition on next frame (0 React re-renders while visible!)
    setBarStarted(false);
    const rafId = window.requestAnimationFrame(() => setBarStarted(true));
    const timer = window.setTimeout(() => onDismissRef.current(), DURATION_MS);

    return () => {
      window.removeEventListener('resize', updateTop);
      window.removeEventListener('scroll', updateTop);
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(timer);
    };
  }, [undoItem]);

  if (!undoItem) return null;

  const compactDescription = formatCompactDescription(undoItem.description);

  return (
    <div
      className="fixed top-14 sm:top-16 xl:top-14 left-1/2 -translate-x-1/2 z-50 flex flex-col w-fit max-w-[calc(100vw-24px)] sm:min-w-[320px] sm:max-w-md rounded-full sm:rounded-xl sm:overflow-hidden bg-paper-card text-ink-primary shadow-md sm:shadow-2xl border border-[var(--border-paper)] transition-all duration-200 animate-in fade-in slide-in-from-top-3"
      style={topOffset !== null ? { top: `${topOffset}px` } : undefined}
      role="status"
      aria-live="polite"
      aria-atomic="true"
    >
      <div className="flex items-center justify-between gap-2 sm:gap-4 h-8 sm:h-auto px-2.5 sm:px-4 sm:py-3 min-w-0">
        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
          <span
            title={undoItem.description}
            className="sm:hidden text-[11px] leading-none font-medium text-ink-primary truncate max-w-[44vw]"
          >
            {compactDescription}
          </span>
          <span
            title={undoItem.description}
            className="hidden sm:inline text-sm font-medium text-ink-primary truncate max-w-[220px]"
          >
            {undoItem.description}
          </span>
        </div>
        <div className="flex items-center gap-1.5 sm:gap-2 flex-shrink-0">
          <button
            type="button"
            onClick={onUndo}
            aria-label={`Undo: ${undoItem.description}`}
            className="relative flex items-center gap-1 sm:gap-1.5 px-2 sm:px-3 py-1 text-[11px] sm:text-xs leading-none font-semibold sm:uppercase sm:tracking-wider text-[var(--category-sleep-ink)] bg-paper-inset hover:bg-paper-hover rounded-full sm:rounded-lg border border-[var(--border-paper)] transition-colors sm:shadow-sm whitespace-nowrap focus:outline-none focus:ring-2 focus:ring-cyan-400 after:content-[''] after:absolute after:-inset-y-2 after:-inset-x-1.5 sm:after:hidden"
          >
            <Undo2 className="w-3 h-3 sm:w-3.5 sm:h-3.5 flex-shrink-0" aria-hidden="true" />
            Undo
          </button>
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Dismiss snackbar"
            className="hidden sm:inline-flex p-1 text-ink-muted hover:text-ink-primary rounded-md transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>
      {/* GPU-composited countdown bar (desktop/web only; hidden on mobile pill) */}
      <div className="undo-progress-bar hidden sm:block h-0.5 bg-paper-track w-full overflow-hidden">
        <div
          key={undoItem.id}
          className="h-full w-full bg-[var(--category-sleep-mark)] origin-left ease-linear"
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
