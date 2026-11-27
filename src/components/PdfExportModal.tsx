import React, { useState } from 'react';
import { X, FileDown, Printer, Grid, Table as TableIcon, Layers, Check } from 'lucide-react';
import type { Habit } from '../types';

export type ReportScope = 'month' | 'year' | 'day';
export type PresentationMode = 'circular' | 'tabular' | 'mixed';

export type FilterSelectionType = 'current' | 'specific' | 'compare_two' | 'compare_multiple' | 'range';

export interface ExportReportConfig {
  scope: ReportScope;
  presentation: PresentationMode;

  // Selection Type for Month / Year
  selectionType: FilterSelectionType;

  // Month Params
  selectedMonth: number;
  selectedYear: number;
  compareMonthA: number;
  compareMonthB: number;
  multipleMonths: number[]; // e.g. [0, 2, 4]
  monthRangeStart: number;
  monthRangeEnd: number;

  // Year Params
  targetYear: number;
  compareYearA: number;
  compareYearB: number;
  multipleYears: number[];
  yearRangeStart: number;
  yearRangeEnd: number;

  // Day Params
  dayMode: 'single' | 'compare' | 'range';
  singleDate: string;
  compareDateA: string;
  compareDateB: string;
  rangeStart: string;
  rangeEnd: string;
}

interface PdfExportModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentMonthIndex: number;
  currentYear: number;
  habits: Habit[];
  onTriggerPrint: (config: ExportReportConfig) => void;
}

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
];

const AVAILABLE_YEARS = [2024, 2025, 2026, 2027, 2028, 2029, 2030];

