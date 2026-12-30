import React, { useMemo, useState, useEffect, useRef } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Circle,
  MoreVertical,
  SmilePlus,
  Trash2,
  X,
} from 'lucide-react';
import type { Habit, CellState, HabitIconMode } from '../types';
import { getEffectiveCellStatus, parseMonthKey } from '../utils/storage';
import { resolveHabitIcon } from '../utils/habitIcons';
import { HABITS_PER_DIAL } from './CircularRadialChart';
import { playCompleteSound, playMissedSound, playResetSound } from '../utils/sound';

const HabitIconPickerModal = React.lazy(() =>
  import('./HabitIconPickerModal').then((m) => ({ default: m.HabitIconPickerModal }))
);

interface MonthlyAnalyticsProps {
  habits: Habit[];
  logs: Record<string, Record<number, CellState>>;
  daysInMonth: number;
  monthKey: string;
  onToggleCell?: (habitId: string, day: number, nextState: CellState) => void;
  onUpdateHabitIcon?: (habitId: string, iconMode: HabitIconMode, iconName?: string) => void;
  selectedDay?: number;
  onSelectDay?: (day: number) => void;
  embedded?: boolean;
  rail?: boolean;
  dialLabel?: string;
  hidePagination?: boolean;
  className?: string;
}

const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export const MonthlyAnalytics = React.memo<MonthlyAnalyticsProps>(({
  habits,
  logs,
  daysInMonth,
  monthKey,
  onToggleCell,
  onUpdateHabitIcon,
  selectedDay: controlledDay,
  onSelectDay,
  embedded = false,
  rail = false,
  dialLabel,
  hidePagination = false,
  className = '',
}) => {
  const { year, monthIndex } = parseMonthKey(monthKey);
  const now = new Date();
  const isCurrentMonth = now.getFullYear() === year && now.getMonth() === monthIndex;
  const todayDay = isCurrentMonth ? now.getDate() : Math.min(daysInMonth, 1);

  const [internalDay, setInternalDay] = useState<number>(todayDay);
  const selectedDay =
    controlledDay !== undefined
      ? Math.max(1, Math.min(daysInMonth, controlledDay))
      : internalDay;
  const setSelectedDay = (updater: number | ((prev: number) => number)) => {
    const next = typeof updater === 'function' ? updater(selectedDay) : updater;
    const clamped = Math.max(1, Math.min(daysInMonth, next));
    if (onSelectDay) onSelectDay(clamped);
    else setInternalDay(clamped);
  };
  const [dialPage, setDialPage] = useState<number>(0);
  const [pickerHabit, setPickerHabit] = useState<Habit | null>(null);
  const [openMenuHabitId, setOpenMenuHabitId] = useState<string | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  // Keep uncontrolled selectedDay valid & synced when switching months
  useEffect(() => {
    if (controlledDay === undefined) {
      const d = new Date();
      const sameMonth = d.getFullYear() === year && d.getMonth() === monthIndex;
      setInternalDay(sameMonth ? Math.min(daysInMonth, d.getDate()) : 1);
    }
    setDialPage(0);
  }, [monthKey, year, monthIndex, daysInMonth, controlledDay]);

  // Close row icon menu on outside click/tap
  useEffect(() => {
    if (!openMenuHabitId) return;
    const onOutside = (e: PointerEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setOpenMenuHabitId(null);
      }
    };
    document.addEventListener('pointerdown', onOutside, true);
    return () => document.removeEventListener('pointerdown', onOutside, true);
  }, [openMenuHabitId]);

  const totalDials = hidePagination ? 1 : Math.max(1, Math.ceil(habits.length / HABITS_PER_DIAL));
  const safeDialPage = Math.min(dialPage, totalDials - 1);
  const visibleHabits = useMemo(() => {
    if (hidePagination || habits.length <= HABITS_PER_DIAL) return habits;
    const start = safeDialPage * HABITS_PER_DIAL;
    return habits.slice(start, start + HABITS_PER_DIAL);
  }, [habits, safeDialPage, hidePagination]);

  // Memoized monthly completion percentage (exact same calculation as before)
  const habitPctMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const habit of habits) {
      let completedCount = 0;
      let trackableCount = 0;
      for (let day = 1; day <= daysInMonth; day++) {
        const { status, isBeforeCreation } = getEffectiveCellStatus(
          habit,
          day,
          monthKey,
          logs[habit.id]?.[day]
        );
        if (!isBeforeCreation) {
          trackableCount++;
          if (status === 'completed') completedCount++;
        }
      }
      map.set(habit.id, trackableCount > 0 ? Math.round((completedCount / trackableCount) * 100) : 0);
    }
    return map;
  }, [habits, daysInMonth, monthKey, logs]);

  const handleMark = (habit: Habit, targetState: CellState) => {
    if (!onToggleCell) return;
    const currentRaw = logs[habit.id]?.[selectedDay];
    const isAlreadyExplicitlyMarked =
      targetState !== 'blank' && currentRaw === targetState;
    const nextState: CellState = isAlreadyExplicitlyMarked ? 'blank' : targetState;

    if (nextState === 'completed') playCompleteSound();
    else if (nextState === 'missed') playMissedSound();
    else playResetSound();
    onToggleCell(habit.id, selectedDay, nextState);
  };

  const formattedDate = `${selectedDay} ${SHORT_MONTHS[monthIndex] || ''}`;
  const monthPrefix = `${year}-${String(monthIndex + 1).padStart(2, '0')}`;
  const selectedIsoDate = `${monthPrefix}-${String(selectedDay).padStart(2, '0')}`;
  const minIsoDate = `${monthPrefix}-01`;
  const maxIsoDate = `${monthPrefix}-${String(daysInMonth).padStart(2, '0')}`;

  return (
    <div
      className={`${
        embedded
          ? 'border-t border-[var(--border-paper)] bg-paper-card rounded-b-2xl'
          : rail
          ? 'rounded-2xl border border-[var(--border-paper)] bg-paper-card shadow-sm flex-1 min-h-0 flex flex-col'
          : 'paper-card bg-paper-card rounded-2xl border border-[var(--border-paper)]'
      } overflow-visible ${className}`}
    >
      {/* Compact Rail Title (Reference Option 6) */}
      {rail && dialLabel && (
        <div className="px-3 pt-2 pb-1 flex items-center justify-between gap-2">
          <span className="font-sans text-[13px] font-bold tracking-tight text-ink-primary whitespace-nowrap">
            {dialLabel}
          </span>
        </div>
      )}

      {/* Compact Date Bar: <  30 Dec  >   Today  (plus Dial pagination when > 5 habits) */}
      <div
        className={`${
          rail
            ? 'px-2.5 pb-1.5 pt-0.5'
            : embedded
            ? 'px-2.5 sm:px-4 py-1.5 bg-paper-inset'
            : 'px-2.5 sm:px-4 py-1.5 sm:py-2.5 rounded-t-2xl bg-paper-inset'
        } border-b border-[var(--border-paper)] flex items-center justify-between gap-1.5 sm:gap-2 flex-wrap`}
      >
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setSelectedDay((d) => Math.max(1, d - 1))}
            disabled={selectedDay <= 1}
            aria-label="Previous date"
            className={`${rail ? 'p-1' : 'p-1.5'} rounded-lg text-ink-secondary hover:text-ink-primary hover:bg-paper-hover disabled:opacity-35 transition-colors`}
          >
            <ChevronLeft className="w-4 h-4" />
          </button>

          <label
            className={`relative ${rail ? 'min-w-[58px] px-1' : 'min-w-[68px] px-1.5'} text-center py-0.5 rounded-lg hover:bg-paper-hover cursor-pointer transition-colors`}
            title="Click to pick a specific date"
          >
            <span className={`font-serif font-bold ${rail ? 'text-sm' : 'text-sm sm:text-base'} text-ink-primary tabular-nums pointer-events-none`}>
              {formattedDate}
            </span>
            <input
              type="date"
              value={selectedIsoDate}
              min={minIsoDate}
              max={maxIsoDate}
              aria-label="Select specific date"
              onChange={(e) => {
                const val = e.target.value;
                if (!val) return;
                const dayPart = parseInt(val.split('-')[2] || '', 10);
                if (!isNaN(dayPart)) {
                  setSelectedDay(dayPart);
                }
              }}
              className="absolute inset-0 w-full h-full opacity-0 cursor-pointer [color-scheme:light] dark:[color-scheme:dark]"
            />
          </label>

          <button
            type="button"
            onClick={() => setSelectedDay((d) => Math.min(daysInMonth, d + 1))}
            disabled={selectedDay >= daysInMonth}
            aria-label="Next date"
            className={`${rail ? 'p-1' : 'p-1.5'} rounded-lg text-ink-secondary hover:text-ink-primary hover:bg-paper-hover disabled:opacity-35 transition-colors`}
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          {totalDials > 1 && (
            <div className="inline-flex items-center gap-0.5 px-1 py-0.5 rounded-lg border border-[var(--border-paper)] bg-paper-card text-[11px] font-mono text-ink-secondary">
              <button
                type="button"
                onClick={() => setDialPage((p) => Math.max(0, p - 1))}
                disabled={safeDialPage <= 0}
                aria-label="Previous dial"
                className="p-0.5 hover:text-ink-primary disabled:opacity-35"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <span className="px-1 whitespace-nowrap">
                {safeDialPage + 1}/{totalDials}
              </span>
              <button
                type="button"
                onClick={() => setDialPage((p) => Math.min(totalDials - 1, p + 1))}
                disabled={safeDialPage >= totalDials - 1}
                aria-label="Next dial"
                className="p-0.5 hover:text-ink-primary disabled:opacity-35"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {isCurrentMonth && (
            <button
              type="button"
              onClick={() => setSelectedDay(todayDay)}
              className={`${rail ? 'px-2 py-0.5 text-[11px]' : 'px-2.5 py-1 text-[11px]'} rounded-lg font-sans font-semibold border transition-colors ${
                selectedDay === todayDay
                  ? 'bg-[var(--gold-paper)] text-[var(--gold-ink)] border-[var(--gold-border)]'
                  : 'bg-paper-card text-ink-secondary border-[var(--border-paper)] hover:text-ink-primary'
              }`}
            >
              Today
            </button>
          )}
        </div>
      </div>

      {/* Column Headers */}
      {visibleHabits.length > 0 && (
        <div
          className={`grid ${
            rail
              ? 'grid-cols-[minmax(0,1fr)_52px_94px_20px] gap-1.5 px-3 py-1'
              : 'grid-cols-[minmax(0,1fr)_auto_auto_auto] sm:grid-cols-[minmax(0,1fr)_54px_auto_auto] gap-1.5 sm:gap-2 px-2.5 sm:px-4 py-1 sm:py-1.5'
          } items-center border-b border-[var(--border-paper)]/70 text-[10px] font-sans font-semibold text-ink-secondary`}
        >
          <span>Habit</span>
          <span className={rail ? 'text-right whitespace-nowrap' : 'text-right pr-1'}>
            {rail ? 'Monthly %' : 'Monthly'}
          </span>
          <span className="text-center">Status</span>
          <span className={rail ? 'w-5' : 'w-6'} aria-hidden="true" />
        </div>
      )}

      {/* Compact Quick Mark Rows (ZERO progress bars, ZERO horizontal scroll) */}
      <div className={`divide-y divide-[var(--border-paper)]/60 ${rail ? 'flex-1 flex flex-col justify-start' : ''}`}>
        {visibleHabits.length === 0 ? (
          <div className={`px-4 ${rail ? 'py-4' : 'py-6'} text-center space-y-1`}>
            <p className="font-serif text-sm font-semibold text-ink-primary">No habits yet</p>
            <p className="text-xs text-ink-secondary">Add a habit ring above to start marking.</p>
          </div>
        ) : (
          visibleHabits.map((habit) => {
            const pct = habitPctMap.get(habit.id) ?? 0;
            const iconDef = resolveHabitIcon(habit);
            const { status } = getEffectiveCellStatus(
              habit,
              selectedDay,
              monthKey,
              logs[habit.id]?.[selectedDay]
            );
            const isDone = status === 'completed';
            const isMissed = status === 'missed';
            const isPending = status === 'blank';

            return (
              <div
                key={habit.id}
                className={`grid ${
                  rail
                    ? 'grid-cols-[minmax(0,1fr)_52px_94px_20px] gap-1.5 px-3 py-1.5'
                    : `grid-cols-[minmax(0,1fr)_auto_auto_auto] sm:grid-cols-[minmax(0,1fr)_54px_auto_auto] gap-1.5 sm:gap-2 px-2.5 sm:px-4 ${
                        embedded ? 'py-1' : 'py-1.5 sm:py-2'
                      }`
                } items-center min-w-0`}
              >
                {/* Optional Icon (no reserved space when None!) + Habit Name */}
                <div className="flex items-center gap-1.5 min-w-0">
                  {iconDef && (
                    <button
                      type="button"
                      onClick={() => onUpdateHabitIcon && setPickerHabit(habit)}
                      title="Change icon"
                      aria-label={`Change icon for ${habit.name}`}
                      className="p-0.5 -ml-0.5 rounded-md text-ink-primary hover:bg-paper-hover flex-shrink-0 transition-colors"
                    >
                      <iconDef.Icon className={rail ? 'w-3.5 h-3.5' : 'w-3.5 h-3.5 sm:w-4 sm:h-4'} />
                    </button>
                  )}
                  <span className={`font-sans ${rail ? 'text-[12.5px]' : 'text-xs sm:text-sm'} font-medium text-ink-primary truncate`}>
                    {habit.name}
                  </span>
                </div>

                {/* Monthly Completion % (number only, NO progress bar) */}
                <span className={`font-mono ${rail ? 'text-xs pr-0' : 'text-sm sm:text-base pr-1'} font-bold text-ink-secondary tabular-nums text-right`}>
                  {pct}%
                </span>

                {/* Compact Status Controls: Done | Missed | Pending */}
                <div className={`inline-flex items-center ${rail ? 'gap-1 justify-end' : 'gap-0.5 sm:gap-1.5'} flex-shrink-0`}>
                  <button
                    type="button"
                    onClick={() => handleMark(habit, 'completed')}
                    aria-pressed={isDone}
                    aria-label={isDone ? `Unmark ${habit.name} done` : `Mark ${habit.name} done`}
                    title="Done"
                    className={`inline-flex items-center justify-center gap-1 ${
                      rail
                        ? 'w-[28px] h-[28px] rounded-md text-[11px]'
                        : embedded
                        ? 'min-w-[36px] min-h-[32px] px-2 rounded-lg text-[11px]'
                        : 'min-w-[36px] min-h-[36px] sm:min-w-[44px] sm:min-h-[44px] px-1.5 sm:px-3 rounded-lg sm:rounded-xl text-[11px] sm:text-xs'
                    } font-sans font-semibold border transition-colors active:scale-95 ${
                      isDone
                        ? 'bg-[var(--category-sleep-mark)] text-white border-[var(--category-sleep-ink)] shadow-xs'
                        : 'bg-paper-inset text-ink-secondary border-[var(--border-paper)] hover:text-ink-primary'
                    }`}
                  >
                    <Check className={rail ? 'w-3.5 h-3.5 flex-shrink-0' : 'w-4 h-4 flex-shrink-0'} />
                    {!rail && <span className="hidden xs:inline">Done</span>}
                  </button>

                  <button
                    type="button"
                    onClick={() => handleMark(habit, 'missed')}
                    aria-pressed={isMissed}
                    aria-label={isMissed ? `Unmark ${habit.name} missed` : `Mark ${habit.name} missed`}
                    title="Missed"
                    className={`inline-flex items-center justify-center gap-1 ${
                      rail
                        ? 'w-[28px] h-[28px] rounded-md text-[11px]'
                        : embedded
                        ? 'min-w-[36px] min-h-[32px] px-2 rounded-lg text-[11px]'
                        : 'min-w-[36px] min-h-[36px] sm:min-w-[44px] sm:min-h-[44px] px-1.5 sm:px-3 rounded-lg sm:rounded-xl text-[11px] sm:text-xs'
                    } font-sans font-semibold border transition-colors active:scale-95 ${
                      isMissed
                        ? 'bg-[var(--category-waste-mark)] text-white border-[var(--category-waste-ink)] shadow-xs'
                        : 'bg-paper-inset text-ink-secondary border-[var(--border-paper)] hover:text-ink-primary'
                    }`}
                  >
                    <X className={rail ? 'w-3.5 h-3.5 flex-shrink-0' : 'w-4 h-4 flex-shrink-0'} />
                    {!rail && <span className="hidden xs:inline">Missed</span>}
                  </button>

                  <button
                    type="button"
                    onClick={() => handleMark(habit, 'blank')}
                    aria-pressed={isPending}
                    aria-label={`Set ${habit.name} pending`}
                    title="Pending"
                    className={`inline-flex items-center justify-center gap-1 ${
                      rail
                        ? 'w-[28px] h-[28px] rounded-md text-[11px]'
                        : embedded
                        ? 'min-w-[36px] min-h-[32px] px-2 rounded-lg text-[11px]'
                        : 'min-w-[36px] min-h-[36px] sm:min-w-[44px] sm:min-h-[44px] px-1.5 sm:px-3 rounded-lg sm:rounded-xl text-[11px] sm:text-xs'
                    } font-sans font-semibold border transition-colors active:scale-95 ${
                      isPending
                        ? 'bg-[var(--gold-ink)] text-white dark:text-zinc-950 border-[var(--gold-ink)] shadow-xs'
                        : 'bg-paper-inset text-ink-secondary border-[var(--border-paper)] hover:text-ink-primary'
                    }`}
                  >
                    <Circle className={rail ? 'w-3 h-3 flex-shrink-0' : 'w-3.5 h-3.5 flex-shrink-0'} />
                    {!rail && <span className="hidden xs:inline">Pending</span>}
                  </button>
                </div>

                {/* Compact Icon Menu (allows adding/replacing/removing icon even when None) */}
                {onUpdateHabitIcon ? (
                  <div className="relative flex-shrink-0 flex justify-end" ref={openMenuHabitId === habit.id ? menuRef : undefined}>
                    <button
                      type="button"
                      onClick={() =>
                        setOpenMenuHabitId((prev) => (prev === habit.id ? null : habit.id))
                      }
                      aria-label={`Icon options for ${habit.name}`}
                      className={`${rail ? 'p-0.5' : 'p-1'} rounded-lg text-ink-muted hover:text-ink-primary hover:bg-paper-hover`}
                    >
                      <MoreVertical className="w-3.5 h-3.5" />
                    </button>

                    {openMenuHabitId === habit.id && (
                      <div className="absolute right-0 top-full mt-1 w-36 rounded-xl bg-paper-card border border-[var(--border-paper)] shadow-xl z-40 py-1 overflow-hidden">
                        <button
                          type="button"
                          onClick={() => {
                            setOpenMenuHabitId(null);
                            setPickerHabit(habit);
                          }}
                          className="w-full px-3 py-1.5 text-left text-xs font-sans flex items-center gap-2 text-ink-primary hover:bg-paper-hover"
                        >
                          <SmilePlus className="w-3.5 h-3.5 text-ink-secondary" />
                          <span>{iconDef ? 'Change icon' : 'Add icon'}</span>
                        </button>
                        {habit.iconMode !== 'none' && (
                          <button
                            type="button"
                            onClick={() => {
                              setOpenMenuHabitId(null);
                              onUpdateHabitIcon(habit.id, 'none', undefined);
                            }}
                            className="w-full px-3 py-1.5 text-left text-xs font-sans flex items-center gap-2 text-ink-secondary hover:bg-paper-hover"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Remove icon</span>
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                ) : (
                  <span className="w-6" />
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Lazy-Loaded Smart Icon Picker Modal */}
      {pickerHabit && onUpdateHabitIcon && (
        <React.Suspense fallback={null}>
          <HabitIconPickerModal
            isOpen={Boolean(pickerHabit)}
            habitName={pickerHabit.name}
            initialMode={pickerHabit.iconMode || 'auto'}
            initialIconName={pickerHabit.iconName}
            onClose={() => setPickerHabit(null)}
            onSelect={(mode, iconName) => {
              onUpdateHabitIcon(pickerHabit.id, mode, iconName);
            }}
          />
        </React.Suspense>
      )}
    </div>
  );
});

MonthlyAnalytics.displayName = 'MonthlyAnalytics';
