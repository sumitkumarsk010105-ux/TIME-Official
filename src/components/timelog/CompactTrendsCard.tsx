import React, { useMemo, useRef, useState } from 'react';
import type { CategoryId } from '../../types';
import type { DailyTargets } from '../../utils/dailyTargets';

interface DailyRow {
  date: string;
  dayLabel: string;
  isToday: boolean;
  prod: number;
  fitness: number;
  sleep: number;
  waste: number;
}

interface HourlyRow {
  hour: number;
  prod: number;
  fitness: number;
  sleep: number;
  waste: number;
}

interface CompactTrendsCardProps {
  isHourly: boolean;
  dailyRows: DailyRow[];
  hourlyRows: HourlyRow[];
  totals: Record<CategoryId, number>;
  dayCount: number;
  targets?: DailyTargets;
}

const CAT_ORDER: CategoryId[] = ['prod', 'fitness', 'sleep', 'waste'];

const CATEGORY_META: Record<
  CategoryId,
  {
    name: string;
    fill: string;
    accent: string;
    textClass: string;
    tileBg: string;
  }
> = {
  prod: {
    name: 'Productive',
    fill: '#63C79A',
    accent: '#10B981',
    textClass: 'text-emerald-800 dark:text-emerald-300',
    tileBg: 'color-mix(in srgb, #63C79A 16%, var(--card-paper))',
  },
  fitness: {
    name: 'Fitness',
    fill: '#B39CF7',
    accent: '#8B5CF6',
    textClass: 'text-purple-800 dark:text-purple-300',
    tileBg: 'color-mix(in srgb, #B39CF7 18%, var(--card-paper))',
  },
  sleep: {
    name: 'Sleep',
    fill: '#6EBCE8',
    accent: '#0EA5E9',
    textClass: 'text-sky-800 dark:text-sky-300',
    tileBg: 'color-mix(in srgb, #6EBCE8 16%, var(--card-paper))',
  },
  waste: {
    name: 'Waste',
    fill: '#EA8596',
    accent: '#E11D48',
    textClass: 'text-rose-800 dark:text-rose-300',
    tileBg: 'color-mix(in srgb, #EA8596 16%, var(--card-paper))',
  },
};

function fmtHM(mins: number): string {
  const safe = Math.max(0, Math.round(mins));
  const h = Math.floor(safe / 60);
  const m = safe % 60;
  return `${h}h ${String(m).padStart(2, '0')}m`;
}

function fmtScaleMax(mins: number, isHourly: boolean): string {
  if (isHourly) return `${Math.round(mins)}m`;
  const hrs = mins / 60;
  return Number.isInteger(hrs) ? `${hrs}h` : `${hrs.toFixed(1)}h`;
}

/** Exact horizontal center % for column index i out of total columns */
function colCenterPct(index: number, total: number): number {
  if (total <= 0) return 50;
  return ((index + 0.5) / total) * 100;
}

/** Evenly spaced non-overlapping tick indices (always includes first & last) */
function pickTickIndices(total: number, isHourly: boolean): Set<number> {
  const ticks = new Set<number>();
  if (total <= 0) return ticks;
  if (isHourly) {
    [0, 6, 12, 18, total - 1].forEach((i) => {
      if (i >= 0 && i < total) ticks.add(i);
    });
    return ticks;
  }
  if (total <= 7) {
    for (let i = 0; i < total; i++) ticks.add(i);
    return ticks;
  }
  const desired = 5;
  const step = Math.max(2, Math.floor((total - 1) / (desired - 1)));
  ticks.add(0);
  ticks.add(total - 1);
  for (let i = step; i < total - 1; i += step) {
    if (total - 1 - i >= Math.max(2, Math.ceil(step * 0.6))) {
      ticks.add(i);
    }
  }
  return ticks;
}

