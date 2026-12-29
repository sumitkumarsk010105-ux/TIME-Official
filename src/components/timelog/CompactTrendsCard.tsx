import React, { useMemo, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, PieChart, Table2 } from 'lucide-react';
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

type VizMode = 'bars' | 'curves' | 'heatmap';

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

function fmtClock(mins: number): string {
  const safe = Math.max(0, Math.round(mins));
  const h = Math.floor(safe / 60);
  const m = safe % 60;
  return `${h}:${String(m).padStart(2, '0')}`;
}

function fmtScaleMax(mins: number, isHourly: boolean): string {
  if (isHourly) return `${Math.round(mins)}m`;
  const hrs = mins / 60;
  return Number.isInteger(hrs) ? `${hrs}h` : `${hrs.toFixed(1)}h`;
}

/** Compute exact horizontal center % for column index i out of total columns */
function colCenterPct(index: number, total: number): number {
  if (total <= 0) return 50;
  return ((index + 0.5) / total) * 100;
}

/** Pick evenly spaced non-overlapping tick indices (always includes first & last) */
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
  const desired = total <= 14 ? 5 : 5;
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
  const [vizMode, setVizMode] = useState<VizMode>('bars');
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);
  const [showDonut, setShowDonut] = useState(false);
  const [showTable, setShowTable] = useState(false);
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

  // Select the latest recorded date/hour by default (or last slot if none recorded)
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

  // Per-category targets & averages + ONE COMMON Y-AXIS SCALE across all 4 categories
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
  const grandTotal = totals.prod + totals.fitness + totals.sleep + totals.waste;

  // Donut segments (rendered only when optional Summary is expanded)
  const donutRadius = 36;
  const donutCirc = 2 * Math.PI * donutRadius;
  const donutSegments = useMemo(() => {
    let offset = 0;
    return CAT_ORDER.map((catId) => {
      const val = totals[catId];
      const frac = grandTotal > 0 ? val / grandTotal : 0;
      const len = frac * donutCirc;
      const seg = { catId, val, pct: grandTotal > 0 ? (frac * 100).toFixed(1) : '0.0', len, offset };
      offset += len;
      return seg;
    });
  }, [totals, grandTotal, donutCirc]);

  // Direct hover / tap / drag scrubbing across the shared chart width
  const updateIndexFromPointer = (clientX: number, el: HTMLDivElement) => {
    if (rows.length <= 0) return;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0) return;
    const frac = Math.max(0, Math.min(0.9999, (clientX - rect.left) / rect.width));
    setSelectedIdx(Math.floor(frac * rows.length));
  };

  // Build aligned SVG curve using exact slot centers: x = (i + 0.5) * 10 inside viewBox 0..N*10
  const buildCurve = (catId: CategoryId) => {
    const unit = 10;
    const w = Math.max(unit, rows.length * unit);
    const h = 44;
    const padY = 4;
    const max = Math.max(1, sharedMax);

    const pts = rows.map((r, i) => ({
      x: (i + 0.5) * unit,
      y: h - padY - (r[catId] / max) * (h - padY * 2),
      val: r[catId],
      hasData: r.hasData,
      idx: i,
    }));

    // Connect ONLY consecutive recorded data points; break path cleanly on missing dates
    const segments: string[] = [];
    let current: typeof pts = [];
    const flush = () => {
      if (current.length >= 2) {
        segments.push(
          current.map((p, k) => `${k === 0 ? 'M' : 'L'}${p.x.toFixed(2)},${p.y.toFixed(2)}`).join(' ')
        );
      }
      current = [];
    };
    pts.forEach((p) => {
      if (p.hasData) current.push(p);
      else flush();
    });
    flush();

    return { w, h, pts, segments };
  };

  const trackLabelWidth = 'w-[78px] sm:w-[116px]';
  const indicatorLeftPct = colCenterPct(activeIdx, rows.length);

  return (
    <section className="paper-card w-full min-w-0 rounded-2xl p-3 sm:p-5 bg-paper-card border border-[var(--border-paper)] shadow-sm space-y-3 text-ink-primary">
      {/* Shared Top Toolbar: Visualization Switcher (Bars | Curves | Heatmap) + Optional Summary & Table */}
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div
          className="inline-flex p-0.5 rounded-full bg-paper-light border border-[var(--border-paper)]"
          role="tablist"
          aria-label="Visualization mode"
        >
          {(
            [
              ['bars', 'Bars'],
              ['curves', 'Curves'],
              ['heatmap', 'Heatmap'],
            ] as const
          ).map(([mode, label]) => (
            <button
              key={mode}
              type="button"
              role="tab"
              aria-selected={vizMode === mode}
              onClick={() => setVizMode(mode)}
              className={`px-2.5 sm:px-3 py-1 rounded-full text-[11px] sm:text-xs font-sans transition-all whitespace-nowrap ${
                vizMode === mode
                  ? 'bg-[var(--ink-primary)] text-[var(--card-paper)] font-bold shadow-xs'
                  : 'text-ink-secondary hover:text-ink-primary font-medium'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setShowDonut((v) => !v)}
            aria-expanded={showDonut}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-sans border transition-all whitespace-nowrap ${
              showDonut
                ? 'bg-paper-light border-[var(--ink-primary)]/40 text-ink-primary font-semibold'
                : 'border-[var(--border-paper)] text-ink-secondary hover:text-ink-primary'
            }`}
          >
            <PieChart className="w-3 h-3" />
            <span>Summary</span>
            {showDonut ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
          </button>

          <button
            type="button"
            onClick={() => setShowTable((v) => !v)}
            aria-expanded={showTable}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-sans border transition-all whitespace-nowrap ${
              showTable
                ? 'bg-paper-light border-[var(--ink-primary)]/40 text-ink-primary font-semibold'
                : 'border-[var(--border-paper)] text-ink-secondary hover:text-ink-primary'
            }`}
          >
            <Table2 className="w-3 h-3" />
            <span>Table</span>
            {showTable ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
          </button>
        </div>
      </div>

      {/* Common Y-Axis Ceiling Indicator (for Bars & Curves) */}
      {(vizMode === 'bars' || vizMode === 'curves') && (
        <div className="flex items-center justify-between text-[9.5px] sm:text-[10px] font-mono text-ink-secondary">
          <span>Shared scale: 0 – {fmtScaleMax(sharedMax, isHourly)}</span>
          <span className="font-sans">Hover, tap, or drag to inspect</span>
        </div>
      )}

      {/* ================= SINGLE SHARED RESPONSIVE MULTI-TRACK CHART ================= */}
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
              {/* Left Category Name + Average (same structure on desktop & mobile) */}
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

              {/* Right Interactive Track Area — 100% identical horizontal geometry across all modes */}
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
                {/* Thin Vertical Selection Indicator Hairline (aligned to exact slot center) */}
                {rows.length > 0 && (
                  <div
                    className="absolute inset-y-0 w-[1px] bg-[var(--ink-primary)]/50 pointer-events-none z-20"
                    style={{
                      left: `${indicatorLeftPct}%`,
                      transform: 'translateX(-50%)',
                    }}
                  />
                )}

                {vizMode === 'bars' && (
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
                            /* Recorded zero only (day has real tracked entries) */
                            <div className="w-full h-[1.5px] bg-[var(--ink-secondary)]/45" />
                          ) : null /* Missing data: render nothing */}
                        </div>
                      );
                    })}
                  </div>
                )}

                {vizMode === 'curves' && (() => {
                  const curve = buildCurve(catId);
                  return (
                    <div className="relative h-10 sm:h-12 w-full border-b border-[var(--border-paper)]/80 z-10">
                      {targetPct !== null && (
                        <div
                          className="absolute inset-x-0 border-t border-dashed pointer-events-none z-10"
                          style={{
                            bottom: `${targetPct}%`,
                            borderColor: `color-mix(in srgb, ${meta.accent} 55%, transparent)`,
                          }}
                        />
                      )}
                      <svg
                        viewBox={`0 0 ${curve.w} ${curve.h}`}
                        preserveAspectRatio="none"
                        className="w-full h-full overflow-visible"
                      >
                        {curve.segments.map((d, si) => (
                          <path
                            key={si}
                            d={d}
                            fill="none"
                            stroke={meta.accent}
                            strokeWidth="2"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            vectorEffect="non-scaling-stroke"
                          />
                        ))}
                        {/* Real recorded data markers only — never render fake markers on missing dates */}
                        {curve.pts.map((p) => {
                          if (!p.hasData) return null;
                          const isActive = p.idx === activeIdx;
                          if (!isActive && rows.length > 14 && p.val === 0) return null;
                          return (
                            <circle
                              key={p.idx}
                              cx={p.x}
                              cy={p.y}
                              r={isActive ? 3.5 : rows.length <= 14 ? 2.1 : 1.5}
                              fill={isActive ? meta.accent : meta.fill}
                              stroke={meta.accent}
                              strokeWidth="1.2"
                              vectorEffect="non-scaling-stroke"
                            />
                          );
                        })}
                      </svg>
                    </div>
                  );
                })()}

                {vizMode === 'heatmap' && (
                  <div className="relative h-7 sm:h-8 w-full flex items-stretch z-10">
                    {rows.map((r, idx) => {
                      const val = r[catId];
                      const isActive = idx === activeIdx;
                      const ratio = sharedMax > 0 ? Math.min(1, val / sharedMax) : 0;
                      const tintPct = val > 0 ? Math.round(22 + ratio * 68) : 0;
                      return (
                        <div
                          key={r.key}
                          className="flex-1 min-w-0 px-[0.5px] sm:px-[1px] flex items-stretch"
                        >
                          <div
                            className={`w-full rounded-[2px] flex items-center justify-center overflow-hidden ${
                              isActive ? 'ring-1 ring-[var(--ink-primary)]/70' : ''
                            }`}
                            style={
                              val > 0
                                ? { backgroundColor: `color-mix(in srgb, ${meta.fill} ${tintPct}%, var(--card-paper))` }
                                : r.hasData
                                  ? { backgroundColor: 'color-mix(in srgb, var(--ink-secondary) 10%, transparent)' }
                                  : { backgroundColor: 'transparent' }
                            }
                            title={r.hasData ? `${r.label} · ${meta.name}: ${fmtHM(val)}` : `${r.label}: No data`}
                          >
                            {val > 0 && (
                              <span className="font-mono font-semibold text-ink-primary leading-none tracking-tighter text-[6.5px] sm:text-[8px] lg:text-[9px] whitespace-nowrap">
                                {fmtClock(val)}
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          );
        })}

        {/* Single Shared Non-Overlapping Date Axis aligned to exact column centers */}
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

      {/* ================= INTERACTIVE BREAKDOWN (4 Compact Tiles — no redundant slider) ================= */}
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

      {/* ================= OPTIONAL COLLAPSIBLE DONUT SUMMARY ================= */}
      {showDonut && (
        <div className="pt-3 border-t border-[var(--border-paper)] flex flex-col sm:flex-row items-center gap-4">
          <div className="relative w-24 h-24 flex-shrink-0">
            <svg className="w-full h-full -rotate-90" viewBox="0 0 100 100">
              <circle cx="50" cy="50" r={donutRadius} fill="none" stroke="var(--border-paper)" strokeWidth="10" />
              {grandTotal > 0 &&
                donutSegments.map((seg) =>
                  seg.len > 0 ? (
                    <circle
                      key={seg.catId}
                      cx="50"
                      cy="50"
                      r={donutRadius}
                      fill="none"
                      stroke={CATEGORY_META[seg.catId].fill}
                      strokeWidth="10"
                      strokeDasharray={`${seg.len} ${donutCirc}`}
                      strokeDashoffset={-seg.offset}
                    />
                  ) : null
                )}
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center leading-tight">
              <span className="text-[9px] font-sans text-ink-secondary">Total</span>
              <span className="text-xs font-mono font-bold text-ink-primary">{fmtClock(grandTotal)}</span>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-x-6 gap-y-1.5 flex-1 w-full text-xs font-mono">
            {donutSegments.map((seg) => (
              <div key={`sum-${seg.catId}`} className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-ink-secondary min-w-0">
                  <span
                    className="w-2.5 h-2.5 rounded-full flex-shrink-0"
                    style={{ backgroundColor: CATEGORY_META[seg.catId].fill }}
                  />
                  <span className="font-sans truncate">{CATEGORY_META[seg.catId].name}</span>
                </span>
                <span className="whitespace-nowrap">
                  <strong className="text-ink-primary">{fmtClock(seg.val)}</strong>
                  <span className="text-ink-secondary text-[10.5px] ml-1.5">{seg.pct}%</span>
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ================= OPTIONAL COLLAPSIBLE NUMERICAL TABLE ================= */}
      {showTable && (
        <div className="pt-3 border-t border-[var(--border-paper)]">
          <div className="w-full rounded-xl border border-[var(--border-paper)] overflow-hidden">
            <table className="w-full border-collapse text-[10px] sm:text-[11px] font-mono">
              <thead className="bg-paper-light border-b border-[var(--border-paper)]">
                <tr>
                  <th className="py-1.5 px-1.5 sm:px-2.5 text-left font-sans font-semibold text-[9.5px] sm:text-[10px] text-ink-secondary">
                    {isHourly ? 'Hour' : 'Date'}
                  </th>
                  {CAT_ORDER.map((catId) => (
                    <th
                      key={`th-${catId}`}
                      className={`py-1.5 px-1 sm:px-2 text-center font-sans font-semibold text-[9.5px] sm:text-[10px] ${CATEGORY_META[catId].textClass}`}
                    >
                      {CATEGORY_META[catId].name}
                    </th>
                  ))}
                  <th className="py-1.5 px-1.5 sm:px-2.5 text-right font-sans font-semibold text-[9.5px] sm:text-[10px] text-ink-secondary">
                    Total
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-paper)]/60">
                {rows.map((r, idx) => (
                  <tr
                    key={`tr-${r.key}`}
                    onClick={() => setSelectedIdx(idx)}
                    className={`cursor-pointer transition-colors ${
                      idx === activeIdx ? 'bg-paper-light/90 font-semibold' : 'hover:bg-paper-light/50'
                    }`}
                  >
                    <td className="py-1 px-1.5 sm:px-2.5 text-left whitespace-nowrap text-ink-secondary">
                      {r.label}
                    </td>
                    {CAT_ORDER.map((catId) => (
                      <td
                        key={`td-${catId}-${r.key}`}
                        className={`py-1 px-1 sm:px-2 text-center whitespace-nowrap ${
                          !r.hasData
                            ? 'text-ink-secondary/40'
                            : r[catId] > 0
                              ? 'text-ink-primary font-semibold'
                              : 'text-ink-secondary/60'
                        }`}
                      >
                        {!r.hasData ? '—' : fmtClock(r[catId])}
                      </td>
                    ))}
                    <td className="py-1 px-1.5 sm:px-2.5 text-right whitespace-nowrap text-ink-primary font-semibold">
                      {r.hasData ? fmtClock(r.total) : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="bg-paper-light border-t border-[var(--border-paper)]">
                <tr>
                  <td className="py-1.5 px-1.5 sm:px-2.5 font-sans font-bold text-[9.5px] sm:text-[10px] text-ink-primary">
                    Total
                  </td>
                  {CAT_ORDER.map((catId) => (
                    <td
                      key={`tf-${catId}`}
                      className={`py-1.5 px-1 sm:px-2 text-center font-bold ${CATEGORY_META[catId].textClass}`}
                    >
                      {fmtClock(totals[catId])}
                    </td>
                  ))}
                  <td className="py-1.5 px-1.5 sm:px-2.5 text-right font-bold text-ink-primary">
                    {fmtClock(grandTotal)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      )}
    </section>
  );
});
