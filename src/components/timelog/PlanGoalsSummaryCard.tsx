import React, { useMemo, useState } from 'react';
import { ListChecks, Target } from 'lucide-react';
import {
  type DailyPlanTask,
  type GoalItem,
  type TaskPriority,
  computeDaysRemaining,
} from '../../utils/dailyPlanStorage';
import { getTodayDateString } from '../../utils/timelogStorage';

interface PlanGoalsSummaryCardProps {
  dailyPlans: Record<string, DailyPlanTask[]>;
  goals: GoalItem[];
}

function fmtDur(mins: number): string {
  const safe = Math.max(0, Math.round(mins));
  if (safe === 0) return '0m';
  const h = Math.floor(safe / 60);
  const m = safe % 60;
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}

export const PlanGoalsSummaryCard: React.FC<PlanGoalsSummaryCardProps> = React.memo(({
  dailyPlans,
  goals,
}) => {
  const [range, setRange] = useState<'7' | '30' | 'all'>('7');

  const stats = useMemo(() => {
    const todayStr = getTodayDateString();
    const todayMs = new Date(`${todayStr}T12:00:00`).getTime();
    const windowDays = range === '7' ? 7 : range === '30' ? 30 : Infinity;

    const tasks: DailyPlanTask[] = [];
    Object.entries(dailyPlans || {}).forEach(([dateStr, list]) => {
      if (!Array.isArray(list)) return;
      if (windowDays !== Infinity) {
        const dMs = new Date(`${dateStr}T12:00:00`).getTime();
        const diffDays = (todayMs - dMs) / (24 * 60 * 60 * 1000);
        if (diffDays < -1 || diffDays >= windowDays) return;
      }
      tasks.push(...list);
    });

    const totalTasks = tasks.length;
    const completedTasks = tasks.filter((t) => t.completed).length;
    const pendingTasks = totalTasks - completedTasks;
    const completionPct = totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;

    const plannedMins = tasks.reduce((acc, t) => acc + (t.estimatedMinutes || 0), 0);
    const loggedMins = tasks.reduce((acc, t) => acc + (t.loggedMinutes || 0), 0);

    const byPriority: Record<TaskPriority, { total: number; done: number }> = {
      high: { total: 0, done: 0 },
      medium: { total: 0, done: 0 },
      low: { total: 0, done: 0 },
    };
    tasks.forEach((t) => {
      const p: TaskPriority = t.priority === 'high' || t.priority === 'low' ? t.priority : 'medium';
      byPriority[p].total++;
      if (t.completed) byPriority[p].done++;
    });

    const safeGoals = Array.isArray(goals) ? goals : [];
    const goalsCompleted = safeGoals.filter((g) => g.completed).length;
    const goalsOverdue = safeGoals.filter(
      (g) => !g.completed && computeDaysRemaining(g.targetDate, todayStr) < 0
    ).length;
    const goalsActive = safeGoals.length - goalsCompleted;
    const goalsAvgProgress =
      safeGoals.length > 0
        ? Math.round(safeGoals.reduce((acc, g) => acc + (g.progress || 0), 0) / safeGoals.length)
        : 0;

    return {
      totalTasks,
      completedTasks,
      pendingTasks,
      completionPct,
      plannedMins,
      loggedMins,
      byPriority,
      goalsTotal: safeGoals.length,
      goalsActive,
      goalsCompleted,
      goalsOverdue,
      goalsAvgProgress,
    };
  }, [dailyPlans, goals, range]);

  const priorityRows: { key: TaskPriority; label: string; dotClass: string; barClass: string }[] = [
    { key: 'high', label: 'High (Most Important)', dotClass: 'bg-[var(--category-waste-mark)]', barClass: 'bg-[var(--category-waste-mark)]' },
    { key: 'medium', label: 'Normal', dotClass: 'bg-[var(--gold-logo-mid)]', barClass: 'bg-[var(--gold-logo-mid)]' },
    { key: 'low', label: 'Low (Least Important)', dotClass: 'bg-[var(--category-sleep-mark)]', barClass: 'bg-[var(--category-sleep-mark)]' },
  ];

  return (
    <section className="paper-card w-full min-w-0 overflow-hidden rounded-2xl p-3 sm:p-4 xl:p-3.5 xl:h-full xl:flex xl:flex-col xl:justify-between bg-paper-card border border-[var(--border-paper)] shadow-sm space-y-3 xl:space-y-2 text-ink-primary">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="min-w-0">
          <h3 className="font-serif text-lg sm:text-xl xl:text-lg font-bold tabular-nums text-ink-primary flex items-center gap-2">
            <ListChecks className="w-4 h-4 text-[var(--gold-ink)] flex-shrink-0" />
            <span>To-Do &amp; Goals Summary</span>
          </h3>
          <p className="text-[11px] font-mono text-ink-secondary mt-0.5">
            Completion rate by priority &amp; active goal health
          </p>
        </div>

        <div className="inline-flex p-0.5 rounded-xl bg-paper-track border border-[var(--border-paper)] self-start">
          {(
            [
              ['7', '7D'],
              ['30', '30D'],
              ['all', 'All'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setRange(key)}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-mono font-semibold transition-all ${
                range === key
                  ? 'bg-paper-card text-ink-primary shadow-sm'
                  : 'text-ink-secondary hover:text-ink-primary'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Top KPI strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        <div className="p-2 sm:p-2.5 xl:p-2 rounded-xl border border-[var(--border-paper)] bg-paper-inset">
          <p className="text-[10px] xl:text-[11px] font-mono uppercase tracking-wider text-ink-secondary">
            To-Do Done
          </p>
          <p className="font-mono text-lg sm:text-xl font-bold tabular-nums text-ink-primary mt-0.5">
            {stats.completionPct}%
          </p>
          <p className="text-[10px] xl:text-[11px] font-mono text-ink-secondary">
            {stats.completedTasks}/{stats.totalTasks} · {stats.pendingTasks} left
          </p>
        </div>

        <div className="p-2 sm:p-2.5 xl:p-2 rounded-xl border border-[var(--border-paper)] bg-paper-inset">
          <p className="text-[10px] xl:text-[11px] font-mono uppercase tracking-wider text-ink-secondary">
            Focus Logged
          </p>
          <p className="font-mono text-lg sm:text-xl font-bold tabular-nums text-[var(--category-prod-ink)] mt-0.5">
            {fmtDur(stats.loggedMins)}
          </p>
          <p className="text-[10px] xl:text-[11px] font-mono text-ink-secondary">
            of {fmtDur(stats.plannedMins)} planned
          </p>
        </div>

        <div className="p-2 sm:p-2.5 xl:p-2 rounded-xl border border-[var(--border-paper)] bg-paper-inset">
          <p className="text-[10px] xl:text-[11px] font-mono uppercase tracking-wider text-ink-secondary flex items-center gap-1">
            <Target className="w-3 h-3 text-[var(--gold-ink)]" />
            <span>Goals</span>
          </p>
          <p className="font-mono text-lg sm:text-xl font-bold tabular-nums text-ink-primary mt-0.5">
            {stats.goalsCompleted}/{stats.goalsTotal}
          </p>
          <p className="text-[10px] xl:text-[11px] font-mono text-ink-secondary">
            {stats.goalsActive} active{stats.goalsOverdue > 0 ? ` · ${stats.goalsOverdue} overdue` : ''}
          </p>
        </div>

        <div className="p-2 sm:p-2.5 xl:p-2 rounded-xl border border-[var(--border-paper)] bg-paper-inset">
          <p className="text-[10px] xl:text-[11px] font-mono uppercase tracking-wider text-ink-secondary">
            Avg Goal %
          </p>
          <p className="font-mono text-lg sm:text-xl font-bold tabular-nums text-ink-primary mt-0.5">
            {stats.goalsAvgProgress}%
          </p>
          <p className="text-[10px] xl:text-[11px] font-mono text-ink-secondary">
            across all goals
          </p>
        </div>
      </div>

      {/* Priority Completion Breakdown */}
      <div className="space-y-2 xl:space-y-1.5">
        <p className="text-[10px] xl:text-[11px] font-mono uppercase tracking-wider font-semibold text-ink-secondary">
          Completion by Priority
        </p>
        {priorityRows.map((row) => {
          const item = stats.byPriority[row.key];
          const pct = item.total > 0 ? Math.round((item.done / item.total) * 100) : 0;
          return (
            <div key={row.key} className="space-y-1">
              <div className="flex items-center justify-between text-xs font-sans">
                <span className="inline-flex items-center gap-2 text-ink-primary font-medium">
                  <span className={`w-2 h-2 rounded-full ${row.dotClass}`} />
                  {row.label}
                </span>
                <span className="font-mono text-[11px] text-ink-secondary">
                  {item.done}/{item.total} ({pct}%)
                </span>
              </div>
              <div className="h-2 w-full rounded-full bg-paper-track overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${row.barClass}`}
                  style={{ width: `${pct}%` }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
});
