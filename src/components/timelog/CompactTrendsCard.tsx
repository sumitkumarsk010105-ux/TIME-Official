import React, { useMemo, useState } from 'react';
import { CATEGORIES, type CategoryId } from '../../types';
import type { DailyTargets } from '../../utils/dailyTargets';
import { evaluateCategoryStatus } from '../../utils/dailyTargets';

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
const SHORT_NAMES: Record<CategoryId, string> = {
  prod: 'Prod',
  fitness: 'Fit',
  sleep: 'Sleep',
  waste: 'Waste',
};

/** Soft pastel fills + original ChronoAnalytics accents so charts stay calm & readable on all 19 themes */
const PASTEL_PALETTE: Record<
  CategoryId,
  {
    fill: string; // soft pastel for bars, donut & tints
    accent: string; // original ChronoAnalytics hex for lines, dots & borders
    textClass: string; // readable text color on light & dark themes
  }
> = {
  prod: {
    fill: '#63C79A',
    accent: '#10B981',
    textClass: 'text-emerald-800 dark:text-emerald-300',
  },
  fitness: {
    fill: '#B39CF7',
    accent: '#8B5CF6',
    textClass: 'text-purple-800 dark:text-purple-300',
  },
  sleep: {
    fill: '#6EBCE8',
    accent: '#0EA5E9',
    textClass: 'text-sky-800 dark:text-sky-300',
  },
  waste: {
    fill: '#EA8596',
    accent: '#E11D48',
    textClass: 'text-rose-800 dark:text-rose-300',
  },
};

/** Compact clock format for matrix cells & totals: 195 -> "3:15", 0 -> "0:00" */
function fmtClock(mins: number): string {
  const safe = Math.max(0, Math.round(mins));
  const h = Math.floor(safe / 60);
  const m = safe % 60;
  return `${h}:${String(m).padStart(2, '0')}`;
}

/** Human readable duration: 195 -> "3h 15m", 60 -> "1h", 0 -> "0h" */
function fmtShort(mins: number): string {
  const safe = Math.max(0, Math.round(mins));
  if (safe === 0) return '0h';
  const h = Math.floor(safe / 60);
  const m = safe % 60;
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}

