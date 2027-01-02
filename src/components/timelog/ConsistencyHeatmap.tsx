import React, { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Flame } from 'lucide-react';
import type { Activity } from '../../types/timelog';
import { formatToDDMMYYYY } from '../../utils/timelogStorage';
import { buildCurrentYearHeatmap, intensityLevel, type YearHeatmapSummary } from '../../utils/yearHeatmapWallpaper';

interface ConsistencyHeatmapProps {
  today: string;
  currentDate: string;
  activities: Activity[];
  syncRevision?: number;
}

type DayCell = YearHeatmapSummary['cells'][number];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function fmtHoursShort(mins: number): string {
  const safe = Math.max(0, Math.round(mins));
  if (safe === 0) return '0h';
  const h = Math.floor(safe / 60);
  const m = safe % 60;
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}

const HEATMAP_COLORS = [
  'var(--heatmap-0)',
  'var(--heatmap-1)',
  'var(--heatmap-2)',
  'var(--heatmap-3)',
  'var(--heatmap-4)',
];

export const ConsistencyHeatmap: React.FC<ConsistencyHeatmapProps> = React.memo(({
  today,
  currentDate,
  activities,
  syncRevision = 0,
}) => {
  const currentYear = Number(today.slice(0, 4));
  const [year, setYear] = useState(currentYear);
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const changeYear = (next: number) => {
    setSelectedDate(null);
    setYear(next);
  };

  const [phone, setPhone] = useState(() => window.matchMedia('(max-width: 767px)').matches);
  React.useEffect(() => {
    const media = window.matchMedia('(max-width: 767px)');
    const resize = () => setPhone(media.matches);
    media.addEventListener('change', resize);
    return () => media.removeEventListener('change', resize);
  }, []);

  // The app's trusted midnight handler updates today even when the diary is on an older date.
  const through = year === currentYear ? today : `${year}-12-31`;
  const { weeks, cells, activeDays, currentStreak, avgProdMins, monthMarkers } = useMemo(() => {
    const summary = buildCurrentYearHeatmap(currentDate, activities, through);
    const { cells, dayOfYear, activeDays, totalProdMinutes } = summary;
    let end = dayOfYear - 1;
    // Give today time to fill in. Completed years always end on December 31.
    if (year === currentYear && cells[end].prodMins === 0) end--;
    let currentStreak = 0;
    while (end >= 0 && cells[end--].prodMins > 0) currentStreak++;

    const offset = cells[0].dayOfWeek;
    const weeks = Array.from({ length: Math.ceil((offset + cells.length) / 7) },
      () => Array<DayCell | null>(7).fill(null));
    cells.forEach((cell, index) => {
      weeks[Math.floor((offset + index) / 7)][cell.dayOfWeek] = cell;
    });

    const monthMarkers: { colIndex: number; label: string }[] = [];
    weeks.forEach((week, colIndex) => {
      const first = week.find(cell => cell !== null);
      if (first && first.month === monthMarkers.length) {
        monthMarkers.push({ colIndex, label: MONTHS[first.month] });
      }
    });

    return {
      weeks, cells, activeDays, currentStreak, monthMarkers,
      avgProdMins: Math.round(totalProdMinutes / dayOfYear),
    };
  }, [through, currentDate, activities, syncRevision, year, currentYear]);
  const selectedCell = selectedDate && cells.find(cell => cell.date === selectedDate);

  // Split only between whole weeks so weekday alignment stays the same.
  const rowSize = phone ? Math.ceil(weeks.length / 2) : weeks.length;
  const rows = weeks.length > rowSize ? [0, rowSize] : [0];

  return (
    <section className="heatmap-card paper-card w-full min-w-0 overflow-hidden rounded-2xl p-3 sm:p-4 bg-paper-card border border-[var(--border-paper)] shadow-sm space-y-2.5 text-ink-primary">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="min-w-0">
          <h3 className="font-serif text-base sm:text-lg font-bold text-ink-primary flex items-center gap-2">
            <Flame className="w-4 h-4 text-emerald-600 dark:text-emerald-400 flex-shrink-0" />
            <span>Consistency Heatmap</span>
          </h3>
          <p className="text-[11px] font-mono text-ink-secondary mt-0.5">
            {currentStreak}-day streak · {activeDays} active days · Avg {fmtHoursShort(avgProdMins)}/day
          </p>
        </div>

        <div role="group" aria-label="Heatmap year"
          className="inline-flex items-center p-0.5 rounded-xl bg-paper-track border border-[var(--border-paper)] self-start">
          <button
            type="button"
            aria-label="Previous year"
            disabled={year <= 1000}
            onClick={() => changeYear(year - 1)}
            className="p-1.5 rounded-lg text-ink-secondary hover:text-ink-primary disabled:opacity-40"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span aria-live="polite" className="px-1.5 font-mono text-xs font-semibold tabular-nums">{year}</span>
          <button
            type="button"
            aria-label="Next year"
            disabled={year >= currentYear}
            onClick={() => changeYear(year + 1)}
            className="p-1.5 rounded-lg text-ink-secondary hover:text-ink-primary disabled:opacity-40"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Scrollable Heatmap Grid (never shakes mobile page!) */}
      <div className="w-full max-w-full overflow-x-auto overscroll-x-contain pb-1">
        {rows.map(start => (
          <div key={start} className="heatmap-grid heatmap-year inline-flex flex-col gap-1 min-w-max">
            {/* Month labels */}
            <div className="heatmap-months flex items-center gap-1 pl-7 h-3.5 text-[10px] font-mono text-ink-secondary relative">
              {weeks.slice(start, start + rowSize).map((_, idx) => {
                const col = start + idx;
                const marker = monthMarkers.find(m => m.colIndex === col);
                const crowded = phone && (idx >= rowSize - 2 ||
                  monthMarkers.some(m => m.colIndex > col && m.colIndex < col + 3));
                return (
                  <div key={idx} className="w-3 flex-shrink-0 overflow-visible whitespace-nowrap">
                    {marker && !crowded ? marker.label : ''}
                  </div>
                );
              })}
            </div>

            <div className="heatmap-weeks flex gap-1">
              {/* Date.getDay() starts each column on Sunday. */}
              <div className="heatmap-days grid font-mono text-[11px] text-ink-secondary select-none">
                <span>Sun</span>
                <span className="row-start-3">Tue</span>
                <span className="row-start-5">Thu</span>
                <span className="row-start-7">Sat</span>
              </div>

              {weeks.slice(start, start + rowSize).map((week, wIdx) => (
                <div key={wIdx} className="heatmap-week flex flex-col gap-1">
                  {week.map((cell, dIdx) =>
                    cell ? (
                      <button
                        key={cell.date}
                        type="button"
                        onClick={() => setSelectedDate(cell.date)}
                        onMouseEnter={() => setSelectedDate(cell.date)}
                        title={`${formatToDDMMYYYY(cell.date)} · Prod: ${fmtHoursShort(cell.prodMins)} · Logged: ${fmtHoursShort(cell.totalMins)}`}
                        aria-label={`${formatToDDMMYYYY(cell.date)}: ${fmtHoursShort(cell.prodMins)} productive`}
                        style={{ backgroundColor: HEATMAP_COLORS[intensityLevel(cell.prodMins)] }}
                        className={`w-3 h-3 rounded-[3px] border border-[var(--border-paper-inner)] transition-transform hover:scale-125 ${
                          selectedDate === cell.date ? 'ring-2 ring-[var(--gold-ink)]' : ''
                        }`}
                      />
                    ) : (
                      <span key={`empty-${wIdx}-${dIdx}`} className="w-3 h-3" />
                    )
                  )}
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>

      {/* Footer legend & selected day readout */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono text-ink-secondary pt-0.5">
        <div className="flex items-center gap-1">
          <span>Less</span>
          {HEATMAP_COLORS.map((color) => (
            <span key={color} className="w-2.5 h-2.5 rounded-[2px] border border-[var(--border-paper-inner)]" style={{ backgroundColor: color }} />
          ))}
          <span>More</span>
        </div>

        <span>
          {selectedCell
            ? `${formatToDDMMYYYY(selectedCell.date)} · Prod: ${fmtHoursShort(selectedCell.prodMins)} · Logged: ${fmtHoursShort(selectedCell.totalMins)}`
            : 'Tap any square to view day details'}
        </span>
      </div>
    </section>
  );
});
