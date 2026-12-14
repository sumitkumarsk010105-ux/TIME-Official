import React from 'react';
import type { Habit, HabitLog, TaskDeadline, WeeklyTask } from '../types';
import { CATEGORIES } from '../types';
import { getEffectiveCellStatus, getDaysInMonth, formatMonthKey, loadMonthData, parseMonthKey } from '../utils/storage';
import { RadialDialSvg } from './RadialDialSvg';
import type { ExportReportConfig } from './PdfExportModal';
import { TimeLogo } from './TimeLogo';

interface PrintableReportProps {
  config: ExportReportConfig | null;
  currentMonthName: string;
  currentYear: number;
  currentMonthIndex: number;
  monthKey: string;
  habits: Habit[];
  logs: HabitLog;
  deadlines: TaskDeadline[];
  weeklyTasks: WeeklyTask[];
  daysInMonth: number;
  username: string;
  forceVisible?: boolean;
}

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
];

const selectionLabels = { specific: 'Single Month', compare_multiple: 'Compare Months', range: 'Month Range' };
const formatLabels = { circular: 'Circular Chart', tabular: 'Table', mixed: 'Both' };

function resolveReportMonths(
  report: Extract<ExportReportConfig, { scope: 'month' }>,
): { monthIdx: number; year: number }[] {
  const year = report.selectedYear;
  switch (report.selectionType) {
    case 'specific':
      return [{ monthIdx: report.selectedMonth, year }];
    case 'compare_multiple':
      return report.multipleMonths.map((monthIdx) => ({ monthIdx, year }));
    case 'range': {
      const start = Math.min(report.monthRangeStart, report.monthRangeEnd);
      const end = Math.max(report.monthRangeStart, report.monthRangeEnd);
      return Array.from({ length: end - start + 1 }, (_, index) => ({ monthIdx: start + index, year }));
    }
  }
}

