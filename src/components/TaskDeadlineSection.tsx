import React, { useState } from 'react';
import { CheckSquare, Square, Plus, Trash2, CalendarClock } from 'lucide-react';
import type { TaskDeadline, CategoryId } from '../types';
import { CATEGORIES } from '../types';
import { playCompleteSound, playResetSound } from '../utils/sound';

interface TaskDeadlineSectionProps {
  deadlines: TaskDeadline[];
  daysInMonth: number;
  monthName: string;
  onAddDeadline: (title: string, dueDay: number, category: CategoryId) => void;
  onToggleDeadline: (id: string) => void;
  onDeleteDeadline: (id: string) => void;
}

export const TaskDeadlineSection: React.FC<TaskDeadlineSectionProps> = ({
  deadlines,
  daysInMonth,
  monthName,
  onAddDeadline,
  onToggleDeadline,
  onDeleteDeadline,
}) => {
  const [isAdding, setIsAdding] = useState(false);
  const [title, setTitle] = useState('');
  const [dueDay, setDueDay] = useState(15);
  const [category, setCategory] = useState<CategoryId>('prod');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    onAddDeadline(title.trim(), Math.min(Math.max(1, dueDay), daysInMonth), category);
    setTitle('');
    setIsAdding(false);
  };

  const handleToggle = (id: string, currentCompleted: boolean) => {
    if (!currentCompleted) playCompleteSound();
    else playResetSound();
    onToggleDeadline(id);
  };

  return (
    <div className="paper-card bg-paper-card dark:bg-paper-darkcard rounded-2xl p-4 sm:p-5 border border-stone-300 dark:border-zinc-700/80 shadow-luxury-card dark:shadow-luxury-dark flex flex-col">
      {/* Header */}
      <div className="flex items-center justify-between pb-2.5 border-b border-stone-200 dark:border-zinc-700 mb-2.5">
        <div className="flex items-center gap-2.5">
          <div className="p-2 rounded-lg bg-sky-500/10 text-sky-700 dark:text-sky-300 border border-sky-500/25">
            <CalendarClock className="w-4.5 h-4.5" />
          </div>
          <div>
            <h3 className="font-serif font-bold text-base sm:text-lg text-ink-primary dark:text-ink-darkprimary leading-tight">
              Tasks & Deadlines
            </h3>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setIsAdding(!isAdding)}
          className="flex items-center gap-1.5 px-3 py-1 text-xs font-sans font-semibold rounded-xl bg-sky-500/10 hover:bg-sky-500/20 text-sky-700 dark:text-sky-300 border border-sky-500/25 transition-all shadow-xs active:scale-95"
        >
          <Plus className="w-4 h-4" />
          <span>Add Task</span>
        </button>
      </div>

      {/* Add Task Form */}
      {isAdding && (
        <form
          onSubmit={handleSubmit}
          className="mb-4 p-4 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-zinc-900/60 space-y-3 animate-in fade-in duration-150"
        >
          <input
            type="text"
            autoFocus
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Submit Quarterly Tax Review"
            className="w-full px-3 py-1.5 text-xs sm:text-sm rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-ink-primary dark:text-ink-darkprimary focus:outline-none focus:ring-1 focus:ring-stone-400 font-sans"
          />
          <div className="flex items-center gap-3">
            <div className="flex-1 flex items-center gap-2">
              <span className="text-xs font-semibold text-stone-600 dark:text-stone-300 font-sans">Due Day:</span>
              <input
                type="number"
                min={1}
                max={daysInMonth}
                value={dueDay}
                onChange={(e) => setDueDay(parseInt(e.target.value, 10) || 1)}
                className="w-16 px-2 py-1 text-xs sm:text-sm font-bold rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 font-mono text-ink-primary dark:text-ink-darkprimary"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setIsAdding(false)}
              className="px-2.5 py-1 text-xs font-semibold text-stone-500 hover:text-stone-700 dark:hover:text-stone-300 font-sans"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-3 py-1 text-xs font-sans font-bold rounded-lg bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-950 transition-colors shadow-sm"
            >
              Save Deadline
            </button>
          </div>
        </form>
      )}

      {/* Scrollable list */}
      <div className="space-y-2 max-h-[260px] overflow-y-auto pr-1">
        {deadlines.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[var(--border-paper)] bg-paper-light/40 px-4 py-6 text-center space-y-1">
            <p className="font-serif text-sm font-semibold text-ink-primary">No deadlines scheduled</p>
            <p className="text-xs text-ink-muted">Use Add Task to set key milestones for {monthName}.</p>
          </div>
        ) : (
          deadlines.map((item) => {
            const cat = CATEGORIES[item.category] || CATEGORIES.prod;

            return (
              <div
                key={item.id}
                className="group flex items-center justify-between p-2.5 rounded-xl border border-stone-200 dark:border-zinc-700/80 bg-stone-50 dark:bg-zinc-800/50 hover:border-stone-300 dark:hover:border-zinc-600 hover:dark:bg-zinc-800/80 transition-all shadow-sm"
              >
                <div
                  className="flex items-center gap-2.5 min-w-0 flex-1 cursor-pointer pr-2"
                  onClick={() => handleToggle(item.id, item.completed)}
                >
                  <button
                    type="button"
                    className="text-stone-700 dark:text-stone-300 focus:outline-none flex-shrink-0"
                  >
                    {item.completed ? (
                      <CheckSquare className="w-4 h-4 text-[#0284C7]" />
                    ) : (
                      <Square className="w-4 h-4 text-stone-400" />
                    )}
                  </button>

                  <div className="min-w-0 flex-1">
                    <p
                      className={`text-xs sm:text-sm font-serif font-medium truncate ${
                        item.completed
                          ? 'line-through text-stone-400 dark:text-stone-500'
                          : 'text-ink-primary dark:text-ink-darkprimary'
                      }`}
                    >
                      {item.title}
                    </p>
                    <div className="flex items-center gap-2 mt-0.5">
                      <span className="font-sans text-xs text-stone-500 dark:text-stone-400 font-medium">
                        Due: Day {item.dueDay}
                      </span>
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onDeleteDeadline(item.id)}
                  title="Delete deadline"
                  className="p-1 text-zinc-400 hover:text-red-500 rounded-md transition-colors opacity-0 group-hover:opacity-100 flex-shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
