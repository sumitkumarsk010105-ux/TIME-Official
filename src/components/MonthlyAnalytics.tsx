import React from 'react';
import { BarChart3 } from 'lucide-react';
import type { Habit, CellState } from '../types';
import { getEffectiveCellStatus } from '../utils/storage';

interface MonthlyAnalyticsProps {
  habits: Habit[];
  logs: Record<string, Record<number, CellState>>;
  daysInMonth: number;
  monthKey: string;
}

export const MonthlyAnalytics = React.memo<MonthlyAnalyticsProps>(({
  habits,
  logs,
  daysInMonth,
  monthKey,
}) => {
  // Memoized overall completion stats & habit metrics for performance
  const { habitStats, overallPercentage } = React.useMemo(() => {
    let trackableAll = 0;
    let completedAll = 0;

    const stats = habits.map((habit) => {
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
          trackableAll++;
          if (status === 'completed') {
            completedCount++;
            completedAll++;
          }
        }
      }

      const percentage =
        trackableCount > 0 ? Math.round((completedCount / trackableCount) * 100) : 0;

      return {
        habit,
        completedCount,
        trackableCount,
        percentage,
      };
    });

    const overallPct =
      trackableAll > 0 ? Math.round((completedAll / trackableAll) * 100) : 0;

    return { habitStats: stats, overallPercentage: overallPct };
  }, [habits, daysInMonth, monthKey, logs]);

  return (
    <div className="paper-card bg-paper-card dark:bg-paper-darkcard rounded-2xl p-4 sm:p-5 border border-[var(--border-paper)] flex flex-col">
      {/* Header with overall percentage badge */}
      <div className="flex items-center justify-between pb-3 border-b border-[var(--border-paper)] mb-3">
        <div className="flex items-center gap-2.5">
          <div className="p-2 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
            <BarChart3 className="w-4.5 h-4.5" />
          </div>
          <div>
            <h3 className="font-serif font-bold text-base sm:text-lg text-ink-primary leading-tight">
              Monthly Analytics
            </h3>
          </div>
        </div>

        {/* Overall Completion Badge */}
        <div className="flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-500/25 text-emerald-700 dark:text-emerald-300 font-sans text-xs sm:text-[13px] font-bold tracking-wide">
          <span>{overallPercentage}% Total</span>
        </div>
      </div>

      {/* Scrollable Habit Rows */}
      <div className="space-y-2.5 max-h-[300px] overflow-y-auto pr-1">
        {habitStats.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[var(--border-paper)] bg-paper-light/40 px-4 py-6 text-center space-y-1">
            <p className="font-serif text-sm font-semibold text-ink-primary">No habit data yet</p>
            <p className="text-xs sm:text-[13px] text-ink-secondary">Add a habit ring above to track completion percentages and streaks.</p>
          </div>
        ) : (
          habitStats.map(({ habit, completedCount, trackableCount, percentage }) => {
            return (
              <div
                key={habit.id}
                className="p-3 rounded-xl border border-[var(--border-paper)] bg-paper-light/50 space-y-2"
              >
                {/* Row Header */}
                <div className="flex items-center justify-between gap-2.5">
                  <div className="flex items-center gap-2 min-w-0 flex-1">
                    <span
                      className="w-2 h-2 rounded-full flex-shrink-0 bg-emerald-500"
                    />
                    <span className="font-serif font-semibold text-sm text-ink-primary truncate">
                      {habit.name}
                    </span>
                  </div>

                  <div className="flex items-center gap-2.5 flex-shrink-0 font-sans tabular-nums">
                    <span className="text-ink-secondary font-mono text-xs sm:text-[13px] font-semibold">
                      {completedCount}/{trackableCount}d
                    </span>
                    <span className="font-serif font-bold text-emerald-600 dark:text-emerald-400 w-11 text-right text-sm">
                      {percentage}%
                    </span>
                  </div>
                </div>

                {/* Progress bar */}
                <div className="h-2 w-full bg-[var(--border-paper)] rounded-full overflow-hidden relative">
                  <div
                    className="h-full rounded-full transition-all duration-500 bg-gradient-to-r from-emerald-600 to-teal-500"
                    style={{
                      width: `${percentage}%`,
                    }}
                  />
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
});

MonthlyAnalytics.displayName = 'MonthlyAnalytics';
