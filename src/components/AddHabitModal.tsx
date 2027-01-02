import React, { useMemo, useState } from 'react';
import { X, Calendar, Sparkles, Ban, Grid2x2 } from 'lucide-react';
import type { CategoryId, HabitIconMode } from '../types';
import { useModalKeyboard } from '../utils/useModalKeyboard';
import { useBackLayer } from '../utils/backNavigation';
import { getIconById, getRecommendedIcons } from '../utils/habitIcons';

const HabitIconPickerModal = React.lazy(() =>
  import('./HabitIconPickerModal').then((m) => ({ default: m.HabitIconPickerModal }))
);

interface AddHabitModalProps {
  isOpen: boolean;
  onClose: () => void;
  targetChartIndex: number;
  totalCharts: number;
  currentDay: number;
  daysInMonth: number;
  monthName: string;
  onAddHabit: (
    name: string,
    category: CategoryId,
    startDay: number,
    chartIndex: number,
    iconMode?: HabitIconMode,
    iconName?: string
  ) => void;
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
  const [iconMode, setIconMode] = useState<HabitIconMode>('auto');
  const [iconName, setIconName] = useState<string | undefined>(undefined);
  const [isIconPickerOpen, setIsIconPickerOpen] = useState(false);

  const previewIcon = useMemo(() => {
    if (iconMode === 'none') return null;
    if (iconMode === 'custom') return getIconById(iconName) || getRecommendedIcons(name, 1)[0] || null;
    return getRecommendedIcons(name, 1)[0] || null;
  }, [iconMode, iconName, name]);

  React.useEffect(() => {
    if (isOpen) {
      setName('');
      setStartDay(currentDay > 0 ? currentDay : 1);
      setChartIdx(targetChartIndex);
      setIconMode('auto');
      setIconName(undefined);
      setIsIconPickerOpen(false);
    }
  }, [isOpen, currentDay, targetChartIndex]);

  // Keep AddHabitModal underneath HabitIconPickerModal on the Back stack while letting only the picker handle Esc.
  useBackLayer(isOpen, onClose);
  useModalKeyboard(isOpen && !isIconPickerOpen, onClose, undefined, { disableBackLayer: true });

  if (!isOpen) return null;

