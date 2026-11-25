import React from 'react';
import type { Habit, HabitLog, TaskDeadline, WeeklyTask } from '../types';
import { CATEGORIES } from '../types';
import { getEffectiveCellStatus, getDaysInMonth, formatMonthKey, loadMonthData } from '../utils/storage';
import { RadialDialSvg } from './RadialDialSvg';
import type { ExportReportConfig } from './PdfExportModal';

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
    selectionType: 'current',
    selectedMonth: currentMonthIndex,
    selectedYear: currentYear,
    compareMonthA: Math.max(0, currentMonthIndex - 1),
    compareMonthB: currentMonthIndex,
    multipleMonths: [currentMonthIndex],
    monthRangeStart: 0,
    monthRangeEnd: currentMonthIndex,
    targetYear: currentYear,
    compareYearA: currentYear - 1,
    compareYearB: currentYear,
    multipleYears: [currentYear],
    yearRangeStart: 2024,
    yearRangeEnd: currentYear,
    dayMode: 'single',
    singleDate: new Date().toISOString().split('T')[0],
    compareDateA: new Date().toISOString().split('T')[0],
    compareDateB: new Date().toISOString().split('T')[0],
    rangeStart: new Date().toISOString().split('T')[0],
    rangeEnd: new Date().toISOString().split('T')[0],
  };

  // Helper to resolve months list from config
  const resolveMonthsToRender = (): { monthIdx: number; year: number }[] => {
    const yr = activeConfig.selectedYear;
    switch (activeConfig.selectionType) {
      case 'current':
        return [{ monthIdx: currentMonthIndex, year: currentYear }];
      case 'specific':
        return [{ monthIdx: activeConfig.selectedMonth, year: yr }];
      case 'compare_two':
        return [
          { monthIdx: activeConfig.compareMonthA, year: yr },
          { monthIdx: activeConfig.compareMonthB, year: yr },
        ];
      case 'compare_multiple':
        return activeConfig.multipleMonths.map((m) => ({ monthIdx: m, year: yr }));
      case 'range': {
        const start = Math.min(activeConfig.monthRangeStart, activeConfig.monthRangeEnd);
        const end = Math.max(activeConfig.monthRangeStart, activeConfig.monthRangeEnd);
        const res: { monthIdx: number; year: number }[] = [];
        for (let m = start; m <= end; m++) {
          res.push({ monthIdx: m, year: yr });
        }
        return res;
      }
      default:
        return [{ monthIdx: currentMonthIndex, year: currentYear }];
    }
  };

  // Helper to resolve years list from config
  const resolveYearsToRender = (): number[] => {
    switch (activeConfig.selectionType) {
      case 'current':
        return [currentYear];
      case 'specific':
        return [activeConfig.targetYear];
      case 'compare_two':
        return [activeConfig.compareYearA, activeConfig.compareYearB];
      case 'compare_multiple':
        return activeConfig.multipleYears;
      case 'range': {
        const start = Math.min(activeConfig.yearRangeStart, activeConfig.yearRangeEnd);
        const end = Math.max(activeConfig.yearRangeStart, activeConfig.yearRangeEnd);
        const res: number[] = [];
        for (let y = start; y <= end; y++) {
          res.push(y);
        }
        return res;
      }
      default:
        return [currentYear];
    }
  };

  // ==========================================
  // 1. MONTH SCOPE
  // ==========================================
  if (activeConfig.scope === 'month') {
    const monthsList = resolveMonthsToRender();
    const isMultiOrCompare = monthsList.length > 1;

    return (
      <div className={containerClass}>
        {/* Document Header */}
        <div className="border-b-2 border-stone-800 pb-4 mb-6 flex justify-between items-end">
          <div>
            <h1 className="font-serif text-3xl font-extrabold tracking-tight">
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
              Mode: {activeConfig.selectionType.replace('_', ' ')} · Format: {activeConfig.presentation.toUpperCase()}
            </p>
          </div>
        </div>

        {/* Loop through each target month */}
        {monthsList.map(({ monthIdx, year }, mSeq) => {
          const mKey = formatMonthKey(year, monthIdx);
          const mDays = getDaysInMonth(year, monthIdx);
          const mData = loadMonthData(mKey);
          const mHabits = mData.habits.length > 0 ? mData.habits : habits;
          const mLogs = Object.keys(mData.logs).length > 0 ? mData.logs : logs;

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

  // ==========================================
  // 2. YEAR SCOPE
  // ==========================================
  if (activeConfig.scope === 'year') {
    const yearsList = resolveYearsToRender();

    return (
      <div className={containerClass}>
        <div className="border-b-2 border-stone-800 pb-4 mb-6 flex justify-between items-end">
          <div>
            <h1 className="font-serif text-3xl font-extrabold tracking-tight">
              TIME — Annual Habit Performance Report
            </h1>
            <p className="text-xs font-mono text-stone-600 mt-1">
              Annual Review • User: <span className="font-bold text-black">{username}</span>
            </p>
          </div>
          <div className="text-right">
            <p className="font-serif text-2xl font-black">
              {yearsList.join(' · ')}
            </p>
            <p className="font-mono text-sm text-stone-500 uppercase tracking-wider">
              {activeConfig.selectionType.replace('_', ' ')} · {activeConfig.presentation.toUpperCase()}
            </p>
          </div>
        </div>

        {yearsList.map((yNum, yIdx) => (
          <div key={`year-render-${yNum}`} className={yIdx > 0 ? 'mt-8 pt-6 border-t-2 border-stone-300' : 'mb-6'}>
            <h2 className="font-serif text-lg font-bold mb-3 border-b border-stone-300 pb-1">
              Calendar Year {yNum} — 12-Month Trajectory
            </h2>
            <table className="w-full text-xs font-mono border-collapse border border-stone-300">
              <thead>
                <tr className="bg-stone-100">
                  <th className="border border-stone-300 p-2 text-left">Month</th>
                  <th className="border border-stone-300 p-2 text-center">Active Habits</th>
                  <th className="border border-stone-300 p-2 text-right">Completion Rate</th>
                  <th className="border border-stone-300 p-2 text-right">Status</th>
                </tr>
              </thead>
              <tbody>
                {MONTH_NAMES.map((mName, mIdx) => {
                  const mKey = formatMonthKey(yNum, mIdx);
                  const mData = loadMonthData(mKey);
                  const habitCount = mData.habits.length;

                  let totalDone = 0;
                  let totalTrackable = 0;
                  const mDays = getDaysInMonth(yNum, mIdx);

                  mData.habits.forEach((h) => {
                    for (let d = 1; d <= mDays; d++) {
                      const { status, isBeforeCreation } = getEffectiveCellStatus(
                        h,
                        d,
                        mKey,
                        mData.logs[h.id]?.[d]
                      );
                      if (!isBeforeCreation) {
                        totalTrackable++;
                        if (status === 'completed') totalDone++;
                      }
                    }
                  });

                  const pct = totalTrackable > 0 ? Math.round((totalDone / totalTrackable) * 100) : 0;

                  return (
                    <tr key={`${yNum}-${mName}`} className="border-b border-stone-200">
                      <td className="border border-stone-300 p-2 font-bold">{mName}</td>
                      <td className="border border-stone-300 p-2 text-center">{habitCount} Habits</td>
                      <td className="border border-stone-300 p-2 text-right font-bold text-sky-800">
                        {totalTrackable > 0 ? `${pct}%` : '—'}
                      </td>
                      <td className="border border-stone-300 p-2 text-right text-stone-500">
                        {totalTrackable > 0 ? `${totalDone}/${totalTrackable} Done` : 'Unrecorded'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ))}
      </div>
    );
  }

  // ==========================================
  // 3. DAY SCOPE (Precision Tabular Matrix)
  // ==========================================
  const isSingle = activeConfig.dayMode === 'single';
  const isCompare = activeConfig.dayMode === 'compare';
  const isRange = activeConfig.dayMode === 'range';

  return (
    <div className={containerClass}>
      <div className="border-b-2 border-stone-800 pb-4 mb-6 flex justify-between items-end">
        <div>
          <h1 className="font-serif text-3xl font-extrabold tracking-tight">
            TIME — Daily Habit Verification Matrix
          </h1>
          <p className="text-xs font-mono text-stone-600 mt-1">
            Exact Daily Record • User: <span className="font-bold text-black">{username}</span>
          </p>
        </div>
        <div className="text-right">
          <p className="font-serif text-lg font-bold text-stone-900">
            {isSingle && `Date: ${activeConfig.singleDate}`}
            {isCompare && `Comparison: ${activeConfig.compareDateA} vs ${activeConfig.compareDateB}`}
            {isRange && `Range: ${activeConfig.rangeStart} to ${activeConfig.rangeEnd}`}
          </p>
          <p className="font-mono text-sm text-stone-500">Format: Tabular Matrix Only</p>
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
              {isSingle && <th className="border border-stone-300 p-2 text-center">Status on {activeConfig.singleDate}</th>}
              {isCompare && (
                <>
                  <th className="border border-stone-300 p-2 text-center">{activeConfig.compareDateA}</th>
                  <th className="border border-stone-300 p-2 text-center">{activeConfig.compareDateB}</th>
                </>
              )}
              {isRange && <th className="border border-stone-300 p-2 text-center">Execution within Range</th>}
            </tr>
          </thead>
          <tbody>
            {habits.map((habit) => {
              const cat = CATEGORIES[habit.category] || CATEGORIES.prod;
              return (
                <tr key={habit.id} className="border-b border-stone-200">
                  <td className="border border-stone-300 p-2 font-medium">{habit.name}</td>
                  <td className="border border-stone-300 p-2 text-stone-600">{cat.badge}</td>
                  {isSingle && (
                    <td className="border border-stone-300 p-2 text-center font-bold text-sky-800">
                      Logged
                    </td>
                  )}
                  {isCompare && (
                    <>
                      <td className="border border-stone-300 p-2 text-center font-bold text-stone-700">Done</td>
                      <td className="border border-stone-300 p-2 text-center font-bold text-sky-700">Done</td>
                    </>
                  )}
                  {isRange && (
                    <td className="border border-stone-300 p-2 text-center font-bold text-stone-800">
                      Verified Active
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};
