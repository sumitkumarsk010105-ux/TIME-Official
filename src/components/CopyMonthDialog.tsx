import React, { useEffect, useMemo, useState } from 'react';
import { X, Copy, AlertCircle } from 'lucide-react';
import { getDefaultCopyTarget } from '../utils/storage';
import { useModalKeyboard } from '../utils/useModalKeyboard';

interface CopyMonthDialogProps {
  isOpen: boolean;
  onClose: () => void;
  currentMonthName: string;
  currentMonthIndex: number;
  currentYear: number;
  habitsCount: number;
  isChartSpecific?: boolean;
  onConfirmCopy: (targetYear: number, targetMonthIndex: number) => void;
}

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

export const CopyMonthDialog: React.FC<CopyMonthDialogProps> = ({
  isOpen,
  onClose,
  currentMonthName,
  currentMonthIndex,
  currentYear,
  habitsCount,
  isChartSpecific,
  onConfirmCopy,
}) => {
  const initialTarget = useMemo(
    () => getDefaultCopyTarget(currentYear, currentMonthIndex),
    [currentYear, currentMonthIndex]
  );

  const [targetYear, setTargetYear] = useState(initialTarget.targetYear);
  const [targetMonthIndex, setTargetMonthIndex] = useState(initialTarget.targetMonthIndex);

  useEffect(() => {
    if (isOpen) {
      const next = getDefaultCopyTarget(currentYear, currentMonthIndex);
      setTargetYear(next.targetYear);
      setTargetMonthIndex(next.targetMonthIndex);
    }
  }, [isOpen, currentYear, currentMonthIndex]);

  const yearOptions = useMemo(() => {
    const startYear = Math.min(2024, currentYear - 2);
    const endYear = Math.max(2030, currentYear + 5);
    return Array.from({ length: endYear - startYear + 1 }, (_, i) => startYear + i);
  }, [currentYear]);

  const isSameMonth = targetYear === currentYear && targetMonthIndex === currentMonthIndex;
  const isDisabled = habitsCount <= 0 || isSameMonth;

  useModalKeyboard(isOpen, onClose, () => {
    if (!isDisabled) {
      onConfirmCopy(targetYear, targetMonthIndex);
      onClose();
    }
  });

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isDisabled) return;
    onConfirmCopy(targetYear, targetMonthIndex);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="copy-month-title"
        className="relative w-full max-w-sm max-h-[90vh] flex flex-col bg-paper-card dark:bg-paper-darkcard rounded-2xl shadow-2xl border border-[var(--border-paper)] text-ink-primary dark:text-ink-darkprimary overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--border-paper)] bg-paper-inset">
          <div className="flex items-center gap-2">
            <Copy className="w-4 h-4 text-[var(--gilt-accent)]" />
            <h3 id="copy-month-title" className="font-serif font-bold text-base">
              {isChartSpecific ? 'Copy Dial Habits to Another Month' : 'Copy All Habits to Another Month'}
            </h3>
          </div>
          <button
            type="button"
            aria-label="Close copy month dialog"
            onClick={onClose}
            className="p-1 rounded-md text-ink-muted hover:text-ink-primary transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <p className="text-sm text-ink-secondary">
            Copy <span className="font-semibold text-ink-primary">{habitsCount} habit{habitsCount !== 1 ? 's' : ''}</span> with <span className="font-semibold text-[var(--horo-lapis)]">clean blank data</span> (no past marks) from{' '}
            <span className="font-semibold text-ink-primary">{currentMonthName} {currentYear}</span> to:
          </p>

          <div className="space-y-3">
            <div>
              <label htmlFor="copy-target-month" className="block text-xs font-mono text-ink-muted mb-1">
                Target Month
              </label>
              <select
                id="copy-target-month"
                value={targetMonthIndex}
                onChange={(e) => setTargetMonthIndex(parseInt(e.target.value, 10))}
                className="w-full px-3 py-2 text-sm rounded-xl border border-[var(--border-paper)] bg-paper-light text-ink-primary focus:outline-none focus:ring-2 focus:ring-[var(--border-paper-strong)]"
              >
                {MONTH_NAMES.map((m, idx) => (
                  <option key={m} value={idx}>
                    {m}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="copy-target-year" className="block text-xs font-mono text-ink-muted mb-1">
                Target Year
              </label>
              <select
                id="copy-target-year"
                value={targetYear}
                onChange={(e) => setTargetYear(parseInt(e.target.value, 10))}
                className="w-full px-3 py-2 text-sm rounded-xl border border-[var(--border-paper)] bg-paper-light text-ink-primary focus:outline-none focus:ring-2 focus:ring-[var(--border-paper-strong)]"
              >
                {yearOptions.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {habitsCount <= 0 && (
            <div className="flex items-center gap-2 rounded-xl border border-[var(--border-paper)] bg-paper-light px-3 py-2 text-xs text-ink-secondary">
              <AlertCircle className="w-4 h-4 flex-shrink-0 text-[var(--gilt-accent)]" />
              <span>There are no habits in this selection to copy yet.</span>
            </div>
          )}

          {habitsCount > 0 && isSameMonth && (
            <div className="flex items-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-600 dark:text-rose-400">
              <AlertCircle className="w-4 h-4 flex-shrink-0" />
              <span>Choose a different target month to avoid duplicating habits in {currentMonthName} {currentYear}.</span>
            </div>
          )}

          <div className="pt-2 flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 text-sm text-ink-secondary hover:text-ink-primary transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isDisabled}
              className="px-4 py-1.5 text-xs font-sans font-medium tracking-wide bg-[var(--ink-primary)] text-[var(--card-paper)] hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed rounded-xl transition-all shadow-sm"
            >
              Confirm Copy
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