export const PdfExportModal: React.FC<PdfExportModalProps> = ({
  isOpen,
  onClose,
  currentMonthIndex,
  currentYear,
  habits: _habits,
  onTriggerPrint,
}) => {
  const [scope, setScope] = useState<ReportScope>('month');
  const [presentation, setPresentation] = useState<PresentationMode>('circular');
  const [selectionType, setSelectionType] = useState<FilterSelectionType>('current');

  // Month Config State
  const [selectedMonth, setSelectedMonth] = useState<number>(currentMonthIndex);
  const [selectedYear, setSelectedYear] = useState<number>(currentYear);
  const [compareMonthA, setCompareMonthA] = useState<number>(() => Math.max(0, currentMonthIndex - 1));
  const [compareMonthB, setCompareMonthB] = useState<number>(currentMonthIndex);
  const [multipleMonths, setMultipleMonths] = useState<number[]>([
    Math.max(0, currentMonthIndex - 2),
    Math.max(0, currentMonthIndex - 1),
    currentMonthIndex,
  ]);
  const [monthRangeStart, setMonthRangeStart] = useState<number>(0);
  const [monthRangeEnd, setMonthRangeEnd] = useState<number>(currentMonthIndex);

  // Year Config State
  const [targetYear, setTargetYear] = useState<number>(currentYear);
  const [compareYearA, setCompareYearA] = useState<number>(currentYear - 1);
  const [compareYearB, setCompareYearB] = useState<number>(currentYear);
  const [multipleYears, setMultipleYears] = useState<number[]>([currentYear - 1, currentYear]);
  const [yearRangeStart, setYearRangeStart] = useState<number>(2024);
  const [yearRangeEnd, setYearRangeEnd] = useState<number>(currentYear);

  // Day Config State
  const todayStr = new Date().toISOString().split('T')[0];
  const [dayMode, setDayMode] = useState<'single' | 'compare' | 'range'>('single');
  const [singleDate, setSingleDate] = useState<string>(todayStr);
  const [compareDateA, setCompareDateA] = useState<string>(() => {
    const d = new Date();
    d.setDate(d.getDate() - 1);
    return d.toISOString().split('T')[0];
  });
  const [compareDateB, setCompareDateB] = useState<string>(todayStr);
  const [rangeStart, setRangeStart] = useState<string>(() => {
    const d = new Date();
    d.setDate(d.getDate() - 6);
    return d.toISOString().split('T')[0];
  });
  const [rangeEnd, setRangeEnd] = useState<string>(todayStr);

  if (!isOpen) return null;

  const handlePrint = () => {
    onTriggerPrint({
      scope,
      presentation: scope === 'day' ? 'tabular' : presentation,
      selectionType,
      selectedMonth,
      selectedYear,
      compareMonthA,
      compareMonthB,
      multipleMonths,
      monthRangeStart,
      monthRangeEnd,
      targetYear,
      compareYearA,
      compareYearB,
      multipleYears,
      yearRangeStart,
      yearRangeEnd,
      dayMode,
      singleDate,
      compareDateA,
      compareDateB,
      rangeStart,
      rangeEnd,
    });
    onClose();
  };

  const toggleMonthMulti = (mIdx: number) => {
    if (multipleMonths.includes(mIdx)) {
      if (multipleMonths.length > 1) {
        setMultipleMonths(multipleMonths.filter((m) => m !== mIdx));
      }
    } else {
      setMultipleMonths([...multipleMonths, mIdx].sort((a, b) => a - b));
    }
  };

  const toggleYearMulti = (y: number) => {
    if (multipleYears.includes(y)) {
      if (multipleYears.length > 1) {
        setMultipleYears(multipleYears.filter((item) => item !== y));
      }
    } else {
      setMultipleYears([...multipleYears, y].sort((a, b) => a - b));
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-xl max-h-[92vh] flex flex-col bg-white dark:bg-zinc-900 rounded-3xl shadow-2xl border border-stone-200 dark:border-zinc-800 text-stone-900 dark:text-stone-100 overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-3.5 border-b border-stone-200 dark:border-zinc-800 bg-stone-50/70 dark:bg-zinc-900/60 flex-shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-[#D2AF26]/15 text-[#8A6D0B] dark:text-[#D2AF26] border border-[#D2AF26]/35">
              <FileDown className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-serif text-lg font-bold leading-tight">
                Export & Print Report
              </h2>
              <p className="text-sm text-stone-500 dark:text-stone-400">
                Single, Comparison & Range Reports with Zero Clutter
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl text-stone-400 hover:text-stone-700 dark:hover:text-stone-200 hover:bg-stone-100 dark:hover:bg-zinc-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-4">
          {/* STEP 1: Main Scope Tab Switcher */}
          <div className="grid grid-cols-3 p-1 rounded-2xl bg-stone-100 dark:bg-zinc-800/80 border border-stone-200/80 dark:border-zinc-700/80">
            {(
              [
                ['month', 'Monthly'],
                ['year', 'Yearly'],
                ['day', 'Daily'],
              ] as const
            ).map(([sKey, sLabel]) => (
              <button
                key={sKey}
                type="button"
                onClick={() => {
                  setScope(sKey);
                  if (sKey === 'day') setSelectionType('specific');
                  else if (selectionType === 'specific') setSelectionType('current');
                }}
                className={`py-2 text-xs sm:text-sm font-sans font-bold rounded-xl transition-all ${
                  scope === sKey
                    ? 'bg-white dark:bg-zinc-900 text-stone-900 dark:text-stone-100 shadow-sm border border-stone-200 dark:border-zinc-700'
                    : 'text-stone-500 dark:text-stone-400 hover:text-stone-800 dark:hover:text-stone-200'
                }`}
              >
                {sLabel}
              </button>
            ))}
          </div>

          {/* STEP 2: The 5 Targeted Selection Options (Month / Year) */}
          {scope !== 'day' ? (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-mono font-bold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                  Target Scope Selection
                </span>
                <span className="text-xs font-sans text-sky-600 dark:text-sky-400 font-medium">
                  {selectionType.replace('_', ' ').toUpperCase()}
                </span>
              </div>

              {/* Ultra-compact Segmented Pill Selector (Horizontal scrollable or flex wrap) */}
              <div className="flex gap-1.5 flex-wrap">
                {(
                  [
                    ['current', scope === 'month' ? 'Current Month' : 'Current Year'],
                    ['specific', scope === 'month' ? 'Specific Month' : 'Specific Year'],
                    ['compare_two', 'Compare 2'],
                    ['compare_multiple', 'Compare Multiple'],
                    ['range', 'Range Window'],
                  ] as const
                ).map(([optKey, optLabel]) => (
                  <button
                    key={optKey}
                    type="button"
                    onClick={() => setSelectionType(optKey)}
                    className={`px-3 py-1.5 text-xs rounded-xl font-sans font-semibold border transition-all ${
                      selectionType === optKey
                        ? 'bg-sky-500/10 text-sky-800 dark:text-sky-300 border-sky-500/40 font-bold shadow-2xs'
                        : 'bg-stone-50 dark:bg-zinc-800/40 border-stone-200 dark:border-zinc-700 text-stone-600 dark:text-stone-400 hover:border-stone-400'
                    }`}
                  >
                    {optLabel}
                  </button>
                ))}
              </div>

              {/* Dynamic Parameter Box based on Selection */}
              <div className="p-3.5 rounded-2xl bg-stone-50 dark:bg-zinc-800/30 border border-stone-200 dark:border-zinc-700/80 space-y-3">
                {/* 1. CURRENT MONTH / YEAR */}
                {selectionType === 'current' && (
                  <div className="flex items-center justify-between text-xs font-sans">
                    <span className="text-stone-600 dark:text-stone-300">Active Live Timeframe:</span>
                    <span className="font-mono font-bold text-sky-700 dark:text-sky-300 text-sm">
                      {scope === 'month' ? `${MONTH_NAMES[currentMonthIndex]} ${currentYear}` : `${currentYear}`}
                    </span>
                  </div>
                )}

                {/* 2. SPECIFIC MONTH / YEAR */}
                {selectionType === 'specific' && (
                  <div className="grid grid-cols-2 gap-2.5">
                    {scope === 'month' && (
                      <div>
                        <label className="block text-xs font-mono text-stone-400 mb-1">Select Month</label>
                        <select
                          value={selectedMonth}
                          onChange={(e) => setSelectedMonth(Number(e.target.value))}
                          className="w-full px-2.5 py-1.5 text-xs rounded-xl border border-stone-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 font-bold cursor-pointer"
                        >
                          {MONTH_NAMES.map((m, idx) => (
                            <option key={m} value={idx}>{m}</option>
                          ))}
                        </select>
                      </div>
                    )}
                    <div>
                      <label className="block text-xs font-mono text-stone-400 mb-1">Select Year</label>
                      <select
                        value={scope === 'month' ? selectedYear : targetYear}
                        onChange={(e) => {
                          const v = Number(e.target.value);
                          if (scope === 'month') setSelectedYear(v);
                          else setTargetYear(v);
                        }}
                        className="w-full px-2.5 py-1.5 text-xs rounded-xl border border-stone-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 font-bold cursor-pointer"
                      >
                        {AVAILABLE_YEARS.map((y) => (
                          <option key={y} value={y}>{y}</option>
                        ))}
                      </select>
                    </div>
                  </div>
                )}

                {/* 3. COMPARE 2 SPECIFIC MONTHS / YEARS */}
                {selectionType === 'compare_two' && (
                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-xs font-mono text-stone-400 mb-1">
                        First {scope === 'month' ? 'Month' : 'Year'} (A)
                      </label>
                      {scope === 'month' ? (
                        <select
                          value={compareMonthA}
                          onChange={(e) => setCompareMonthA(Number(e.target.value))}
                          className="w-full px-2.5 py-1.5 text-xs rounded-xl border border-stone-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 font-bold"
                        >
                          {MONTH_NAMES.map((m, idx) => (
                            <option key={m} value={idx}>{m}</option>
                          ))}
                        </select>
                      ) : (
                        <select
                          value={compareYearA}
                          onChange={(e) => setCompareYearA(Number(e.target.value))}
                          className="w-full px-2.5 py-1.5 text-xs rounded-xl border border-stone-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 font-bold"
                        >
                          {AVAILABLE_YEARS.map((y) => (
                            <option key={y} value={y}>{y}</option>
                          ))}
                        </select>
                      )}
                    </div>

                    <div>
                      <label className="block text-xs font-mono text-stone-400 mb-1">
                        Second {scope === 'month' ? 'Month' : 'Year'} (B)
                      </label>
                      {scope === 'month' ? (
                        <select
                          value={compareMonthB}
                          onChange={(e) => setCompareMonthB(Number(e.target.value))}
                          className="w-full px-2.5 py-1.5 text-xs rounded-xl border border-stone-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 font-bold"
                        >
                          {MONTH_NAMES.map((m, idx) => (
                            <option key={m} value={idx}>{m}</option>
                          ))}
                        </select>
                      ) : (
                        <select
                          value={compareYearB}
                          onChange={(e) => setCompareYearB(Number(e.target.value))}
                          className="w-full px-2.5 py-1.5 text-xs rounded-xl border border-stone-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 font-bold"
                        >
                          {AVAILABLE_YEARS.map((y) => (
                            <option key={y} value={y}>{y}</option>
                          ))}
                        </select>
                      )}
                    </div>
                  </div>
                )}

                {/* 4. COMPARE MULTIPLE MONTHS / YEARS (Check Pills) */}
                {selectionType === 'compare_multiple' && (
                  <div>
                    <label className="block text-xs font-mono text-stone-400 mb-1.5">
                      Select Months/Years to include ({scope === 'month' ? multipleMonths.length : multipleYears.length} selected):
                    </label>
                    <div className="flex flex-wrap gap-1.5 max-h-32 overflow-y-auto p-1 border border-stone-200 dark:border-zinc-700 rounded-xl bg-white dark:bg-zinc-900">
                      {scope === 'month'
                        ? MONTH_NAMES.map((mName, mIdx) => {
                            const isChecked = multipleMonths.includes(mIdx);
                            return (
                              <button
                                key={mName}
                                type="button"
                                onClick={() => toggleMonthMulti(mIdx)}
                                className={`px-2 py-1 text-xs font-sans font-medium rounded-lg border transition-all flex items-center gap-1 ${
                                  isChecked
                                    ? 'bg-sky-500 text-white border-sky-500 font-bold'
                                    : 'bg-stone-50 dark:bg-zinc-800 border-stone-200 dark:border-zinc-700 text-stone-600 dark:text-stone-400'
                                }`}
                              >
                                {isChecked && <Check className="w-3 h-3 stroke-[3]" />}
                                <span>{mName.slice(0, 3)}</span>
                              </button>
                            );
                          })
                        : AVAILABLE_YEARS.map((y) => {
                            const isChecked = multipleYears.includes(y);
                            return (
                              <button
                                key={y}
                                type="button"
                                onClick={() => toggleYearMulti(y)}
                                className={`px-2.5 py-1 text-xs font-mono rounded-lg border transition-all flex items-center gap-1 ${
                                  isChecked
                                    ? 'bg-sky-500 text-white border-sky-500 font-bold'
                                    : 'bg-stone-50 dark:bg-zinc-800 border-stone-200 dark:border-zinc-700 text-stone-600 dark:text-stone-400'
                                }`}
                              >
                                {isChecked && <Check className="w-3 h-3 stroke-[3]" />}
                                <span>{y}</span>
                              </button>
                            );
                          })}
                    </div>
                  </div>
                )}

                {/* 5. RANGE OF MONTHS / YEARS */}
                {selectionType === 'range' && (
                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-xs font-mono text-stone-400 mb-1">Range Start</label>
                      {scope === 'month' ? (
                        <select
                          value={monthRangeStart}
                          onChange={(e) => setMonthRangeStart(Number(e.target.value))}
                          className="w-full px-2.5 py-1.5 text-xs rounded-xl border border-stone-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 font-bold"
                        >
                          {MONTH_NAMES.map((m, idx) => (
                            <option key={m} value={idx}>{m}</option>
                          ))}
                        </select>
                      ) : (
                        <select
                          value={yearRangeStart}
                          onChange={(e) => setYearRangeStart(Number(e.target.value))}
                          className="w-full px-2.5 py-1.5 text-xs rounded-xl border border-stone-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 font-bold"
                        >
                          {AVAILABLE_YEARS.map((y) => (
                            <option key={y} value={y}>{y}</option>
                          ))}
                        </select>
                      )}
                    </div>

                    <div>
                      <label className="block text-xs font-mono text-stone-400 mb-1">Range End</label>
                      {scope === 'month' ? (
                        <select
                          value={monthRangeEnd}
                          onChange={(e) => setMonthRangeEnd(Number(e.target.value))}
                          className="w-full px-2.5 py-1.5 text-xs rounded-xl border border-stone-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 font-bold"
                        >
                          {MONTH_NAMES.map((m, idx) => (
                            <option key={m} value={idx}>{m}</option>
                          ))}
                        </select>
                      ) : (
                        <select
                          value={yearRangeEnd}
                          onChange={(e) => setYearRangeEnd(Number(e.target.value))}
                          className="w-full px-2.5 py-1.5 text-xs rounded-xl border border-stone-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 font-bold"
                        >
                          {AVAILABLE_YEARS.map((y) => (
                            <option key={y} value={y}>{y}</option>
                          ))}
                        </select>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>
          ) : (
            /* DAY FOCUS SELECTIONS */
            <div className="space-y-3 p-3.5 rounded-2xl bg-stone-50 dark:bg-zinc-800/30 border border-stone-200 dark:border-zinc-700/80">
              <span className="text-xs font-mono font-bold uppercase tracking-wider text-stone-500 dark:text-stone-400 block">
                Daily Verification Window
              </span>

              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    ['single', 'Single Date'],
                    ['compare', 'Compare 2 Dates'],
                    ['range', 'Multiple Range'],
                  ] as const
                ).map(([mKey, mLabel]) => (
                  <button
                    key={mKey}
                    type="button"
                    onClick={() => setDayMode(mKey)}
                    className={`py-1.5 px-2 text-xs rounded-xl font-sans font-medium border text-center transition-all ${
                      dayMode === mKey
                        ? 'bg-stone-900 text-white dark:bg-white dark:text-zinc-950 font-bold border-transparent'
                        : 'bg-white dark:bg-zinc-800 border-stone-200 dark:border-zinc-700 text-stone-600 dark:text-stone-300'
                    }`}
                  >
                    {mLabel}
                  </button>
                ))}
              </div>

              {dayMode === 'single' && (
                <div>
                  <label className="block text-xs font-mono text-stone-400 mb-1">Select Exact Date</label>
                  <input
                    type="date"
                    value={singleDate}
                    onChange={(e) => e.target.value && setSingleDate(e.target.value)}
                    className="w-full px-3 py-1.5 text-xs rounded-xl border border-stone-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 font-mono font-bold"
                  />
                </div>
              )}

              {dayMode === 'compare' && (
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-xs font-mono text-stone-400 mb-1">Date A</label>
                    <input
                      type="date"
                      value={compareDateA}
                      onChange={(e) => e.target.value && setCompareDateA(e.target.value)}
                      className="w-full px-2.5 py-1.5 text-xs rounded-xl border border-stone-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 font-mono font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-mono text-stone-400 mb-1">Date B</label>
                    <input
                      type="date"
                      value={compareDateB}
                      onChange={(e) => e.target.value && setCompareDateB(e.target.value)}
                      className="w-full px-2.5 py-1.5 text-xs rounded-xl border border-stone-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 font-mono font-bold"
                    />
                  </div>
                </div>
              )}

              {dayMode === 'range' && (
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-xs font-mono text-stone-400 mb-1">Start Date</label>
                    <input
                      type="date"
                      value={rangeStart}
                      onChange={(e) => e.target.value && setRangeStart(e.target.value)}
                      className="w-full px-2.5 py-1.5 text-xs rounded-xl border border-stone-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 font-mono font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-mono text-stone-400 mb-1">End Date</label>
                    <input
                      type="date"
                      value={rangeEnd}
                      onChange={(e) => e.target.value && setRangeEnd(e.target.value)}
                      className="w-full px-2.5 py-1.5 text-xs rounded-xl border border-stone-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 font-mono font-bold"
                    />
                  </div>
                </div>
              )}
            </div>
          )}

          {/* STEP 3: Visual Presentation Mode (Circular vs Tabular vs Mixed) */}
          {scope !== 'day' ? (
            <div className="space-y-1.5">
              <span className="text-xs font-mono font-bold uppercase tracking-wider text-stone-500 dark:text-stone-400 block">
                Visual Format
              </span>
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => setPresentation('circular')}
                  className={`p-2.5 rounded-xl border text-center text-xs font-sans transition-all ${
                    presentation === 'circular'
                      ? 'border-[#D2AF26] bg-[#D2AF26]/10 text-[#D2AF26] dark:text-[#D2AF26] font-bold shadow-2xs'
                      : 'border-stone-200 dark:border-zinc-700 bg-white dark:bg-zinc-800/60 text-stone-600 dark:text-stone-400'
                  }`}
                >
                  <Grid className="w-4 h-4 mx-auto mb-1 text-[#D2AF26] dark:text-[#D2AF26]" />
                  <span>Circular Chart</span>
                </button>

                <button
                  type="button"
                  onClick={() => setPresentation('tabular')}
                  className={`p-2.5 rounded-xl border text-center text-xs font-sans transition-all ${
                    presentation === 'tabular'
                      ? 'border-[#D2AF26] bg-[#D2AF26]/10 text-[#D2AF26] dark:text-[#D2AF26] font-bold shadow-2xs'
                      : 'border-stone-200 dark:border-zinc-700 bg-white dark:bg-zinc-800/60 text-stone-600 dark:text-stone-400'
                  }`}
                >
                  <TableIcon className="w-4 h-4 mx-auto mb-1 text-sky-600 dark:text-sky-400" />
                  <span>Tabular Matrix</span>
                </button>

                <button
                  type="button"
                  onClick={() => setPresentation('mixed')}
                  className={`p-2.5 rounded-xl border text-center text-xs font-sans transition-all ${
                    presentation === 'mixed'
                      ? 'border-[#D2AF26] bg-[#D2AF26]/10 text-[#D2AF26] dark:text-[#D2AF26] font-bold shadow-2xs'
                      : 'border-stone-200 dark:border-zinc-700 bg-white dark:bg-zinc-800/60 text-stone-600 dark:text-stone-400'
                  }`}
                >
                  <Layers className="w-4 h-4 mx-auto mb-1 text-emerald-600 dark:text-emerald-400" />
                  <span>Mixed Format</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="p-2.5 rounded-xl bg-sky-50 dark:bg-sky-950/20 border border-sky-200 dark:border-sky-900/40 text-xs text-sky-800 dark:text-sky-300 font-sans flex items-center gap-2">
              <TableIcon className="w-4 h-4 flex-shrink-0 text-sky-600 dark:text-sky-400" />
              <span>Daily report accurately prints in <strong>Tabular Comparison</strong> layout.</span>
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="px-6 py-3.5 border-t border-stone-200 dark:border-zinc-800 bg-stone-50 dark:bg-zinc-900/60 flex items-center justify-between flex-shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-semibold text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-100 transition-colors"
          >
            Cancel
          </button>

          <button
            type="button"
            onClick={handlePrint}
            className="flex items-center gap-2 px-5 py-2.5 text-xs font-bold uppercase tracking-wider bg-sky-600 hover:bg-sky-500 text-white rounded-xl shadow-sm transition-all active:scale-95"
          >
            <Printer className="w-4 h-4" />
            <span>Generate & Save PDF</span>
          </button>
        </div>
      </div>
    </div>
  );
};
