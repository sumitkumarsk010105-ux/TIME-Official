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
    short: string;
    fill: string; // soft light pastel for bars, donut & heatmap fills
    accent: string; // soft-medium accent for curves, target lines & borders
    textClass: string;
    tileBg: string;
  }
> = {
  prod: {
    name: 'Productive',
    short: 'Prod',
    fill: '#63C79A',
    accent: '#10B981',
    textClass: 'text-emerald-800 dark:text-emerald-300',
    tileBg: 'color-mix(in srgb, #63C79A 16%, var(--card-paper))',
  },
  fitness: {
    name: 'Fitness',
    short: 'Fit',
    fill: '#B39CF7',
    accent: '#8B5CF6',
    textClass: 'text-purple-800 dark:text-purple-300',
    tileBg: 'color-mix(in srgb, #B39CF7 18%, var(--card-paper))',
  },
  sleep: {
    name: 'Sleep',
    short: 'Sleep',
    fill: '#6EBCE8',
    accent: '#0EA5E9',
    textClass: 'text-sky-800 dark:text-sky-300',
    tileBg: 'color-mix(in srgb, #6EBCE8 16%, var(--card-paper))',
  },
  waste: {
    name: 'Waste',
    short: 'Waste',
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

function fmtAvg(mins: number, isHourly: boolean): string {
  const safe = Math.max(0, Math.round(mins));
  if (isHourly) {
    return `${fmtHM(safe)}`;
  }
  return `${fmtHM(safe)}/d`;
}

/** Build non-overlapping X-axis ticks (returns indices to label) */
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
  const desiredTicks = total <= 14 ? 5 : 5;
  const step = Math.max(2, Math.floor((total - 1) / (desiredTicks - 1)));
  ticks.add(0);
  ticks.add(total - 1);
  for (let i = step; i < total - 1; i += step) {
    // Prevent overlap with the final tick (like "28 Dec29 Dec")
    if (total - 1 - i >= Math.max(2, Math.floor(step * 0.55))) {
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

  // Default active index: most recent day/hour with logged data (or last item)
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

  // Per-category max (also includes target if higher so target line always stays inside track)
  const catScale = useMemo(() => {
    const out: Record<CategoryId, { max: number; target: number | null; avg: number }> = {
      prod: { max: 60, target: null, avg: 0 },
      fitness: { max: 60, target: null, avg: 0 },
      sleep: { max: 60, target: null, avg: 0 },
      waste: { max: 60, target: null, avg: 0 },
    };

    const daysWithData = rows.filter((r) => r.hasData).length;
    const avgDivisor = isHourly ? 1 : Math.max(1, dayCount);

    CAT_ORDER.forEach((catId) => {
      let max = 0;
      rows.forEach((r) => {
        if (r[catId] > max) max = r[catId];
      });
      let target: number | null = null;
      if (!isHourly && targets && targets[catId]) {
        const t = targets[catId]!;
        if (catId === 'waste' && t.max && t.max > 0) target = t.max;
        else if (t.min && t.min > 0) target = t.min;
        else if (t.max && t.max > 0) target = t.max;
      }
      if (target && target > max) max = target;
      if (isHourly) {
        max = Math.max(60, max);
      } else {
        max = Math.max(60, max * 1.08);
      }
      out[catId] = {
        max,
        target,
        avg: daysWithData > 0 || isHourly ? Math.round(totals[catId] / avgDivisor) : 0,
      };
    });
    return out;
  }, [rows, isHourly, dayCount, targets, totals]);

  const tickIndices = useMemo(() => pickTickIndices(rows.length, isHourly), [rows.length, isHourly]);
  const grandTotal = totals.prod + totals.fitness + totals.sleep + totals.waste;

  // Donut Ring SVG segments (rendered only when optional summary is expanded)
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

  // Pointer scrubbing handler for smooth tap/hover/drag across any track
  const updateIndexFromPointer = (clientX: number, el: HTMLDivElement) => {
    if (rows.length <= 0) return;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0) return;
    const frac = Math.max(0, Math.min(0.9999, (clientX - rect.left) / rect.width));
    const idx = Math.floor(frac * rows.length);
    setSelectedIdx(idx);
  };

  // Build SVG path for Curves mode (missing days break the line cleanly so missing != recorded 0)
  const buildCurve = (catId: CategoryId) => {
    const w = 320;
    const h = 44;
    const padY = 4;
    const max = Math.max(1, catScale[catId].max);
    const n = rows.length;
    const pts = rows.map((r, i) => {
      const x = n <= 1 ? w / 2 : (i / (n - 1)) * w;
      const y = h - padY - (r[catId] / max) * (h - padY * 2);
      return { x, y, val: r[catId], hasData: r.hasData, idx: i };
    });

    // Build contiguous line segments only across days with recorded data
    const segments: string[] = [];
    let current: typeof pts = [];
    const flush = () => {
      if (current.length > 0) {
        segments.push(
          current.map((p, k) => `${k === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')
        );
        current = [];
      }
    };
    pts.forEach((p) => {
      if (p.hasData) current.push(p);
      else flush();
    });
    flush();

    return { w, h, pts, segments };
  };

  const trackLabelWidth = 'w-[76px] sm:w-[116px]';

  return (
    <section className="paper-card w-full min-w-0 overflow-hidden rounded-2xl p-3 sm:p-5 bg-paper-card border border-[var(--border-paper)] shadow-sm space-y-3 text-ink-primary">
      {/* Top Toolbar: Visualization Switcher (Bars | Curves | Heatmap) + Optional Summary Toggles */}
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
              className={`px-3 py-1 rounded-full text-[11px] sm:text-xs font-sans transition-all whitespace-nowrap ${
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
            <span className="hidden xs:inline">Summary</span>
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
            <span className="hidden xs:inline">Table</span>
            {showTable ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
          </button>
        </div>
      </div>

      {/* ================= COMPACT MULTI-TRACK VISUAL (4 aligned rows, 1 shared X-axis, zero scroll) ================= */}
      <div className="space-y-1.5 sm:space-y-2 select-none">
        {CAT_ORDER.map((catId) => {
          const meta = CATEGORY_META[catId];
          const scale = catScale[catId];
          const targetPct =
            scale.target !== null && scale.max > 0
              ? Math.min(96, Math.max(4, (scale.target / scale.max) * 100))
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
                  <span className="text-[11px] sm:text-xs font-sans font-semibold text-ink-primary truncate">
                    <span className="sm:hidden">{meta.short}</span>
                    <span className="hidden sm:inline">{meta.name}</span>
                  </span>
                </div>
                <div className="pl-3.5 text-[10px] sm:text-[11px] font-mono text-ink-secondary truncate">
                  {fmtAvg(isHourly ? totals[catId] : scale.avg, isHourly)}
                </div>
              </div>

              {/* Right Interactive Track Area (zero horizontal scroll!) */}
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
                {/* Shared Vertical Highlight Column */}
                {rows.length > 0 && (
                  <div
                    className="absolute inset-y-0 rounded-[3px] pointer-events-none z-0 transition-all duration-75"
                    style={{
                      left: `${(activeIdx / rows.length) * 100}%`,
                      width: `${100 / rows.length}%`,
                      backgroundColor: `color-mix(in srgb, ${meta.fill} 20%, transparent)`,
                    }}
                  />
                )}

                {vizMode === 'bars' && (
                  <div className="relative h-9 sm:h-11 w-full border-b border-[var(--border-paper)]/80 flex items-end gap-[1px] sm:gap-[2px] z-10">
                    {/* Optional Target Dashed Line */}
                    {targetPct !== null && (
                      <div
                        className="absolute inset-x-0 border-t border-dashed pointer-events-none"
                        style={{
                          bottom: `${targetPct}%`,
                          borderColor: `color-mix(in srgb, ${meta.accent} 55%, transparent)`,
                        }}
                      />
                    )}
                    {rows.map((r, idx) => {
                      const val = r[catId];
                      const isActive = idx === activeIdx;
                      const heightPct = val > 0 ? Math.max(8, Math.min(100, (val / scale.max) * 100)) : 0;
                      return (
                        <div
                          key={r.key}
                          className="flex-1 h-full flex flex-col justify-end items-center min-w-0"
                        >
                          {val > 0 ? (
                            <div
                              className={`w-full rounded-t-[2px] transition-opacity ${
                                isActive ? 'opacity-100 ring-1 ring-[var(--ink-primary)]/40' : 'opacity-90'
                              }`}
                              style={{
                                height: `${heightPct}%`,
                                backgroundColor: meta.fill,
                              }}
                            />
                          ) : r.hasData ? (
                            /* Recorded zero (day has other activity logged) */
                            <div
                              className="w-full h-[2px] rounded-full opacity-55"
                              style={{ backgroundColor: meta.accent }}
                              title={`${r.label}: 0h 00m recorded`}
                            />
                          ) : (
                            /* Missing / untracked day */
                            <div
                              className="w-[2px] h-[2px] rounded-full mb-[1px] bg-[var(--ink-secondary)]/25"
                              title={`${r.label}: No data`}
                            />
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}

                {vizMode === 'curves' && (() => {
                  const curve = buildCurve(catId);
                  return (
                    <div className="relative h-9 sm:h-11 w-full border-b border-[var(--border-paper)]/80 z-10">
                      {targetPct !== null && (
                        <div
                          className="absolute inset-x-0 border-t border-dashed pointer-events-none"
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
                        {curve.pts.map((p) => {
                          const isActive = p.idx === activeIdx;
                          if (!p.hasData) {
                            return isActive ? (
                              <circle
                                key={p.idx}
                                cx={p.x}
                                cy={curve.h - 4}
                                r={2.6}
                                fill="var(--card-paper)"
                                stroke="var(--ink-secondary)"
                                strokeWidth="1.2"
                                vectorEffect="non-scaling-stroke"
                              />
                            ) : null;
                          }
                          return (
                            <circle
                              key={p.idx}
                              cx={p.x}
                              cy={p.y}
                              r={isActive ? 3.5 : rows.length <= 14 ? 2 : 0}
                              fill={meta.fill}
                              stroke={meta.accent}
                              strokeWidth={isActive ? 1.5 : 1}
                              vectorEffect="non-scaling-stroke"
                            />
                          );
                        })}
                      </svg>
                    </div>
                  );
                })()}

                {vizMode === 'heatmap' && (
                  <div className="relative h-6 sm:h-7 w-full flex items-stretch gap-[1.5px] sm:gap-[2px] z-10">
                    {rows.map((r, idx) => {
                      const val = r[catId];
                      const isActive = idx === activeIdx;
                      const ratio = scale.max > 0 ? Math.min(1, val / scale.max) : 0;
                      const tintPct = val > 0 ? Math.round(24 + ratio * 72) : 0;
                      return (
                        <div
                          key={r.key}
                          className={`flex-1 rounded-[2px] transition-all ${
                            isActive ? 'ring-1 ring-[var(--ink-primary)] z-10' : ''
                          } ${!r.hasData ? 'border border-dashed border-[var(--border-paper)]' : ''}`}
                          style={
                            val > 0
                              ? { backgroundColor: `color-mix(in srgb, ${meta.fill} ${tintPct}%, var(--card-paper))` }
                              : r.hasData
                                ? { backgroundColor: 'color-mix(in srgb, var(--ink-secondary) 10%, transparent)' }
                                : { backgroundColor: 'transparent' }
                          }
                        />
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          );
        })}

        {/* Single Shared Non-Overlapping Date Axis */}
        <div className="flex items-center gap-2 sm:gap-3 pt-0.5">
          <div className={`${trackLabelWidth} flex-shrink-0`} />
          <div className="relative flex-1 min-w-0 h-4 text-[9.5px] sm:text-[10px] font-mono text-ink-secondary">
            {rows.map((r, idx) => {
              if (!tickIndices.has(idx)) return null;
              const isFirst = idx === 0;
              const isLast = idx === rows.length - 1;
              const leftPct = rows.length <= 1 ? 50 : (idx / (rows.length - 1)) * 100;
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
                  style={{ left: `${leftPct}%`, transform }}
                >
                  {r.axisLabel}
                </span>
              );
            })}
          </div>
        </div>
      </div>

      {/* ================= INTERACTIVE BREAKDOWN (Slider + 4 Compact Tiles) ================= */}
      {activeRow && (
        <div className="pt-2.5 border-t border-[var(--border-paper)] space-y-2.5">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-baseline gap-2 min-w-0">
              <span className="font-serif text-base sm:text-lg font-bold text-ink-primary">
                {activeRow.label}
              </span>
              <span className="text-xs font-mono text-ink-secondary">
                {activeRow.hasData ? `${fmtHM(activeRow.total)} total` : 'No data recorded'}
              </span>
            </div>

            {rows.length > 1 && (
              <input
                type="range"
                min={0}
                max={rows.length - 1}
                value={activeIdx}
                onChange={(e) => setSelectedIdx(Number(e.target.value))}
                aria-label="Inspect date"
                className="w-28 sm:w-44 h-1.5 accent-[var(--ink-primary)] cursor-pointer"
              />
            )}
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
                    {meta.short}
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

      {/* Subtle Missing vs Zero Legend */}
      <div className="flex items-center justify-between flex-wrap gap-2 text-[10px] font-sans text-ink-secondary/80">
        <div className="flex items-center gap-3">
          <span className="inline-flex items-center gap-1">
            <span className="w-2 h-[2px] rounded-full bg-[var(--ink-secondary)]/60" />
            <span>Recorded 0m</span>
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-1 h-1 rounded-full bg-[var(--ink-secondary)]/30" />
            <span>No data</span>
          </span>
        </div>
        <span>Tap or drag to inspect</span>
      </div>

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
          <div className="w-full overflow-x-auto rounded-xl border border-[var(--border-paper)]">
            <table className="w-full border-collapse text-[11px] font-mono">
              <thead className="bg-paper-light border-b border-[var(--border-paper)]">
                <tr>
                  <th className="py-1.5 px-2.5 text-left font-sans font-semibold text-[10px] text-ink-secondary">
                    {isHourly ? 'Hour' : 'Date'}
                  </th>
                  {CAT_ORDER.map((catId) => (
                    <th
                      key={`th-${catId}`}
                      className={`py-1.5 px-2 text-center font-sans font-semibold text-[10px] ${CATEGORY_META[catId].textClass}`}
                    >
                      {CATEGORY_META[catId].short}
                    </th>
                  ))}
                  <th className="py-1.5 px-2.5 text-right font-sans font-semibold text-[10px] text-ink-secondary">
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
                    <td className="py-1.5 px-2.5 text-left whitespace-nowrap text-ink-secondary">
                      {r.label}
                    </td>
                    {CAT_ORDER.map((catId) => (
                      <td
                        key={`td-${catId}-${r.key}`}
                        className={`py-1.5 px-2 text-center whitespace-nowrap ${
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
                    <td className="py-1.5 px-2.5 text-right whitespace-nowrap text-ink-primary font-semibold">
                      {r.hasData ? fmtClock(r.total) : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="bg-paper-light border-t border-[var(--border-paper)]">
                <tr>
                  <td className="py-1.5 px-2.5 font-sans font-bold text-[10px] text-ink-primary">Total</td>
                  {CAT_ORDER.map((catId) => (
                    <td
                      key={`tf-${catId}`}
                      className={`py-1.5 px-2 text-center font-bold ${CATEGORY_META[catId].textClass}`}
                    >
                      {fmtClock(totals[catId])}
                    </td>
                  ))}
                  <td className="py-1.5 px-2.5 text-right font-bold text-ink-primary">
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