export const CompactTrendsCard: React.FC<CompactTrendsCardProps> = React.memo(({
  isHourly,
  dailyRows,
  hourlyRows,
  totals,
  dayCount,
  targets,
}) => {
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);
  const draggingRef = useRef(false);

  const rows = useMemo(() => {
    if (isHourly) {
      return hourlyRows.map((h) => {
        const total = h.prod + h.fitness + h.sleep + h.waste;
        return {
          key: `h-${h.hour}`,
          label: `${String(h.hour).padStart(2, '0')}:00`,
          axisLabel: `${h.hour}h`,
          isToday: false,
          hasData: total > 0,
          prod: h.prod,
          fitness: h.fitness,
          sleep: h.sleep,
          waste: h.waste,
          total,
        };
      });
    }
    return dailyRows.map((d) => {
      const total = d.prod + d.fitness + d.sleep + d.waste;
      return {
        key: d.date,
        label: d.dayLabel,
        axisLabel: dailyRows.length <= 7 ? d.dayLabel.split(' ')[0] : d.dayLabel,
        isToday: d.isToday,
        hasData: total > 0,
        prod: d.prod,
        fitness: d.fitness,
        sleep: d.sleep,
        waste: d.waste,
        total,
      };
    });
  }, [isHourly, dailyRows, hourlyRows]);

  // Select latest recorded date/hour by default
  const defaultIdx = useMemo(() => {
    for (let i = rows.length - 1; i >= 0; i--) {
      if (rows[i].hasData) return i;
    }
    return Math.max(0, rows.length - 1);
  }, [rows]);

  const activeIdx =
    selectedIdx !== null && selectedIdx >= 0 && selectedIdx < rows.length
      ? selectedIdx
      : defaultIdx;

  const activeRow = rows[activeIdx] || null;

  // One common Y-axis scale across all four bar charts
  const { sharedMax, catMetaStats } = useMemo(() => {
    const stats: Record<CategoryId, { target: number | null; avg: number }> = {
      prod: { target: null, avg: 0 },
      fitness: { target: null, avg: 0 },
      sleep: { target: null, avg: 0 },
      waste: { target: null, avg: 0 },
    };

    const recordedDaysCount = rows.filter((r) => r.hasData).length;
    const avgDivisor = isHourly ? 1 : Math.max(1, dayCount);
    let globalMax = 0;

    CAT_ORDER.forEach((catId) => {
      let target: number | null = null;
      if (!isHourly && targets && targets[catId]) {
        const t = targets[catId]!;
        if (catId === 'waste' && t.max && t.max > 0) target = t.max;
        else if (t.min && t.min > 0) target = t.min;
        else if (t.max && t.max > 0) target = t.max;
      }

      rows.forEach((r) => {
        if (r[catId] > globalMax) globalMax = r[catId];
      });
      if (target && target > globalMax) globalMax = target;

      stats[catId] = {
        target,
        avg: recordedDaysCount > 0 || isHourly ? Math.round(totals[catId] / avgDivisor) : 0,
      };
    });

    const computedMax = isHourly
      ? Math.max(60, Math.ceil(globalMax / 15) * 15)
      : Math.max(60, Math.ceil(globalMax / 60) * 60);

    return { sharedMax: computedMax, catMetaStats: stats };
  }, [rows, isHourly, dayCount, targets, totals]);

  const tickIndices = useMemo(() => pickTickIndices(rows.length, isHourly), [rows.length, isHourly]);

  const updateIndexFromPointer = (clientX: number, el: HTMLDivElement) => {
    if (rows.length <= 0) return;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0) return;
    const frac = Math.max(0, Math.min(0.9999, (clientX - rect.left) / rect.width));
    setSelectedIdx(Math.floor(frac * rows.length));
  };

  const trackLabelWidth = 'w-[78px] sm:w-[116px]';
  const indicatorLeftPct = colCenterPct(activeIdx, rows.length);

  return (
    <section className="paper-card w-full min-w-0 rounded-2xl p-3 sm:p-5 bg-paper-card border border-[var(--border-paper)] shadow-sm space-y-3 text-ink-primary">
      {/* Common Y-Axis Ceiling Indicator */}
      <div className="flex items-center justify-between text-[9.5px] sm:text-[10px] font-mono text-ink-secondary">
        <span>Shared scale: 0 – {fmtScaleMax(sharedMax, isHourly)}</span>
        <span className="font-sans">Hover, tap, or drag to inspect</span>
      </div>

      {/* Four Vertically Aligned Compact Bar Tracks (single shared responsive layout) */}
      <div className="space-y-1.5 sm:space-y-2 select-none">
        {CAT_ORDER.map((catId) => {
          const meta = CATEGORY_META[catId];
          const stat = catMetaStats[catId];
          const targetPct =
            stat.target !== null && sharedMax > 0
              ? Math.min(98, Math.max(2, (stat.target / sharedMax) * 100))
              : null;

          return (
            <div key={catId} className="flex items-center gap-2 sm:gap-3 min-w-0">
              {/* Left Category Name + Daily Average */}
              <div className={`${trackLabelWidth} flex-shrink-0 leading-tight min-w-0`}>
                <div className="flex items-center gap-1.5 min-w-0">
                  <span
                    className="w-2 h-2 rounded-full flex-shrink-0"
                    style={{ backgroundColor: meta.fill }}
                  />
                  <span className="text-[10.5px] sm:text-xs font-sans font-semibold text-ink-primary truncate">
                    {meta.name}
                  </span>
                </div>
                <div className="pl-3.5 text-[9.5px] sm:text-[11px] font-mono text-ink-secondary truncate">
                  {isHourly ? fmtHM(totals[catId]) : `${fmtHM(stat.avg)}/d`}
                </div>
              </div>

              {/* Right Interactive Bar Track */}
              <div
                className="relative flex-1 min-w-0 touch-none cursor-crosshair"
                onPointerDown={(e) => {
                  draggingRef.current = true;
                  e.currentTarget.setPointerCapture(e.pointerId);
                  updateIndexFromPointer(e.clientX, e.currentTarget);
                }}
                onPointerMove={(e) => {
                  if (draggingRef.current || e.pointerType === 'mouse') {
                    updateIndexFromPointer(e.clientX, e.currentTarget);
                  }
                }}
                onPointerUp={() => {
                  draggingRef.current = false;
                }}
                onPointerCancel={() => {
                  draggingRef.current = false;
                }}
              >
                {/* Thin Vertical Selection Indicator Hairline */}
                {rows.length > 0 && (
                  <div
                    className="absolute inset-y-0 w-[1px] bg-[var(--ink-primary)]/50 pointer-events-none z-20"
                    style={{
                      left: `${indicatorLeftPct}%`,
                      transform: 'translateX(-50%)',
                    }}
                  />
                )}

                <div className="relative h-10 sm:h-12 w-full border-b border-[var(--border-paper)]/80 flex items-end z-10">
                  {/* Optional Target Dashed Line */}
                  {targetPct !== null && (
                    <div
                      className="absolute inset-x-0 border-t border-dashed pointer-events-none z-10"
                      style={{
                        bottom: `${targetPct}%`,
                        borderColor: `color-mix(in srgb, ${meta.accent} 55%, transparent)`,
                      }}
                    />
                  )}
                  {rows.map((r, idx) => {
                    const val = r[catId];
                    const isActive = idx === activeIdx;
                    const heightPct = val > 0 ? Math.max(2, Math.min(100, (val / sharedMax) * 100)) : 0;
                    return (
                      <div
                        key={r.key}
                        className="flex-1 h-full flex flex-col justify-end items-center px-[0.5px] sm:px-[1px] min-w-0"
                      >
                        {val > 0 ? (
                          <div
                            className={`w-full rounded-t-[2px] ${
                              isActive ? 'opacity-100' : 'opacity-85'
                            }`}
                            style={{
                              height: `${heightPct}%`,
                              backgroundColor: meta.fill,
                            }}
                          />
                        ) : r.hasData ? (
                          /* Recorded zero only */
                          <div className="w-full h-[1.5px] bg-[var(--ink-secondary)]/45" />
                        ) : null /* Missing data: render nothing */}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          );
        })}

        {/* Shared Non-Overlapping Date/Hour Axis */}
        <div className="flex items-center gap-2 sm:gap-3 pt-0.5">
          <div className={`${trackLabelWidth} flex-shrink-0`} />
          <div className="relative flex-1 min-w-0 h-4 text-[9px] sm:text-[10px] font-mono text-ink-secondary">
            {rows.map((r, idx) => {
              if (!tickIndices.has(idx)) return null;
              const leftPct = colCenterPct(idx, rows.length);
              const isFirst = idx === 0 && rows.length > 7;
              const isLast = idx === rows.length - 1 && rows.length > 7;
              const transform = isFirst
                ? 'translateX(0%)'
                : isLast
                  ? 'translateX(-100%)'
                  : 'translateX(-50%)';
              return (
                <span
                  key={`tick-${r.key}`}
                  className={`absolute top-0 whitespace-nowrap ${
                    idx === activeIdx ? 'font-bold text-ink-primary' : ''
                  }`}
                  style={{ left: isFirst ? '0%' : isLast ? '100%' : `${leftPct}%`, transform }}
                >
                  {r.axisLabel}
                </span>
              );
            })}
          </div>
        </div>
      </div>

      {/* Interactive Breakdown (4 Compact Tiles) */}
      {activeRow && (
        <div className="pt-2.5 border-t border-[var(--border-paper)] space-y-2">
          <div className="flex items-baseline justify-between gap-2 flex-wrap">
            <div className="flex items-baseline gap-2 min-w-0">
              <span className="font-serif text-base sm:text-lg font-bold text-ink-primary">
                {activeRow.label}
              </span>
              <span className="text-xs font-mono text-ink-secondary">
                {activeRow.hasData ? `${fmtHM(activeRow.total)} total` : 'No data recorded'}
              </span>
            </div>
            <span className="text-[10px] font-sans text-ink-secondary/80">
              {activeRow.hasData ? 'Recorded' : 'Missing'}
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {CAT_ORDER.map((catId) => {
              const meta = CATEGORY_META[catId];
              const val = activeRow[catId];
              return (
                <div
                  key={`tile-${catId}`}
                  className="px-2.5 py-2 rounded-xl border border-[var(--border-paper)]/70 flex items-center justify-between gap-1.5 min-w-0"
                  style={{ backgroundColor: meta.tileBg }}
                >
                  <span className={`text-[11px] font-sans font-semibold truncate ${meta.textClass}`}>
                    {meta.name}
                  </span>
                  <span
                    className={`text-xs font-mono font-bold whitespace-nowrap ${
                      activeRow.hasData ? 'text-ink-primary' : 'text-ink-secondary/60'
                    }`}
                  >
                    {activeRow.hasData ? fmtHM(val) : '—'}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
});
