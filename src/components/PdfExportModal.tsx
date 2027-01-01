import React, { useState } from 'react';
import { X, FileDown, Printer, Grid, Table as TableIcon, Layers, Check } from 'lucide-react';
import { getTodayDateString } from '../utils/timelogStorage';
import { getTrustedNow } from '../utils/trustedTime';
import { useModalKeyboard } from '../utils/useModalKeyboard';

type ReportScope = 'month' | 'day';
type PresentationMode = 'circular' | 'tabular' | 'mixed';
type MonthSelection = 'specific' | 'compare_multiple' | 'range';
type DayMode = 'single' | 'range';

export type ExportReportConfig =
  | {
      scope: 'month';
      presentation: PresentationMode;
      selectionType: MonthSelection;
      selectedMonth: number;
      selectedYear: number;
      multipleMonths: number[];
      monthRangeStart: number;
      monthRangeEnd: number;
    }
  | {
      scope: 'day';
      presentation: 'tabular';
      dayMode: DayMode;
      singleDate: string;
      rangeStart: string;
      rangeEnd: string;
    };

interface PdfExportModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentMonthIndex: number;
  currentYear: number;
  onTriggerPrint: (config: ExportReportConfig) => void;
}

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

const SCOPES = [
  ['month', 'Monthly'],
  ['day', 'Daily'],
] as const;

const MONTH_SELECTIONS = [
  ['specific', 'Single Month'],
  ['compare_multiple', 'Compare Months'],
  ['range', 'Month Range'],
] as const;

const DAY_MODES = [
  ['single', 'Single Date'],
  ['range', 'Date Range'],
] as const;

const FORMATS = [
  ['circular', 'Circular Chart', Grid],
  ['tabular', 'Table', TableIcon],
  ['mixed', 'Both', Layers],
] as const;

const headingClass = 'block text-xs font-mono font-bold uppercase tracking-wider text-ink-secondary';
const panelClass = 'space-y-3 rounded-2xl border border-[var(--border-paper)] bg-paper-light p-3';
const inputClass = 'w-full min-w-0 rounded-xl border border-[var(--border-paper)] bg-paper-card p-2 text-xs font-medium';
const optionClass = 'min-w-0 rounded-xl border border-[var(--border-paper)] bg-paper-card p-2 text-center text-xs font-semibold text-ink-primary transition-colors hover:border-[var(--horo-lapis)] aria-pressed:border-[var(--horo-lapis)] aria-pressed:bg-[color-mix(in_srgb,var(--horo-lapis)_12%,var(--card-paper))]';