export const PrintableReport: React.FC<PrintableReportProps> = ({
  config,
  currentMonthName,
  currentYear,
  currentMonthIndex,
  monthKey,
  habits,
  logs,
  deadlines,
  weeklyTasks,
  daysInMonth,
  username,
  forceVisible = false,
}) => {
  const containerClass = `${forceVisible ? 'block' : 'hidden print-only'} p-8 text-black bg-white max-w-4xl mx-auto font-sans`;
  const activeConfig: ExportReportConfig = config || {
    scope: 'month',
    presentation: 'circular',
    selectionType: 'specific',
    selectedMonth: currentMonthIndex,
    selectedYear: currentYear,
    multipleMonths: [currentMonthIndex],
    monthRangeStart: 0,
    monthRangeEnd: currentMonthIndex,
  };

  if (activeConfig.scope === 'month') {
    const monthsList = resolveReportMonths(activeConfig);

    return (
      <div className={containerClass}>
        {/* Document Header */}
        <div className="border-b-2 border-stone-800 pb-4 mb-6 flex justify-between items-end">
          <div>
            <h1 className="flex items-center gap-2 font-serif text-3xl font-extrabold tracking-tight">
              <TimeLogo className="h-8 w-8 text-stone-900 shrink-0" decorative />
              TIME — Monthly Habit Report
            </h1>
            <p className="text-xs font-mono text-stone-600 mt-1">
              Archival Chronometer Record • User: <span className="font-bold text-black">{username}</span>
            </p>
          </div>
          <div className="text-right">
            <p className="font-serif text-2xl font-black">
              {monthsList.map((m) => `${MONTH_NAMES[m.monthIdx].slice(0, 3)} ${m.year}`).join(' · ')}
            </p>
            <p className="font-mono text-sm text-stone-500 uppercase tracking-wider">
              {selectionLabels[activeConfig.selectionType]} · {formatLabels[activeConfig.presentation]}
            </p>
          </div>
        </div>

        {/* Loop through each target month */}
        {monthsList.map(({ monthIdx, year }, mSeq) => {
          const mKey = formatMonthKey(year, monthIdx);
          const mDays = getDaysInMonth(year, monthIdx);
          const mData = mKey === monthKey ? { habits, logs } : loadMonthData(mKey, false);
          const { habits: mHabits, logs: mLogs } = mData;

          const numCharts = Math.max(1, Math.ceil(mHabits.length / 5));
          const charts: Habit[][] = [];
          for (let c = 0; c < numCharts; c++) {
            charts.push(mHabits.slice(c * 5, (c + 1) * 5));
          }

          return (
            <div key={`month-render-${mKey}-${mSeq}`} className={mSeq > 0 ? 'mt-10 pt-8 border-t-2 border-dashed border-stone-300' : ''}>
              <div className="flex items-center justify-between mb-4 pb-2 border-b border-stone-400">
                <h2 className="font-serif text-xl font-bold">
                  {MONTH_NAMES[monthIdx]} {year}
                </h2>
                <span className="font-mono text-xs text-stone-600 font-bold">
                  {mDays} Days · {mHabits.length} Habits
                </span>
              </div>

              {/* Presentation: Circular Dials */}
              {(activeConfig.presentation === 'circular' || activeConfig.presentation === 'mixed') && (
                <div className="mb-6">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-center">
                    {charts.map((chunk, idx) => (
                      <div key={`print-chart-${mKey}-${idx}`} className="p-4 border border-stone-300 rounded-2xl bg-stone-50/50 flex flex-col items-center">
                        <RadialDialSvg
                          chartIndex={idx}
                          totalCharts={charts.length}
                          habits={chunk}
                          logs={mLogs}
                          daysInMonth={mDays}
                          monthKey={mKey}
                        />
                        <div className="w-full mt-3 space-y-1">
                          {chunk.map((h, hIdx) => {
                            const cat = CATEGORIES[h.category] || CATEGORIES.prod;
                            return (
                              <div key={h.id} className="flex items-center justify-between text-xs font-mono border-b border-stone-200 py-0.5">
                                <span>{hIdx + 1}. {h.name}</span>
                                <span className="text-xs uppercase font-bold" style={{ color: cat.color }}>
                                  {cat.badge}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Presentation: Tabular Matrix */}
              {(activeConfig.presentation === 'tabular' || activeConfig.presentation === 'mixed') && (
                <div className="mb-6">
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs font-mono border-collapse border border-stone-300">
                      <thead>
                        <tr className="bg-stone-100">
                          <th className="border border-stone-300 p-1 text-left w-36">Habit</th>
                          <th className="border border-stone-300 p-1 text-left w-16">Category</th>
                          {Array.from({ length: mDays }, (_, i) => (
                            <th key={i + 1} className="border border-stone-300 p-0.5 text-center w-5">
                              {i + 1}
                            </th>
                          ))}
                          <th className="border border-stone-300 p-1 text-right w-10">%</th>
                        </tr>
                      </thead>
                      <tbody>
                        {mHabits.map((habit) => {
                          const cat = CATEGORIES[habit.category] || CATEGORIES.prod;
                          let habitDone = 0;
                          let habitTotal = 0;

                          return (
                            <tr key={habit.id}>
                              <td className="border border-stone-300 p-1 font-sans font-medium truncate max-w-[140px]">
                                {habit.name}
                              </td>
                              <td className="border border-stone-300 p-1 text-xs">
                                {cat.badge}
                              </td>
                              {Array.from({ length: mDays }, (_, i) => {
                                const day = i + 1;
                                const { status, isBeforeCreation } = getEffectiveCellStatus(
                                  habit,
                                  day,
                                  mKey,
                                  mLogs[habit.id]?.[day]
                                );
                                if (!isBeforeCreation) {
                                  habitTotal++;
                                  if (status === 'completed') habitDone++;
                                }

                                return (
                                  <td
                                    key={day}
                                    className={`border border-stone-300 p-0.5 text-center font-bold ${
                                      isBeforeCreation
                                        ? 'text-stone-300 bg-stone-50'
                                        : status === 'completed'
                                        ? 'bg-sky-100 text-sky-950 font-bold'
                                        : status === 'missed'
                                        ? 'bg-red-100 text-red-800'
                                        : 'text-stone-300'
                                    }`}
                                  >
                                    {isBeforeCreation ? '–' : status === 'completed' ? '✓' : status === 'missed' ? '✕' : '·'}
                                  </td>
                                );
                              })}
                              <td className="border border-stone-300 p-1 text-right font-bold tabular-nums">
                                {habitTotal > 0 ? Math.round((habitDone / habitTotal) * 100) : 0}%
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    );
  }

  const isSingle = activeConfig.dayMode === 'single';
  const [startDate, endDate] = isSingle ? [activeConfig.singleDate, activeConfig.singleDate] : [activeConfig.rangeStart, activeConfig.rangeEnd].sort();
  const startMonth = startDate.slice(0, 7);
  const endMonth = endDate.slice(0, 7);
  const monthKeys = new Set([monthKey, ...Object.keys(localStorage)
    .filter((key) => /^radial_journal_\d{4}-\d{2}$/.test(key))
    .map((key) => key.slice('radial_journal_'.length))]);
  const rows = new Map<string, { habit: Habit; completed: number; tracked: number; status: string }>();
  for (const key of [...monthKeys].sort()) {
    if (key < startMonth || key > endMonth) continue;
    const data = key === monthKey ? { habits, logs } : loadMonthData(key, false);
    const { year, monthIndex } = parseMonthKey(key);
    const first = key === startMonth ? Number(startDate.slice(8)) : 1;
    const last = key === endMonth ? Number(endDate.slice(8)) : getDaysInMonth(year, monthIndex);
    for (const habit of data.habits) {
      const row = rows.get(habit.id) ?? { habit, completed: 0, tracked: 0, status: 'Not yet tracked' };
      for (let day = first; day <= last; day++) {
        const { status, isBeforeCreation } = getEffectiveCellStatus(habit, day, key, data.logs[habit.id]?.[day]);
        if (isBeforeCreation) continue;
        row.tracked++;
        if (status === 'completed') row.completed++;
        row.status = status === 'completed' ? 'Completed' : status === 'missed' ? 'Missed' : 'Unmarked';
      }
      rows.set(habit.id, row);
    }
  }

  return (
    <div className={containerClass}>
      <div className="border-b-2 border-stone-800 pb-4 mb-6 flex justify-between items-end">
        <div>
          <h1 className="flex items-center gap-2 font-serif text-3xl font-extrabold tracking-tight">
            <TimeLogo className="h-8 w-8 text-stone-900 shrink-0" decorative />
            TIME — Daily Habit Verification Matrix
          </h1>
          <p className="text-xs font-mono text-stone-600 mt-1">
            Exact Daily Record • User: <span className="font-bold text-black">{username}</span>
          </p>
        </div>
        <div className="text-right">
          <p className="font-serif text-lg font-bold text-stone-900">
            {isSingle ? `Date: ${startDate}` : `Range: ${startDate} to ${endDate}`}
          </p>
          <p className="font-mono text-sm text-stone-500">Format: Table</p>
        </div>
      </div>

      <div className="mb-6">
        <h2 className="font-serif text-lg font-bold mb-3 border-b border-stone-300 pb-1">
          Detailed Habit Execution Table
        </h2>
        <table className="w-full text-xs font-mono border-collapse border border-stone-300">
          <thead>
            <tr className="bg-stone-100">
              <th className="border border-stone-300 p-2 text-left">Habit Name</th>
              <th className="border border-stone-300 p-2 text-left">Category</th>
              <th className="border border-stone-300 p-2 text-center">
                {isSingle ? `Status on ${activeConfig.singleDate}` : 'Execution within Range'}
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.size === 0 ? (
              <tr>
                <td colSpan={3} className="border border-stone-300 p-4 text-center italic text-stone-500">
                  No habits tracked in this period.
                </td>
              </tr>
            ) : (
              [...rows.values()].map(({ habit, completed, tracked, status }) => {
                const cat = CATEGORIES[habit.category] || CATEGORIES.prod;
                return (
                  <tr key={habit.id} className="border-b border-stone-200">
                    <td className="border border-stone-300 p-2 font-medium">{habit.name}</td>
                    <td className="border border-stone-300 p-2 text-stone-600">{cat.badge}</td>
                    <td className={`border border-stone-300 p-2 text-center font-bold ${isSingle ? 'text-sky-800' : 'text-stone-800'}`}>
                      {isSingle ? status : tracked ? `${completed}/${tracked} completed (${Math.round(completed / tracked * 100)}%)` : 'Not yet tracked'}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};
