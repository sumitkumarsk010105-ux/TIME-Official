import React, { useState } from 'react';
import { X, Calendar } from 'lucide-react';
import type { CategoryId } from '../types';
import { useModalKeyboard } from '../utils/useModalKeyboard';

interface AddHabitModalProps {
  isOpen: boolean;
  onClose: () => void;
  targetChartIndex: number;
  totalCharts: number;
  currentDay: number;
  daysInMonth: number;
  monthName: string;
  onAddHabit: (name: string, category: CategoryId, startDay: number, chartIndex: number) => void;
}

export const AddHabitModal: React.FC<AddHabitModalProps> = ({
  isOpen,
  onClose,
  targetChartIndex,
  totalCharts,
  currentDay,
  daysInMonth,
  monthName,
  onAddHabit,
}) => {
  const [name, setName] = useState('');
  const [startDay, setStartDay] = useState(currentDay > 0 ? currentDay : 1);
  const [chartIdx, setChartIdx] = useState(targetChartIndex);

  React.useEffect(() => {
    if (isOpen) {
      setName('');
      setStartDay(currentDay > 0 ? currentDay : 1);
      setChartIdx(targetChartIndex);
    }
  }, [isOpen, currentDay, targetChartIndex]);

  useModalKeyboard(isOpen, onClose);

  if (!isOpen) return null;

  const handleSubmit = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!name.trim()) return;
    const finalStart = Math.max(1, Math.min(daysInMonth, startDay || (currentDay > 0 ? currentDay : 1)));
    onAddHabit(name.trim(), 'prod', finalStart, chartIdx);
    setName('');
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-md max-h-[90vh] flex flex-col bg-paper-card dark:bg-paper-darkcard rounded-2xl shadow-2xl border border-zinc-200 dark:border-zinc-800 text-ink-primary dark:text-ink-darkprimary overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-stone-200 dark:border-zinc-800 flex-shrink-0">
          <div className="flex items-center gap-2">
            <h2 className="font-serif text-lg font-bold">
              Add New Habit Ring
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg text-stone-400 hover:text-stone-700 dark:hover:text-stone-200 hover:bg-stone-100 dark:hover:bg-zinc-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0">
          <div className="p-5 space-y-4 overflow-y-auto flex-1">
            {/* Target Dial Selection */}
            {totalCharts > 1 && (
              <div>
                <label className="block text-xs font-sans font-semibold uppercase tracking-wider text-stone-600 dark:text-stone-400 mb-1.5">
                  Target Dial / Month
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {Array.from({ length: totalCharts }).map((_, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setChartIdx(idx)}
                      className={`p-2.5 rounded-xl border text-left transition-all ${
                        chartIdx === idx
                          ? 'border-stone-900 dark:border-stone-100 bg-stone-900/5 dark:bg-stone-100/10 font-bold'
                          : 'border-stone-200 dark:border-zinc-800 hover:border-stone-300 dark:hover:border-zinc-700'
                      }`}
                    >
                      <p className="font-sans text-xs">
                        Dial {idx + 1}
                      </p>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Habit Title */}
            <div>
              <label className="block text-xs font-sans font-semibold uppercase tracking-wider text-stone-600 dark:text-stone-400 mb-1.5">
                Habit Title
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleSubmit();
                  }
                }}
                placeholder="e.g. Coding DSA, Meditation, Running, Reading..."
                className="w-full px-3.5 py-2 text-sm rounded-xl border border-stone-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-ink-primary dark:text-ink-darkprimary focus:outline-none focus:ring-1 focus:ring-stone-400 font-sans"
                required
                autoFocus
              />
            </div>

            {/* Start tracking day (defaults to today) */}
            <div className="p-3 rounded-xl border border-stone-200 dark:border-zinc-700/80 bg-stone-50 dark:bg-zinc-800/50 space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="text-xs font-sans font-medium text-ink-primary dark:text-ink-darkprimary flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5 text-[#D2AF26]" />
                  <span>Track Starting From</span>
                </label>
                <div className="flex items-center gap-1.5">
                  <span className="font-sans text-sm text-stone-500 dark:text-stone-400">{monthName} Day:</span>
                  <input
                    type="number"
                    min={1}
                    max={daysInMonth}
                    value={startDay}
                    onChange={(e) => setStartDay(parseInt(e.target.value, 10) || 1)}
                    className="w-16 px-2 py-0.5 text-xs font-sans font-semibold text-center rounded border border-stone-300 dark:border-zinc-600 bg-white dark:bg-zinc-800 text-ink-primary dark:text-ink-darkprimary focus:outline-none focus:ring-1 focus:ring-sky-500"
                  />
                  {currentDay > 0 && startDay === currentDay && (
                    <span className="text-xs font-sans font-bold px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-600 dark:text-sky-400 border border-sky-500/30">
                      Today
                    </span>
                  )}
                </div>
              </div>
              <p className="text-sm text-stone-500 dark:text-stone-400 font-sans leading-tight">
                Dates before Day {startDay} will show as <strong className="text-stone-700 dark:text-stone-300 font-semibold">Pre-Creation Period (Not counted)</strong> with zero penalty on habit percentage.
              </p>
            </div>
          </div>

          {/* Sticky Footer with Submit Button */}
          <div className="px-5 py-3.5 border-t border-stone-200 dark:border-zinc-800 bg-stone-50/70 dark:bg-zinc-900/60 flex items-center justify-end gap-2 flex-shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-1.5 text-xs font-sans font-medium text-stone-500 hover:text-stone-800 dark:hover:text-stone-200"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!name.trim()}
              className="px-4 py-1.5 text-xs font-sans font-medium tracking-wide bg-stone-900 hover:bg-stone-800 text-stone-50 dark:bg-stone-100 dark:hover:bg-white dark:text-stone-900 rounded-xl transition-all shadow-sm active:scale-95 disabled:opacity-50"
            >
              Add Habit Ring
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