export const PdfExportModal: React.FC<PdfExportModalProps> = ({
  isOpen,
  onClose,
  currentMonthIndex,
  currentYear,
  onTriggerPrint,
}) => {
  const [scope, setScope] = useState<ReportScope>('month');
  const [presentation, setPresentation] = useState<PresentationMode>('circular');
  const [selectionType, setSelectionType] = useState<MonthSelection>('specific');
  const [selectedMonth, setSelectedMonth] = useState(currentMonthIndex);
  const [selectedYear, setSelectedYear] = useState(currentYear);
  const [multipleMonths, setMultipleMonths] = useState(() => {
    const firstMonth = Math.max(0, currentMonthIndex - 2);
    return Array.from({ length: currentMonthIndex - firstMonth + 1 }, (_, index) => firstMonth + index);
  });
  const [monthRangeStart, setMonthRangeStart] = useState(0);
  const [monthRangeEnd, setMonthRangeEnd] = useState(currentMonthIndex);

  const [dayMode, setDayMode] = useState<DayMode>('single');
  const [singleDate, setSingleDate] = useState(() => getTodayDateString());
  const [rangeStart, setRangeStart] = useState(() => {
    const date = getTrustedNow();
    date.setDate(date.getDate() - 6);
    return getTodayDateString(date);
  });
  const [rangeEnd, setRangeEnd] = useState(() => getTodayDateString());

  const handlePrint = () => {
    if (scope === 'month') {
      const safeYear = Math.max(1970, Math.min(9999, Math.floor(selectedYear) || currentYear));
      onTriggerPrint({
        scope, presentation, selectionType, selectedMonth, selectedYear: safeYear,
        multipleMonths, monthRangeStart, monthRangeEnd,
      });
    } else {
      onTriggerPrint({ scope, presentation: 'tabular', dayMode, singleDate, rangeStart, rangeEnd });
    }
    onClose();
  };

  useModalKeyboard(isOpen, onClose, handlePrint);

  if (!isOpen) return null;

  const toggleMonth = (month: number) => {
    setMultipleMonths((selected) => {
      if (!selected.includes(month)) return [...selected, month].sort((a, b) => a - b);
      return selected.length > 1 ? selected.filter((value) => value !== month) : selected;
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[color-mix(in_srgb,var(--bg-paper)_68%,transparent)] p-3 backdrop-blur-xs sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="report-export-title"
        className="relative flex max-h-[92vh] w-full max-w-xl flex-col overflow-hidden rounded-3xl border border-[var(--border-paper)] bg-paper-card text-ink-primary shadow-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        <header className="flex shrink-0 items-center justify-between border-b border-[var(--border-paper)] px-5 py-3.5 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="rounded-xl border border-[var(--border-paper)] bg-paper-light p-2">
              <FileDown className="h-5 w-5" />
            </div>
            <h2 id="report-export-title" className="font-serif text-lg font-bold">
              Export Report
            </h2>
          </div>
          <button type="button" aria-label="Close report options" onClick={onClose} className="rounded-xl p-1.5 text-ink-secondary hover:bg-paper-hover">
            <X className="h-5 w-5" />
          </button>
        </header>

        <div className="flex-1 space-y-4 overflow-y-auto p-4 sm:p-6">
          <div role="group" aria-label="Report period" className="grid grid-cols-2 gap-2">
            {SCOPES.map(([value, label]) => (
              <button key={value} type="button" aria-pressed={scope === value} onClick={() => setScope(value)} className={optionClass}>
                {label}
              </button>
            ))}
          </div>

          {scope === 'month' ? (
            <>
              <section className={panelClass} aria-labelledby="report-month-selection">
                <h3 id="report-month-selection" className={headingClass}>Month selection</h3>
                <div className="grid grid-cols-3 gap-2">
                  {MONTH_SELECTIONS.map(([value, label]) => (
                    <button key={value} type="button" aria-pressed={selectionType === value} onClick={() => setSelectionType(value)} className={optionClass}>
                      {label}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-2 gap-2">
                  {selectionType === 'specific' && (
                    <div className="space-y-1 text-xs font-medium">
                      <label htmlFor="report-month">Month</label>
                      <select id="report-month" value={selectedMonth} onChange={(event) => setSelectedMonth(Number(event.target.value))} className={inputClass}>
                        {MONTH_NAMES.map((name, index) => <option key={name} value={index}>{name}</option>)}
                      </select>
                    </div>
                  )}
                  <div className="space-y-1 text-xs font-medium">
                    <label htmlFor="report-year">Year</label>
                    <input id="report-year" type="number" min={1} max={9999} step={1} value={selectedYear || ''} required
                      onChange={(event) => setSelectedYear(event.target.valueAsNumber || 0)} className={inputClass} />
                  </div>
                </div>

                {selectionType === 'compare_multiple' && (
                  <div role="group" aria-label="Months to include" className="grid grid-cols-4 gap-1.5 sm:grid-cols-6">
                    {MONTH_NAMES.map((name, month) => (
                      <button
                        key={name}
                        type="button"
                        aria-label={name}
                        aria-pressed={multipleMonths.includes(month)}
                        onClick={() => toggleMonth(month)}
                        className={optionClass}
                      >
                        {multipleMonths.includes(month) && <Check aria-hidden="true" className="mr-0.5 inline h-3 w-3" />}
                        {name.slice(0, 3)}
                      </button>
                    ))}
                  </div>
                )}

                {selectionType === 'range' && (
                  <div className="grid grid-cols-2 gap-2">
                    <div className="space-y-1 text-xs font-medium">
                      <label htmlFor="report-start-month">Start Month</label>
                      <select id="report-start-month" value={monthRangeStart} onChange={(event) => setMonthRangeStart(Number(event.target.value))} className={inputClass}>
                        {MONTH_NAMES.map((name, index) => <option key={name} value={index}>{name}</option>)}
                      </select>
                    </div>
                    <div className="space-y-1 text-xs font-medium">
                      <label htmlFor="report-end-month">End Month</label>
                      <select id="report-end-month" value={monthRangeEnd} onChange={(event) => setMonthRangeEnd(Number(event.target.value))} className={inputClass}>
                        {MONTH_NAMES.map((name, index) => <option key={name} value={index}>{name}</option>)}
                      </select>
                    </div>
                  </div>
                )}
              </section>

              <section aria-labelledby="report-format" className="space-y-2">
                <h3 id="report-format" className={headingClass}>Report Format</h3>
                <div className="grid grid-cols-3 gap-2">
                  {FORMATS.map(([value, label, Icon]) => (
                    <button key={value} type="button" aria-pressed={presentation === value} onClick={() => setPresentation(value)} className={optionClass}>
                      <Icon aria-hidden="true" className="mx-auto mb-1 h-4 w-4" />
                      {label}
                    </button>
                  ))}
                </div>
              </section>
            </>
          ) : (
            <section className={panelClass} aria-labelledby="report-date-selection">
              <h3 id="report-date-selection" className={headingClass}>Date selection</h3>
              <div className="grid grid-cols-2 gap-2">
                {DAY_MODES.map(([value, label]) => (
                  <button key={value} type="button" aria-pressed={dayMode === value} onClick={() => setDayMode(value)} className={optionClass}>
                    {label}
                  </button>
                ))}
              </div>

              {dayMode === 'single' ? (
                <label className="block space-y-1 text-xs font-medium">
                  <span>Select Exact Date</span>
                  <input type="date" value={singleDate} onChange={(event) => event.target.value && setSingleDate(event.target.value)} className={inputClass} />
                </label>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  <label className="space-y-1 text-xs font-medium">
                    <span>Start Date</span>
                    <input type="date" value={rangeStart} onChange={(event) => event.target.value && setRangeStart(event.target.value)} className={inputClass} />
                  </label>
                  <label className="space-y-1 text-xs font-medium">
                    <span>End Date</span>
                    <input type="date" value={rangeEnd} onChange={(event) => event.target.value && setRangeEnd(event.target.value)} className={inputClass} />
                  </label>
                </div>
              )}
              <p className="text-xs text-ink-secondary">Daily reports use the Tabular Matrix format.</p>
            </section>
          )}
        </div>

        <footer className="flex shrink-0 items-center justify-between gap-3 border-t border-[var(--border-paper)] px-4 py-3.5 sm:px-6">
          <button type="button" onClick={onClose} className="rounded-xl px-3 py-2 text-xs font-semibold text-ink-secondary hover:bg-paper-hover">
            Cancel
          </button>
          <button type="button" onClick={handlePrint} disabled={scope === 'month' && (!Number.isInteger(selectedYear) || selectedYear < 1 || selectedYear > 9999)} className="flex items-center gap-2 rounded-xl bg-[var(--ink-primary)] px-4 py-2.5 text-xs font-bold text-[var(--card-paper)] transition-opacity hover:opacity-80 disabled:cursor-not-allowed disabled:opacity-50">
            <Printer className="h-4 w-4 shrink-0" />
            Export PDF
          </button>
        </footer>
      </div>
    </div>
  );
};