/** Very compact bar-top label so every bar can display its exact duration cleanly */
function fmtBarTop(mins: number, compact: boolean): string {
  const safe = Math.max(0, Math.round(mins));
  if (safe === 0) return '0';
  if (compact) return fmtClock(safe);
  const h = Math.floor(safe / 60);
  const m = safe % 60;
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}:${String(m).padStart(2, '0')}`;
}

function fmtAxisVal(mins: number, isHourly: boolean): string {
  if (mins <= 0) return isHourly ? '0m' : '0h';
  if (isHourly) return `${Math.round(mins)}m`;
  const hrs = mins / 60;
  return hrs >= 1 ? `${Number.isInteger(hrs) ? hrs : hrs.toFixed(1)}h` : `${Math.round(mins)}m`;
}

/** Short column header number for desktop matrix: "29 Dec" -> "29" */
function colDayNumber(dayLabel: string, isHourly: boolean, hour: number): string {
  if (isHourly) return String(hour).padStart(2, '0');
  return dayLabel.split(' ')[0];
}

/** Subtle theme-aware pastel background tint scaled by value vs category max */
function cellBgStyle(val: number, maxCat: number, fill: string): React.CSSProperties {
  if (val <= 0 || maxCat <= 0) {
    return { backgroundColor: 'transparent' };
  }
  const ratio = Math.min(1, val / maxCat);
  // Soft pastel range from 14% to 42% tint
  const pct = Math.round(14 + ratio * 28);
  return {
    backgroundColor: `color-mix(in srgb, ${fill} ${pct}%, transparent)`,
  };
}

export const CompactTrendsCard: React.FC<CompactTrendsCardProps> = React.memo(({
  isHourly,
  dailyRows,
  hourlyRows,
  totals,
  dayCount,
  targets,
}) => {
  const [selectedCat, setSelectedCat] = useState<'all' | CategoryId>('all');
  const [activeIdx, setActiveIdx] = useState<number | null>(null);

  const rows = useMemo(() => {
    if (isHourly) {
      return hourlyRows.map((h) => ({
        key: `h-${h.hour}`,
        label: `${String(h.hour).padStart(2, '0')}:00`,
        colLabel: colDayNumber('', true, h.hour),
        isToday: false,
        prod: h.prod,
        fitness: h.fitness,
        sleep: h.sleep,
        waste: h.waste,
        total: h.prod + h.fitness + h.sleep + h.waste,
      }));
    }
    return dailyRows.map((d) => ({
      key: d.date,
      label: d.dayLabel,
      colLabel: colDayNumber(d.dayLabel, false, 0),
      isToday: d.isToday,
      prod: d.prod,
      fitness: d.fitness,
      sleep: d.sleep,
      waste: d.waste,
      total: d.prod + d.fitness + d.sleep + d.waste,
    }));
  }, [isHourly, dailyRows, hourlyRows]);

  // Per-category max for matrix color intensity & sparklines
  const catMax = useMemo(() => {
    const m: Record<CategoryId, number> = { prod: 0, fitness: 0, sleep: 0, waste: 0 };
    rows.forEach((r) => {
      CAT_ORDER.forEach((c) => {
        if (r[c] > m[c]) m[c] = r[c];
      });
    });
    return m;
  }, [rows]);

  // Max value for single-category Bar chart
  const singleBarMax = useMemo(() => {
    if (selectedCat === 'all') return 60;
    if (isHourly) return 60;
    let max = catMax[selectedCat];
    if (targets && targets[selectedCat]) {
      const t = targets[selectedCat]!;
      const tMax = Math.max(t.min || 0, t.max || 0);
      if (tMax > max) max = tMax;
    }
    if (max <= 0) return 60;
    const hrs = Math.ceil(max / 60);
    return Math.max(60, hrs * 60);
  }, [selectedCat, isHourly, catMax, targets]);

  const targetLineMins = useMemo(() => {
    if (isHourly || selectedCat === 'all' || !targets || !targets[selectedCat]) return null;
    const t = targets[selectedCat]!;
    if (t.min && t.min > 0) return t.min;
    if (t.max && t.max > 0) return t.max;
    return null;
  }, [isHourly, selectedCat, targets]);

  const targetMetCount = useMemo(() => {
    if (isHourly || selectedCat === 'all' || !targets || !targets[selectedCat]) return null;
    const t = targets[selectedCat]!;
    const min = t.min || 0;
    const max = t.max || Infinity;
    let met = 0;
    rows.forEach((r) => {
      const v = r[selectedCat];
      if (selectedCat === 'waste') {
        if (t.max && t.max > 0 && v <= t.max) met += 1;
      } else if (min > 0 && v >= min && v <= max) {
        met += 1;
      }
    });
    return met;
  }, [isHourly, selectedCat, targets, rows]);

  const grandTotal = totals.prod + totals.fitness + totals.sleep + totals.waste;
  const activeRow = activeIdx !== null && rows[activeIdx] ? rows[activeIdx] : null;

  // Donut Ring SVG segments
  const donutRadius = 38;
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

  const selectedEvaluated =
    selectedCat !== 'all' && targets
      ? evaluateCategoryStatus(
          selectedCat,
          isHourly ? totals[selectedCat] : Math.round(totals[selectedCat] / Math.max(1, dayCount)),
          targets
        )
      : null;

  // Sparkline builder (returns polyline + area path in normalized 0..300 x 0..36 viewBox)
  const buildSparkline = (catId: CategoryId) => {
    const w = 300;
    const h = 34;
    const padY = 4;
    const max = Math.max(1, catMax[catId]);
    const n = rows.length;
    const pts = rows.map((r, i) => {
      const x = n <= 1 ? w / 2 : (i / (n - 1)) * w;
      const y = h - padY - (r[catId] / max) * (h - padY * 2);
      return { x, y, val: r[catId], label: r.label };
    });
    const linePath = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
    const areaPath =
      pts.length > 0
        ? `${linePath} L${pts[pts.length - 1].x.toFixed(1)},${h} L${pts[0].x.toFixed(1)},${h} Z`
        : '';
    return { pts, linePath, areaPath, w, h };
  };

  const compactLabels = rows.length > 10;

  return (
    <section className="paper-card w-full min-w-0 overflow-hidden rounded-2xl p-3.5 sm:p-5 bg-paper-card border border-[var(--border-paper)] shadow-sm space-y-4 text-ink-primary">
      {/* Category Filter Pills */}
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-1.5 flex-wrap">
          <button
            type="button"
            onClick={() => {
              setSelectedCat('all');
              setActiveIdx(null);
            }}
            className={`px-3 py-1 rounded-full text-xs font-sans font-semibold border transition-all ${
              selectedCat === 'all'
                ? 'bg-[var(--ink-primary)] text-[var(--card-paper)] border-transparent'
                : 'border-[var(--border-paper)] text-ink-secondary hover:text-ink-primary'
            }`}
          >
            All
          </button>
          {CAT_ORDER.map((catId) => {
            const pal = PASTEL_PALETTE[catId];
            const isActive = selectedCat === catId;
            return (
              <button
                key={catId}
                type="button"
                onClick={() => {
                  setSelectedCat(catId);
                  setActiveIdx(null);
                }}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-sans border transition-all ${
                  isActive
                    ? `font-bold ${pal.textClass}`
                    : 'border-[var(--border-paper)] text-ink-secondary hover:text-ink-primary font-medium'
                }`}
                style={
                  isActive
                    ? {
                        backgroundColor: `color-mix(in srgb, ${pal.fill} 28%, transparent)`,
                        borderColor: `color-mix(in srgb, ${pal.accent} 45%, transparent)`,
                      }
                    : undefined
                }
              >
                <span
                  className="w-2 h-2 rounded-full flex-shrink-0"
                  style={{ backgroundColor: pal.fill }}
                />
                <span>{SHORT_NAMES[catId]}</span>
              </button>
            );
          })}
        </div>

        {/* Selected/Hovered Date Readout */}
        {activeRow && (
          <div className="text-[11px] font-mono text-ink-secondary">
            <strong className="text-ink-primary">{activeRow.label}</strong>
            {' · '}
            {selectedCat === 'all' ? (
              <span>
                Total <strong className="text-ink-primary">{fmtClock(activeRow.total)}</strong>
              </span>
            ) : (
              <span>
                {SHORT_NAMES[selectedCat]} <strong className="text-ink-primary">{fmtShort(activeRow[selectedCat])}</strong>
              </span>
            )}
          </div>
        )}
      </div>

      {selectedCat === 'all' ? (
        /* ==================== ALL VIEW: MATRIX + SPARKLINES + DONUT ==================== */
        <div className="space-y-4">
          {/* DESKTOP HORIZONTAL MATRIX (every date/hour column + exact h:mm inside every cell) */}
          <div className="hidden md:block w-full overflow-x-auto pb-1">
            <table className="w-full border-separate border-spacing-[2px] text-[10px] font-mono">
              <thead>
                <tr>
                  <th className="sticky left-0 z-10 bg-paper-card text-left pr-2 py-1 text-[10px] font-sans font-semibold text-ink-secondary whitespace-nowrap w-[62px]">
                    {isHourly ? 'Hour' : 'Day'}
                  </th>
                  {rows.map((r, idx) => (
                    <th
                      key={`h-${r.key}`}
                      title={r.label}
                      onMouseEnter={() => setActiveIdx(idx)}
                      className={`text-center py-1 px-0.5 font-mono font-semibold text-[10px] rounded transition-colors ${
                        r.isToday
                          ? 'text-ink-primary underline decoration-2 underline-offset-2'
                          : activeIdx === idx
                            ? 'text-ink-primary bg-stone-200/60 dark:bg-zinc-800/80'
                            : 'text-ink-secondary'
                      }`}
                    >
                      {r.colLabel}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {CAT_ORDER.map((catId) => {
                  const cat = CATEGORIES[catId];
                  const pal = PASTEL_PALETTE[catId];
                  return (
                    <tr key={catId}>
                      <td className="sticky left-0 z-10 bg-paper-card pr-2 py-0.5">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedCat(catId);
                            setActiveIdx(null);
                          }}
                          className={`w-full px-2 py-1 rounded-md text-[10px] font-sans font-bold text-left whitespace-nowrap border hover:opacity-90 transition-opacity ${pal.textClass}`}
                          style={{
                            backgroundColor: `color-mix(in srgb, ${pal.fill} 24%, transparent)`,
                            borderColor: `color-mix(in srgb, ${pal.accent} 32%, transparent)`,
                          }}
                          title={`View ${cat.name} bar chart`}
                        >
                          {SHORT_NAMES[catId]}
                        </button>
                      </td>
                      {rows.map((r, idx) => {
                        const val = r[catId];
                        return (
                          <td
                            key={`${catId}-${r.key}`}
                            onMouseEnter={() => setActiveIdx(idx)}
                            title={`${r.label} · ${cat.name}: ${fmtShort(val)}`}
                            className={`text-center py-1.5 px-0.5 rounded-[4px] whitespace-nowrap transition-all border ${
                              activeIdx === idx
                                ? 'border-[var(--ink-primary)]/40'
                                : 'border-[var(--border-paper)]/50'
                            } ${val > 0 ? 'text-ink-primary font-semibold' : 'text-ink-secondary/45'}`}
                            style={cellBgStyle(val, catMax[catId], pal.fill)}
                          >
                            {val > 0 ? fmtClock(val) : '—'}
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* MOBILE VERTICAL MATRIX (every date/hour row + exact h:mm, ZERO horizontal scroll!) */}
          <div className="md:hidden w-full overflow-hidden rounded-xl border border-[var(--border-paper)]">
            <div className="max-h-[420px] overflow-y-auto">
              <table className="w-full border-collapse text-[11px] font-mono">
                <thead className="sticky top-0 z-10 bg-paper-card border-b border-[var(--border-paper)]">
                  <tr>
                    <th className="py-1.5 px-2 text-left font-sans font-semibold text-[10px] text-ink-secondary">
                      {isHourly ? 'Hour' : 'Day'}
                    </th>
                    {CAT_ORDER.map((catId) => (
                      <th
                        key={`mh-${catId}`}
                        className={`py-1.5 px-1 text-center font-sans font-bold text-[10px] ${PASTEL_PALETTE[catId].textClass}`}
                      >
                        {SHORT_NAMES[catId]}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-paper)]/50">
                  {rows.map((r, idx) => (
                    <tr
                      key={`mr-${r.key}`}
                      onClick={() => setActiveIdx((prev) => (prev === idx ? null : idx))}
                      className={r.isToday ? 'bg-stone-100/70 dark:bg-zinc-800/40' : ''}
                    >
                      <td className={`py-1 px-2 text-left whitespace-nowrap text-[10.5px] ${r.isToday ? 'font-bold text-ink-primary' : 'text-ink-secondary'}`}>
                        {isHourly ? r.label : r.label}
                      </td>
                      {CAT_ORDER.map((catId) => {
                        const val = r[catId];
                        return (
                          <td
                            key={`mc-${catId}-${r.key}`}
                            className={`py-1 px-1 text-center whitespace-nowrap text-[10.5px] ${
                              val > 0 ? 'text-ink-primary font-semibold' : 'text-ink-secondary/40'
                            }`}
                            style={cellBgStyle(val, catMax[catId], PASTEL_PALETTE[catId].fill)}
                          >
                            {val > 0 ? fmtClock(val) : '—'}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
                <tfoot className="sticky bottom-0 z-10 bg-paper-card border-t border-[var(--border-paper)]">
                  <tr>
                    <td className="py-1.5 px-2 font-sans font-bold text-[10px] text-ink-primary">Total</td>
                    {CAT_ORDER.map((catId) => (
                      <td
                        key={`mt-${catId}`}
                        className={`py-1.5 px-1 text-center font-mono font-bold text-[10.5px] ${PASTEL_PALETTE[catId].textClass}`}
                      >
                        {fmtClock(totals[catId])}
                      </td>
                    ))}
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>

          {/* BOTTOM SECTION: Sparklines (desktop) + Donut Summary (both desktop & mobile) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 pt-3 border-t border-[var(--border-paper)] items-center">
            {/* 4 Compact Sparklines (Desktop / Tablet) */}
            <div className="hidden md:flex lg:col-span-8 flex-col gap-2 min-w-0">
              {CAT_ORDER.map((catId) => {
                const pal = PASTEL_PALETTE[catId];
                const sp = buildSparkline(catId);
                return (
                  <button
                    key={`sp-${catId}`}
                    type="button"
                    onClick={() => {
                      setSelectedCat(catId);
                      setActiveIdx(null);
                    }}
                    className="flex items-center gap-3 w-full text-left group hover:opacity-95 transition-opacity"
                  >
                    <span
                      className={`w-12 py-1 rounded-md text-[10px] font-sans font-bold text-center flex-shrink-0 border ${pal.textClass}`}
                      style={{
                        backgroundColor: `color-mix(in srgb, ${pal.fill} 24%, transparent)`,
                        borderColor: `color-mix(in srgb, ${pal.accent} 32%, transparent)`,
                      }}
                    >
                      {SHORT_NAMES[catId]}
                    </span>
                    <div className="w-14 flex-shrink-0 leading-tight">
                      <div className="text-[9px] font-sans text-ink-secondary">Total</div>
                      <div className="text-xs font-mono font-bold text-ink-primary">{fmtClock(totals[catId])}</div>
                    </div>
                    <div className="flex-1 min-w-0 h-9">
                      <svg
                        viewBox={`0 0 ${sp.w} ${sp.h}`}
                        preserveAspectRatio="none"
                        className="w-full h-full overflow-visible"
                      >
                        {sp.areaPath && (
                          <path
                            d={sp.areaPath}
                            fill={`color-mix(in srgb, ${pal.fill} 24%, transparent)`}
                          />
                        )}
                        {sp.linePath && (
                          <path
                            d={sp.linePath}
                            fill="none"
                            stroke={pal.accent}
                            strokeWidth="1.8"
                            vectorEffect="non-scaling-stroke"
                          />
                        )}
                        {sp.pts.map((p, i) => (
                          <circle
                            key={i}
                            cx={p.x}
                            cy={p.y}
                            r={activeIdx === i ? 3.2 : 1.9}
                            fill={pal.accent}
                            vectorEffect="non-scaling-stroke"
                          />
                        ))}
                      </svg>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Donut Ring + Exact Totals & % Split */}
            <div className="lg:col-span-4 flex items-center justify-center sm:justify-start gap-4 lg:border-l lg:border-[var(--border-paper)] lg:pl-4">
              <div className="relative w-24 h-24 sm:w-28 sm:h-28 flex-shrink-0">
                <svg className="w-full h-full -rotate-90" viewBox="0 0 100 100">
                  <circle cx="50" cy="50" r={donutRadius} fill="none" stroke="var(--border-paper)" strokeWidth="11" />
                  {grandTotal > 0 &&
                    donutSegments.map((seg) =>
                      seg.len > 0 ? (
                        <circle
                          key={seg.catId}
                          cx="50"
                          cy="50"
                          r={donutRadius}
                          fill="none"
                          stroke={PASTEL_PALETTE[seg.catId].fill}
                          strokeWidth="11"
                          strokeDasharray={`${seg.len} ${donutCirc}`}
                          strokeDashoffset={-seg.offset}
                        />
                      ) : null
                    )}
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center text-center leading-tight">
                  <span className="text-[9px] font-sans text-ink-secondary">Total</span>
                  <span className="text-xs sm:text-sm font-mono font-bold text-ink-primary">
                    {fmtClock(grandTotal)}
                  </span>
                </div>
              </div>

              <div className="flex flex-col gap-1.5 flex-1 min-w-0 text-xs font-mono">
                {donutSegments.map((seg) => (
                  <button
                    key={`leg-${seg.catId}`}
                    type="button"
                    onClick={() => {
                      setSelectedCat(seg.catId);
                      setActiveIdx(null);
                    }}
                    className="flex items-center justify-between gap-2 text-left hover:opacity-80 transition-opacity"
                  >
                    <span className="inline-flex items-center gap-1.5 text-ink-secondary min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-full flex-shrink-0"
                        style={{ backgroundColor: PASTEL_PALETTE[seg.catId].fill }}
                      />
                      <span className="truncate font-sans">{SHORT_NAMES[seg.catId]}</span>
                    </span>
                    <span className="flex items-center gap-2 whitespace-nowrap">
                      <strong className="text-ink-primary">{fmtClock(seg.val)}</strong>
                      <span className="text-ink-secondary text-[10.5px] w-10 text-right">{seg.pct}%</span>
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      ) : (
        /* ==================== SINGLE CATEGORY VIEW: BAR CHART WITH EVERY HOUR & DATE ==================== */
        <div className="space-y-3">
          <div className="w-full overflow-x-auto pb-1">
            <div
              className="flex gap-2 items-stretch"
              style={{
                minWidth: rows.length > 10 ? `${Math.max(640, rows.length * 36)}px` : '100%',
              }}
            >
              {/* Compact Y-Axis */}
              <div className="flex flex-col justify-between text-right text-[10px] font-mono text-ink-secondary pt-5 pb-6 w-8 flex-shrink-0 select-none">
                <span>{fmtAxisVal(singleBarMax, isHourly)}</span>
                <span>{fmtAxisVal(singleBarMax / 2, isHourly)}</span>
                <span>{fmtAxisVal(0, isHourly)}</span>
              </div>

              {/* Bars + Value Above Every Bar + Every Date Below */}
              <div className="flex-1 min-w-0 flex flex-col pt-5">
                <div className="relative h-44 w-full border-b border-[var(--border-paper)] flex items-end justify-between gap-1 sm:gap-1.5">
                  {/* Horizontal grid lines */}
                  <div className="absolute inset-x-0 top-0 border-t border-dashed border-[var(--border-paper)] pointer-events-none" />
                  <div className="absolute inset-x-0 top-1/2 border-t border-dashed border-[var(--border-paper)] pointer-events-none" />

                  {/* Optional Target Reference Line */}
                  {targetLineMins !== null && singleBarMax > 0 && (
                    <div
                      className="absolute inset-x-0 border-t-2 border-dashed pointer-events-none z-10"
                      style={{
                        bottom: `${Math.min(100, (targetLineMins / singleBarMax) * 100)}%`,
                        borderColor: PASTEL_PALETTE[selectedCat].accent,
                      }}
                    >
                      <span
                        className={`absolute right-0 -top-4 px-1.5 py-0.5 rounded text-[9px] font-mono font-bold border ${PASTEL_PALETTE[selectedCat].textClass}`}
                        style={{
                          backgroundColor: `color-mix(in srgb, ${PASTEL_PALETTE[selectedCat].fill} 26%, var(--card-paper))`,
                          borderColor: `color-mix(in srgb, ${PASTEL_PALETTE[selectedCat].accent} 40%, transparent)`,
                        }}
                      >
                        Target {fmtShort(targetLineMins)}
                      </span>
                    </div>
                  )}

                  {rows.map((r, idx) => {
                    const val = r[selectedCat];
                    const pct = singleBarMax > 0 ? Math.min(100, (val / singleBarMax) * 100) : 0;
                    const isSelectedBar = activeIdx === idx;
                    return (
                      <button
                        key={`b-${r.key}`}
                        type="button"
                        onClick={() => setActiveIdx((prev) => (prev === idx ? null : idx))}
                        onMouseEnter={() => setActiveIdx(idx)}
                        title={`${r.label}: ${fmtShort(val)}`}
                        className="flex-1 h-full flex flex-col justify-end items-center focus:outline-none group min-w-0"
                      >
                        {/* Exact Duration Above Every Bar */}
                        <span
                          className={`mb-1 whitespace-nowrap font-mono leading-none ${
                            compactLabels ? 'text-[8.5px]' : 'text-[9.5px] sm:text-[10px]'
                          } ${val > 0 ? 'font-bold text-ink-primary' : 'text-ink-secondary/45'}`}
                        >
                          {fmtBarTop(val, compactLabels)}
                        </span>
                        <div
                          className={`w-full max-w-[34px] rounded-t-[4px] transition-all duration-200 ${
                            isSelectedBar ? 'ring-2 ring-[var(--ink-primary)]/40' : ''
                          }`}
                          style={{
                            height: `${val > 0 ? Math.max(pct, 3) : 0}%`,
                            backgroundColor: PASTEL_PALETTE[selectedCat].fill,
                          }}
                        />
                      </button>
                    );
                  })}
                </div>

                {/* Every Date / Hour Written Clearly Below Each Bar (Zero Overlap) */}
                <div className="flex items-center justify-between gap-1 sm:gap-1.5 h-6 pt-1.5 text-[9.5px] sm:text-[10px] font-mono text-ink-secondary select-none">
                  {rows.map((r, idx) => (
                    <div
                      key={`bx-${r.key}`}
                      className={`flex-1 text-center whitespace-nowrap ${
                        r.isToday || activeIdx === idx ? 'font-bold text-ink-primary' : ''
                      }`}
                    >
                      {r.colLabel}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* 3-Column Summary Footer */}
          <div className="grid grid-cols-3 gap-2 pt-3 border-t border-[var(--border-paper)] text-center">
            <div>
              <div className="text-[10px] sm:text-xs font-sans text-ink-secondary">Total</div>
              <div className="text-sm sm:text-base font-mono font-bold text-ink-primary">
                {fmtShort(totals[selectedCat])}
              </div>
            </div>
            <div className="border-x border-[var(--border-paper)] px-2">
              <div className="text-[10px] sm:text-xs font-sans text-ink-secondary">
                {isHourly ? 'Hours Logged' : 'Avg/day'}
              </div>
              <div className="text-sm sm:text-base font-mono font-bold text-ink-primary">
                {isHourly
                  ? `${rows.filter((r) => r[selectedCat] > 0).length}/24`
                  : fmtShort(Math.round(totals[selectedCat] / Math.max(1, dayCount)))}
              </div>
            </div>
            <div>
              <div className="text-[10px] sm:text-xs font-sans text-ink-secondary">
                {targetMetCount !== null ? 'Target met' : 'Status'}
              </div>
              <div className="text-sm sm:text-base font-mono font-bold text-ink-primary">
                {targetMetCount !== null
                  ? `${targetMetCount}/${rows.length}d`
                  : selectedEvaluated
                    ? selectedEvaluated.trendBadge
                    : '—'}
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
});
