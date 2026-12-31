import React, { useState } from 'react';
import { Repeat2, Plus, Trash2, Check, Lock } from 'lucide-react';
import type { WeeklyTask, CategoryId } from '../types';
import { CATEGORIES } from '../types';
import { playCompleteSound, playResetSound } from '../utils/sound';

interface WeeklyRecurringTasksProps {
  weeklyTasks: WeeklyTask[];
  onAddWeeklyTask: (
    name: string,
    targetDays: number[],
    targetValue: number,
    category: CategoryId
  ) => void;
  onToggleDayCompleted: (taskId: string, dayIndex: number) => void;
  onDeleteWeeklyTask: (taskId: string) => void;
}

const DAY_LABELS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export const WeeklyRecurringTasks: React.FC<WeeklyRecurringTasksProps> = ({
  weeklyTasks,
  onAddWeeklyTask,
  onToggleDayCompleted,
  onDeleteWeeklyTask,
}) => {
  const [isAdding, setIsAdding] = useState(false);
  const [name, setName] = useState('');
  const [targetDays, setTargetDays] = useState<number[]>([0, 2, 4]); // Mon, Wed, Fri
  const [targetValue, setTargetValue] = useState(3);
  const [category, setCategory] = useState<CategoryId>('prod');

  const toggleTargetDay = (dayIdx: number) => {
    if (targetDays.includes(dayIdx)) {
      setTargetDays(targetDays.filter((d) => d !== dayIdx));
    } else {
      setTargetDays([...targetDays, dayIdx].sort());
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    onAddWeeklyTask(name.trim(), targetDays, Math.max(1, targetValue), category);
    setName('');
    setIsAdding(false);
  };

  return (
    <div className="paper-card bg-paper-card dark:bg-paper-darkcard rounded-2xl p-3 sm:p-5 xl:p-3 border border-[var(--border-paper)] shadow-luxury-card dark:shadow-luxury-dark flex flex-col">
      {/* Header */}
      <div className="flex items-center justify-between pb-1.5 sm:pb-2.5 xl:pb-1.5 xl:mb-2 border-b border-[var(--border-paper)] mb-1.5 sm:mb-2.5">
        <div className="flex items-center gap-2 sm:gap-2.5">
          <div className="p-1.5 sm:p-2 rounded-lg bg-purple-500/10 text-[var(--category-fitness-ink)] border border-purple-500/20">
            <Repeat2 className="w-4 h-4 sm:w-[18px] sm:h-[18px]" />
          </div>
          <div>
            <h3 className="font-serif font-bold text-base sm:text-lg text-ink-primary dark:text-ink-darkprimary leading-tight">
              Weekly Recurring Tasks
            </h3>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setIsAdding(!isAdding)}
          className="flex items-center gap-1.5 px-3 py-1 text-xs font-sans font-semibold rounded-xl bg-purple-500/10 hover:bg-purple-500/20 text-purple-700 dark:text-purple-300 border border-purple-500/25 transition-all shadow-xs active:scale-95"
        >
          <Plus className="w-4 h-4 text-[var(--category-fitness-ink)]" />
          <span>Add Weekly</span>
        </button>
      </div>

      {/* Add Form */}
      {isAdding && (
        <form
          onSubmit={handleSubmit}
          className="mb-4 p-4 rounded-xl border border-purple-500/30 bg-purple-50/20 dark:bg-purple-950/20 space-y-3 animate-in fade-in duration-150"
        >
          <input
            type="text"
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Strength Training Routine"
            className="w-full px-3 py-1.5 text-xs sm:text-sm rounded-lg border border-[var(--border-paper)] bg-paper-card text-ink-primary dark:text-ink-darkprimary focus:outline-none focus:ring-2 focus:ring-purple-500/50"
          />

          <div>
            <span className="text-[11px] text-ink-muted font-mono font-medium block mb-1">
              Active Schedule Days (Only these can be checked):
            </span>
            <div className="flex gap-1.5">
              {DAY_LABELS.map((label, idx) => {
                const isSelected = targetDays.includes(idx);
                return (
                  <button
                    key={label}
                    type="button"
                    onClick={() => toggleTargetDay(idx)}
                    className={`flex-1 py-1 text-xs font-mono font-bold rounded-lg border transition-colors ${
                      isSelected
                        ? 'bg-purple-600 text-white border-purple-600'
                        : 'bg-paper-card text-ink-secondary border-[var(--border-paper)]'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="flex-1 flex items-center gap-2">
              <span className="text-xs font-semibold text-ink-muted font-mono">Target/wk:</span>
              <input
                type="number"
                min={1}
                max={7}
                value={targetValue}
                onChange={(e) => setTargetValue(parseInt(e.target.value, 10) || 1)}
                className="w-16 px-2 py-1 text-xs sm:text-sm font-bold rounded-lg border border-[var(--border-paper)] bg-paper-card font-mono text-ink-primary dark:text-ink-darkprimary"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setIsAdding(false)}
              className="px-2.5 py-1 text-xs font-semibold text-ink-muted hover:text-ink-primary"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-3 py-1 text-xs font-bold rounded-lg bg-purple-600 hover:bg-purple-500 text-white transition-colors shadow-sm"
            >
              Save Routine
            </button>
          </div>
        </form>
      )}

      {/* List */}
      <div className="space-y-2.5 xl:space-y-1.5 max-h-[300px] overflow-y-auto pr-1">
        {weeklyTasks.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[var(--border-paper)] bg-paper-inset px-3 sm:px-4 py-2.5 sm:py-6 xl:py-3 text-center space-y-0.5 sm:space-y-1">
            <p className="font-serif text-xs sm:text-sm font-semibold text-ink-primary">No weekly routines yet</p>
            <p className="hidden sm:block text-xs text-ink-muted">Add a recurring schedule to lock target days per week.</p>
          </div>
        ) : (
          weeklyTasks.map((task) => {
            const cat = CATEGORIES[task.category] || CATEGORIES.prod;
            const completedCount = task.completedDays?.length || 0;
            const isMet = completedCount >= task.targetValue;

            return (
              <div
                key={task.id}
                className="p-2.5 xl:p-2 rounded-xl border border-[var(--border-paper)] bg-paper-inset hover:border-[var(--border-paper-strong)] hover:bg-paper-hover space-y-2 xl:space-y-1.5 group shadow-[0_1px_3px_rgba(0,0,0,0.03)] transition-all"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-serif font-medium text-xs sm:text-sm text-ink-primary dark:text-ink-darkprimary truncate">
                        {task.name}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 flex-shrink-0">
                    <span
                      className={`font-sans text-xs px-2 py-0.5 rounded-md font-bold ${
                        isMet
                          ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30'
                          : 'bg-paper-inset text-ink-secondary'
                      }`}
                    >
                      {completedCount}/{task.targetValue} Target
                    </span>
                    <button
                      type="button"
                      onClick={() => onDeleteWeeklyTask(task.id)}
                      title="Delete routine"
                      className="p-1 text-ink-muted hover:text-red-500 rounded-md transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Per-day pills: ONLY SELECTED TARGET DAYS ARE ALLOWED TO BE MARKED COMPLETE */}
                <div className="flex gap-1.5 pt-1">
                  {DAY_LABELS.map((dayLabel, idx) => {
                    const isTargetDay = task.targetDays?.includes(idx);
                    const isDone = task.completedDays?.includes(idx);

                    return (
                      <button
                        key={dayLabel}
                        type="button"
                        disabled={!isTargetDay}
                        title={
                          !isTargetDay
                            ? `Not scheduled for ${dayLabel} (Cannot mark complete)`
                            : isDone
                            ? `Marked complete on ${dayLabel}`
                            : `Click to mark complete for ${dayLabel}`
                        }
                        onClick={() => {
                          if (!isTargetDay) return;
                          if (isDone) playResetSound();
                          else playCompleteSound();
                          onToggleDayCompleted(task.id, idx);
                        }}
                        className={`flex-1 py-2 xl:py-1.5 xl:flex-row xl:justify-center text-xs font-sans font-bold rounded-lg border transition-all flex flex-col items-center gap-1 ${
                          isDone
                            ? 'bg-[#0284C7] text-white border-[#0284C7] shadow-sm font-bold cursor-pointer'
                            : isTargetDay
                            ? 'bg-paper-card text-ink-primary border-[var(--border-paper)] hover:border-[var(--border-paper-strong)] cursor-pointer'
                            : 'bg-paper-inset text-ink-muted border border-dashed border-[var(--border-paper)] cursor-not-allowed'
                        }`}
                      >
                        <span>{dayLabel}</span>
                        {isDone ? (
                          <Check className="w-3 h-3 stroke-[3]" />
                        ) : !isTargetDay ? (
                          <Lock className="w-2.5 h-2.5 text-ink-muted" />
                        ) : (
                          <span className="w-3 h-3 xl:hidden" />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
