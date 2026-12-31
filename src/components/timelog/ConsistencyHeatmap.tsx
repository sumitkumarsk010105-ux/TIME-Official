import React, { useMemo, useState } from 'react';
import { Flame } from 'lucide-react';
import type { Activity } from '../../types/timelog';
import { formatToDDMMYYYY, getTodayDateString, loadDayActivities } from '../../utils/timelogStorage';

interface ConsistencyHeatmapProps {
  currentDate: string;
  activities: Activity[];
}

interface DayCell {
  date: string;
  prodMins: number;
  totalMins: number;
  dayOfWeek: number; // 0=Sun..6=Sat
  monthLabel: string;
}

function fmtHoursShort(mins: number): string {
  const safe = Math.max(0, Math.round(mins));
  if (safe === 0) return '0h';
  const h = Math.floor(safe / 60);
  const m = safe % 60;
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}

function toIsoDate(d: Date): string {
  const yy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

const HEATMAP_COLORS = [
  'var(--heatmap-0)',
  'var(--heatmap-1)',
  'var(--heatmap-2)',
  'var(--heatmap-3)',
  'var(--heatmap-4)',
];

function cellColor(prodMins: number): string {
  if (prodMins <= 0) return HEATMAP_COLORS[0];
  if (prodMins < 60) return HEATMAP_COLORS[1];
  if (prodMins < 180) return HEATMAP_COLORS[2];
  if (prodMins < 360) return HEATMAP_COLORS[3];
  return HEATMAP_COLORS[4];
}

export const ConsistencyHeatmap: React.FC<ConsistencyHeatmapProps> = React.memo(({
  currentDate,
  activities,
}) => {
  const [rangeDays, setRangeDays] = useState<90 | 365>(90);
  const [selectedCell, setSelectedCell] = useState<DayCell | null>(null);

  const [phone, setPhone] = useState(() => window.matchMedia('(max-width: 767px)').matches);
  React.useEffect(() => {
    const media = window.matchMedia('(max-width: 767px)');
    const resize = () => setPhone(media.matches);
    media.addEventListener('change', resize);
    return () => media.removeEventListener('change', resize);
  }, []);

  const { weeks, activeDays, currentStreak, avgProdMins, monthMarkers } = useMemo(() => {
    const todayStr = getTodayDateString();
    const endDateObj = new Date(`${todayStr}T12:00:00`);
    const cells: DayCell[] = [];

    let activeCount = 0;
    let totalProdAll = 0;

    for (let i = rangeDays - 1; i >= 0; i--) {
      const d = new Date(endDateObj);
      d.setDate(d.getDate() - i);
      const iso = toIsoDate(d);
      const dayActs = iso === currentDate ? activities : loadDayActivities(iso);
      let prodMins = 0;
      let totalMins = 0;
      dayActs.forEach((a) => {
        const dur = Math.max(0, (a.endMinute || 0) - (a.startMinute || 0));
        totalMins += dur;
        if (a.category === 'prod') prodMins += dur;
      });
      if (prodMins > 0) activeCount++;
      totalProdAll += prodMins;
      cells.push({
        date: iso,
        prodMins,
        totalMins,
        dayOfWeek: d.getDay(),
        monthLabel: d.toLocaleDateString('en-US', { month: 'short' }),
      });
    }

    // Current streak (counting backward from today; allow today empty if yesterday active)
    let streak = 0;
    for (let i = cells.length - 1; i >= 0; i--) {
      if (cells[i].prodMins > 0) {
        streak++;
      } else if (i === cells.length - 1) {
        continue;
      } else {
        break;
      }
    }

    // Group into vertical columns (Sun..Sat)
    const grouped: (DayCell | null)[][] = [];
    if (cells.length > 0) {
      let col: (DayCell | null)[] = new Array(7).fill(null);
      cells.forEach((cell) => {
        col[cell.dayOfWeek] = cell;
        if (cell.dayOfWeek === 6) {
          grouped.push(col);
          col = new Array(7).fill(null);
        }
      });
      if (col.some(Boolean)) grouped.push(col);
    }

    const markers: { colIndex: number; label: string }[] = [];
    let lastMonth = '';
    grouped.forEach((week, idx) => {
      const firstReal = week.find(Boolean);
      if (firstReal && firstReal.monthLabel !== lastMonth) {
        lastMonth = firstReal.monthLabel;
        markers.push({ colIndex: idx, label: firstReal.monthLabel });
      }
    });

    return {
      weeks: grouped,
      activeDays: activeCount,
      currentStreak: streak,
      avgProdMins: Math.round(totalProdAll / Math.max(1, rangeDays)),
      monthMarkers: markers,
    };
  }, [rangeDays, currentDate, activities]);

  // Split only between whole weeks so weekday alignment stays the same.
  const rowSize = phone && rangeDays === 365 ? Math.ceil(weeks.length / 2) : weeks.length;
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

        <div className="inline-flex p-0.5 rounded-xl bg-paper-track border border-[var(--border-paper)] self-start">
          <button
            type="button"
            onClick={() => setRangeDays(90)}
            className={`px-2.5 py-1 rounded-lg text-[11px] font-mono font-semibold transition-all ${
              rangeDays === 90
                ? 'bg-paper-card text-ink-primary shadow-sm'
                : 'text-ink-secondary hover:text-ink-primary'
            }`}
          >
            90 Days
          </button>
          <button
            type="button"
            onClick={() => setRangeDays(365)}
            className={`px-2.5 py-1 rounded-lg text-[11px] font-mono font-semibold transition-all ${
              rangeDays === 365
                ? 'bg-paper-card text-ink-primary shadow-sm'
                : 'text-ink-secondary hover:text-ink-primary'
            }`}
          >
            1 Year
          </button>
        </div>
      </div>

      {/* Scrollable Heatmap Grid (never shakes mobile page!) */}
      <div className="w-full max-w-full overflow-x-auto overscroll-x-contain pb-1">
        {rows.map(start => (
          <div key={start} className={`heatmap-grid inline-flex flex-col gap-1 min-w-max ${rangeDays === 365 ? 'heatmap-year' : ''}`}>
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
                        onClick={() => setSelectedCell(cell)}
                        onMouseEnter={() => setSelectedCell(cell)}
                        title={`${formatToDDMMYYYY(cell.date)} · Prod: ${fmtHoursShort(cell.prodMins)} · Logged: ${fmtHoursShort(cell.totalMins)}`}
                        aria-label={`${formatToDDMMYYYY(cell.date)}: ${fmtHoursShort(cell.prodMins)} productive`}
                        style={{ backgroundColor: cellColor(cell.prodMins) }}
                        className={`w-3 h-3 rounded-[3px] border border-[var(--border-paper-inner)] transition-transform hover:scale-125 ${
                          selectedCell?.date === cell.date ? 'ring-2 ring-[var(--gold-ink)]' : ''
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
