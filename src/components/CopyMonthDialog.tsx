import React, { useState } from 'react';
import { X, Copy } from 'lucide-react';

interface CopyMonthDialogProps {
  isOpen: boolean;
  onClose: () => void;
  currentMonthName: string;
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

const YEARS = [2024, 2025, 2026, 2027, 2028, 2029, 2030];

export const CopyMonthDialog: React.FC<CopyMonthDialogProps> = ({
  isOpen,
  onClose,
  currentMonthName,
  currentYear,
  habitsCount,
  isChartSpecific,
  onConfirmCopy,
}) => {
  const [targetYear, setTargetYear] = useState(currentYear);
  const [targetMonthIndex, setTargetMonthIndex] = useState(
    currentMonthName ? (MONTH_NAMES.indexOf(currentMonthName) + 1) % 12 : 0
  );

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onConfirmCopy(targetYear, targetMonthIndex);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-sm max-h-[90vh] flex flex-col bg-paper-card dark:bg-paper-darkcard rounded-2xl shadow-2xl border border-zinc-200 dark:border-zinc-800 text-ink-primary dark:text-ink-darkprimary overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-zinc-200 dark:border-zinc-800 bg-stone-50/50 dark:bg-zinc-900/40">
          <div className="flex items-center gap-2">
            <Copy className="w-4 h-4 text-[#D2AF26]" />
            <h3 className="font-serif font-bold text-base">
              {isChartSpecific ? 'Copy Dial Habits to Another Month' : 'Copy All Habits to Another Month'}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-md text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <p className="text-sm text-zinc-500 dark:text-zinc-400">
            Copy <span className="font-semibold text-ink-primary dark:text-ink-darkprimary">{habitsCount} habit{habitsCount !== 1 ? 's' : ''}</span> with <span className="font-semibold text-cyan-600 dark:text-cyan-400">clean blank data</span> (no past marks) from{' '}
            <span className="font-semibold text-ink-primary dark:text-ink-darkprimary">{currentMonthName} {currentYear}</span> to:
          </p>

          <div className="space-y-3">
            <div>
              <label className="block text-xs font-mono text-zinc-500 mb-1">
                Target Month
              </label>
              <select
                value={targetMonthIndex}
                onChange={(e) => setTargetMonthIndex(parseInt(e.target.value, 10))}
                className="w-full px-3 py-2 text-sm rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-ink-primary dark:text-ink-darkprimary focus:outline-none"
              >
                {MONTH_NAMES.map((m, idx) => (
                  <option key={m} value={idx}>
                    {m}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-mono text-zinc-500 mb-1">
                Target Year
              </label>
              <select
                value={targetYear}
                onChange={(e) => setTargetYear(parseInt(e.target.value, 10))}
                className="w-full px-3 py-2 text-sm rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-ink-primary dark:text-ink-darkprimary focus:outline-none"
              >
                {YEARS.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="pt-2 flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 text-sm text-zinc-500 hover:text-zinc-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-1.5 text-xs font-sans font-medium tracking-wide bg-stone-900 hover:bg-stone-800 text-stone-50 dark:bg-stone-100 dark:hover:bg-white dark:text-stone-900 rounded-xl transition-all shadow-sm"
            >
              Confirm Copy
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
