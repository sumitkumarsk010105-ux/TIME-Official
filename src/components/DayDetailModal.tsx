import React from 'react';
import { X, CheckCircle2, XCircle, RotateCcw } from 'lucide-react';
import type { Habit, CellState } from '../types';
import { getEffectiveCellStatus, parseCreationDate } from '../utils/storage';
import { playCompleteSound, playMissedSound, playResetSound } from '../utils/sound';
import { useModalKeyboard } from '../utils/useModalKeyboard';

interface DayDetailModalProps {
  isOpen: boolean;
  onClose: () => void;
  day: number | null;
  monthName: string;
  monthKey: string;
  year: number;
  habits: Habit[];
  logs: Record<string, Record<number, CellState>>;
  onToggleHabitDay: (habitId: string, day: number, newState: CellState) => void;
  onBatchAction: (day: number, action: 'complete_all' | 'miss_all' | 'reset_all') => void;
}

export const DayDetailModal: React.FC<DayDetailModalProps> = ({
  isOpen,
  onClose,
  day,
  monthName,
  monthKey,
  year,
  habits,
  logs,
  onToggleHabitDay,
  onBatchAction,
}) => {
  useModalKeyboard(isOpen && day !== null, onClose, onClose);
  if (!isOpen || day === null) return null;

  const handleMarkAllComplete = () => {
    playCompleteSound();
    onBatchAction(day, 'complete_all');
  };

  const handleMarkAllMissed = () => {
    playMissedSound();
    onBatchAction(day, 'miss_all');
  };

  const handleResetAll = () => {
    playResetSound();
    onBatchAction(day, 'reset_all');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-lg max-h-[90vh] flex flex-col bg-paper-card dark:bg-paper-darkcard rounded-2xl shadow-2xl border border-[var(--border-paper)] text-ink-primary dark:text-ink-darkprimary overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-[var(--border-paper)] flex-shrink-0 bg-paper-inset">
          <div>
            <div className="flex items-center gap-2">
              <span className="font-mono text-xs px-2 py-0.5 rounded bg-[#D2AF26]/15 text-[#8A6D0B] dark:text-[#D2AF26] font-semibold border border-[#D2AF26]/35">
                DAY {day}
              </span>
              <h2 className="font-serif text-xl font-bold tracking-tight text-ink-primary dark:text-ink-darkprimary">
                Day {day} Schedule
              </h2>
            </div>
            <p className="text-xs text-ink-secondary dark:text-ink-darksecondary font-mono mt-0.5">
              {monthName} {day}, {year}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-ink-muted hover:text-ink-primary hover:bg-paper-hover transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Batch Actions Bar */}
        <div className="px-6 py-3 bg-paper-inset border-b border-[var(--border-paper)] flex items-center justify-between gap-2 flex-wrap flex-shrink-0">
          <span className="text-xs font-semibold uppercase tracking-wider text-ink-secondary dark:text-ink-darksecondary">
            Quick Actions:
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleMarkAllComplete}
              className="flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-lg bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-600 dark:text-cyan-400 border border-cyan-500/30 transition-all active:scale-95 shadow-sm"
            >
              <CheckCircle2 className="w-3.5 h-3.5 text-cyan-500" />
              All Done
            </button>
            <button
              type="button"
              onClick={handleMarkAllMissed}
              className="flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-lg bg-red-500/10 hover:bg-red-500/20 text-red-600 dark:text-red-400 border border-red-500/30 transition-all active:scale-95 shadow-sm"
            >
              <XCircle className="w-3.5 h-3.5 text-red-500" />
              All Missed
            </button>
            <button
              type="button"
              onClick={handleResetAll}
              className="flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-lg bg-paper-track hover:bg-paper-hover text-ink-secondary border border-[var(--border-paper)] transition-all active:scale-95 shadow-sm"
            >
              <RotateCcw className="w-3.5 h-3.5 text-ink-muted" />
              Reset
            </button>
          </div>
        </div>

        {/* Form Body - Scrollable */}
        <div className="flex-1 overflow-y-auto px-6 py-4 space-y-3">
          {habits.length === 0 ? (
            <p className="text-sm text-ink-muted py-6 text-center italic">
              No habits created for this month yet.
            </p>
          ) : (
            habits.map((habit, idx) => {
              const currentState = logs[habit.id]?.[day] || 'blank';
              const { isBeforeCreation } = getEffectiveCellStatus(
                habit,
                day,
                monthKey,
                logs[habit.id]?.[day]
              );
              const { createdDay, createdMonthKey } = parseCreationDate(habit.createdAt);

              return (
                <div
                  key={habit.id}
                  className="flex items-center justify-between p-3 rounded-xl border border-[var(--border-paper)] bg-paper-card hover:border-[var(--border-paper)] transition-colors shadow-sm"
                >
                  <div className="flex items-center gap-3 min-w-0 pr-2">
                    <span className="font-mono text-xs w-6 h-6 flex items-center justify-center rounded-full bg-paper-inset text-ink-secondary flex-shrink-0 font-medium">
                      #{idx + 1}
                    </span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-medium text-sm text-ink-primary dark:text-ink-darkprimary truncate">
                          {habit.name}
                        </span>
                      </div>
                      {isBeforeCreation && (
                        <p className="text-xs text-red-500 font-mono mt-0.5">
                          ✕ {createdMonthKey === monthKey ? `Created on Day ${createdDay}` : `Starts ${createdMonthKey}`} (Pre-habit date, not counted)
                        </p>
                      )}
                    </div>
                  </div>

                  {/* 3-State Cycle Control */}
                  <div className="flex items-center gap-1 flex-shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        const next: CellState = currentState === 'completed' ? 'blank' : 'completed';
                        if (next === 'completed') playCompleteSound();
                        else playResetSound();
                        onToggleHabitDay(habit.id, day, next);
                      }}
                      className={`px-2.5 py-1 text-xs font-semibold rounded-md border transition-all ${
                        currentState === 'completed'
                          ? 'bg-[var(--category-sleep-ink)] text-[var(--card-paper)] border-transparent'
                          : 'bg-paper-inset text-ink-muted hover:text-cyan-500 border-[var(--border-paper)]'
                      }`}
                    >
                      Done
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const next: CellState = currentState === 'missed' ? 'blank' : 'missed';
                        if (next === 'missed') playMissedSound();
                        else playResetSound();
                        onToggleHabitDay(habit.id, day, next);
                      }}
                      className={`px-2.5 py-1 text-xs font-semibold rounded-md border transition-all ${
                        currentState === 'missed'
                          ? 'bg-[var(--category-waste-ink)] text-[var(--card-paper)] border-transparent'
                          : 'bg-paper-inset text-ink-muted hover:text-red-500 border-[var(--border-paper)]'
                      }`}
                    >
                      Missed
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Modal Sticky Footer */}
        <div className="px-6 py-3 border-t border-[var(--border-paper)] bg-paper-inset flex items-center justify-end flex-shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-semibold uppercase tracking-wider bg-paper-action hover:bg-paper-action-hover text-[var(--card-paper)] rounded-xl transition-colors shadow-sm"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