  const handleSubmit = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!name.trim()) return;
    const finalStart = Math.max(1, Math.min(daysInMonth, startDay || (currentDay > 0 ? currentDay : 1)));
    onAddHabit(name.trim(), 'prod', finalStart, chartIdx, iconMode, iconMode === 'custom' ? iconName : undefined);
    setName('');
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-md max-h-[90vh] flex flex-col bg-paper-card dark:bg-paper-darkcard rounded-2xl shadow-2xl border border-[var(--border-paper)] text-ink-primary dark:text-ink-darkprimary overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--border-paper)] flex-shrink-0">
          <div className="flex items-center gap-2">
            <h2 className="font-serif text-lg font-bold">
              Add New Habit Ring
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg text-ink-muted hover:text-ink-primary hover:bg-paper-hover"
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
                <label className="block text-xs font-sans font-semibold uppercase tracking-wider text-ink-secondary mb-1.5">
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
                          ? 'border-[var(--border-paper)] bg-paper-inset font-bold'
                          : 'border-[var(--border-paper)] hover:border-[var(--border-paper)]'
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
              <label className="block text-xs font-sans font-semibold uppercase tracking-wider text-ink-secondary mb-1.5">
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
                className="w-full px-3.5 py-2 text-sm rounded-xl border border-[var(--border-paper)] bg-paper-card text-ink-primary dark:text-ink-darkprimary focus:outline-none focus:ring-1 focus:ring-[var(--horo-lapis)] font-sans"
                required
                autoFocus
              />
            </div>

            {/* Optional Smart Icon Preference */}
            <div className="p-3 rounded-xl border border-[var(--border-paper)] bg-paper-inset space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <label className="text-xs font-sans font-semibold text-ink-secondary">
                  Icon <span className="font-normal text-ink-muted">(optional)</span>
                </label>
                <div className="inline-flex p-0.5 rounded-lg bg-paper-card border border-[var(--border-paper)]">
                  {(
                    [
                      ['auto', 'Auto', Sparkles],
                      ['custom', 'Custom', Grid2x2],
                      ['none', 'None', Ban],
                    ] as const
                  ).map(([modeKey, modeLabel, ModeIcon]) => (
                    <button
                      key={modeKey}
                      type="button"
                      onClick={() => {
                        setIconMode(modeKey);
                        if (modeKey === 'custom') setIsIconPickerOpen(true);
                      }}
                      className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-sans transition-colors ${
                        iconMode === modeKey
                          ? 'bg-[var(--gold-paper)] text-[var(--gold-ink)] font-bold'
                          : 'text-ink-secondary hover:text-ink-primary'
                      }`}
                    >
                      <ModeIcon className="w-3 h-3" />
                      <span>{modeLabel}</span>
                    </button>
                  ))}
                </div>
              </div>

              {iconMode !== 'none' && previewIcon && (
                <button
                  type="button"
                  onClick={() => setIsIconPickerOpen(true)}
                  className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl border border-[var(--border-paper)] bg-paper-card hover:bg-paper-hover text-left transition-colors"
                >
                  <span className="w-8 h-8 rounded-lg bg-paper-inset border border-[var(--border-paper)] flex items-center justify-center flex-shrink-0 text-ink-primary">
                    <previewIcon.Icon className="w-4 h-4" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-xs font-sans font-semibold text-ink-primary truncate">
                      {iconMode === 'custom' ? previewIcon.label : `Auto-suggested: ${previewIcon.label}`}
                    </span>
                    <span className="block text-[10.5px] font-sans text-ink-muted">
                      Tap to pick another or choose No Icon
                    </span>
                  </span>
                </button>
              )}
            </div>

            {/* Start tracking day (defaults to today) */}
            <div className="p-3 rounded-xl border border-[var(--border-paper)] bg-paper-inset space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="text-xs font-sans font-medium text-ink-primary dark:text-ink-darkprimary flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5 text-[var(--gold-ink)]" />
                  <span>Track Starting From</span>
                </label>
                <div className="flex items-center gap-1.5">
                  <span className="font-sans text-sm text-ink-muted">{monthName} Day:</span>
                  <input
                    type="number"
                    min={1}
                    max={daysInMonth}
                    value={startDay}
                    onChange={(e) => setStartDay(parseInt(e.target.value, 10) || 1)}
                    className="w-16 px-2 py-0.5 text-xs font-sans font-semibold text-center rounded border border-[var(--border-paper)] bg-paper-card text-ink-primary dark:text-ink-darkprimary focus:outline-none focus:ring-1 focus:ring-sky-500"
                  />
                  {currentDay > 0 && startDay === currentDay && (
                    <span className="text-xs font-sans font-bold px-1.5 py-0.5 rounded bg-sky-500/15 text-[var(--category-sleep-ink)] border border-sky-500/30">
                      Today
                    </span>
                  )}
                </div>
              </div>
              <p className="text-sm text-ink-muted font-sans leading-tight">
                Dates before Day {startDay} will show as <strong className="text-ink-secondary font-semibold">Pre-Creation Period (Not counted)</strong> with zero penalty on habit percentage.
              </p>
            </div>
          </div>

          {/* Sticky Footer with Submit Button */}
          <div className="px-5 py-3.5 border-t border-[var(--border-paper)] bg-paper-inset flex items-center justify-end gap-2 flex-shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-1.5 text-xs font-sans font-medium text-ink-muted hover:text-ink-primary"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!name.trim()}
              className="px-4 py-1.5 text-xs font-sans font-medium tracking-wide bg-paper-action hover:bg-paper-action-hover text-[var(--card-paper)] rounded-xl transition-all shadow-sm active:scale-95 disabled:opacity-50"
            >
              Add Habit Ring
            </button>
          </div>
        </form>
      </div>

      {isIconPickerOpen && (
        <React.Suspense fallback={null}>
          <HabitIconPickerModal
            isOpen={isIconPickerOpen}
            habitName={name}
            initialMode={iconMode}
            initialIconName={iconName}
            onClose={() => setIsIconPickerOpen(false)}
            onSelect={(nextMode, nextName) => {
              setIconMode(nextMode);
              setIconName(nextMode === 'custom' ? nextName : undefined);
            }}
          />
        </React.Suspense>
      )}
    </div>
  );
};
