import React, { useEffect, useMemo, useRef, useState } from 'react';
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
    short: string;
    fill: string;
    ink: string;
    tileBg: string;
  }
> = {
  prod: {
    name: 'Productive',
    short: 'Prod',
    fill: 'var(--category-prod-fill)',
    ink: 'var(--category-prod-ink)',
    tileBg: 'color-mix(in srgb, var(--category-prod-fill) 17%, var(--card-paper))',
  },
  fitness: {
    name: 'Fitness',
    short: 'Fit',
    fill: 'var(--category-fitness-fill)',
    ink: 'var(--category-fitness-ink)',
    tileBg: 'color-mix(in srgb, var(--category-fitness-fill) 17%, var(--card-paper))',
  },
  sleep: {
    name: 'Sleep',
    short: 'Sleep',
    fill: 'var(--category-sleep-fill)',
    ink: 'var(--category-sleep-ink)',
    tileBg: 'color-mix(in srgb, var(--category-sleep-fill) 17%, var(--card-paper))',
  },
  waste: {
    name: 'Waste',
    short: 'Waste',
    fill: 'var(--category-waste-fill)',
    ink: 'var(--category-waste-ink)',
    tileBg: 'color-mix(in srgb, var(--category-waste-fill) 17%, var(--card-paper))',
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

const DESKTOP_TRENDS_QUERY = '(min-width: 1280px)';
// An 11px two-digit label needs ~13.2px. A 25px slot keeps a crisp ~21px bar
// plus a 4px gutter and ~8px breathing room around labels, fitting 45d in one row
// at 1280px and up to 52d at 1440px+ without horizontal scrolling or crowding.
const DESKTOP_SLOT_WIDTH = 25;

/** Choose balanced slots-per-block based on range and measured track pixel width */
function computeSlotsPerBlock(
  total: number,
  trackWidth: number,
  isHourly: boolean,
  isDesktop = false,
): number {
  if (total <= 0) return 1;
  if (isDesktop) {
    const capacity = Math.max(1, Math.floor(trackWidth / DESKTOP_SLOT_WIDTH));
    return Math.ceil(total / Math.ceil(total / capacity));
  }

  // Sized so 15 two-digit columns fit cleanly on standard phones (~360px+); dynamically reduces on narrower screens (e.g. 320px)
  const minSlotPx = isHourly ? 17 : 16;
  const maxFit = Math.max(4, Math.floor(Math.max(160, trackWidth) / minSlotPx));

  // Default wrapping preferences
  let preferred: number;
  if (isHourly) {
    preferred = 12; // 12 + 12 hours
  } else if (total <= 7) {
    preferred = total; // Single block of 7 days
  } else {
    preferred = 15; // 30d -> 15 + 15, Custom -> max 15/block
  }

  const cap = Math.min(preferred, maxFit);
  const numBlocks = Math.max(1, Math.ceil(total / cap));
  return Math.ceil(total / numBlocks);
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
  const [slotsPerBlock, setSlotsPerBlock] = useState<number>(() =>
    computeSlotsPerBlock(isHourly ? 24 : dailyRows.length, 600, isHourly)
  );
  const trackMeasureRef = useRef<HTMLDivElement | null>(null);
  const gestureRef = useRef<{
    active: boolean;
    pointerId: number | null;
    pointerType: string;
    startX: number;
    startY: number;
    axis: 'none' | 'x' | 'y';
    moved: boolean;
  }>({
    active: false,
    pointerId: null,
    pointerType: '',
    startX: 0,
    startY: 0,
    axis: 'none',
    moved: false,
  });
  const rafMoveRef = useRef<number | null>(null);
  const totalCount = isHourly ? hourlyRows.length : dailyRows.length;

  // Measure actual track width via rAF-throttled ResizeObserver and update state ONLY when integer slot count changes
  useEffect(() => {
    const el = trackMeasureRef.current;
    if (!el) return;
    const desktop = window.matchMedia(DESKTOP_TRENDS_QUERY);
    let rafId: number | null = null;
    const measure = () => {
      const w = el.getBoundingClientRect().width;
      if (w <= 0) return;
      const next = computeSlotsPerBlock(totalCount, w, isHourly, desktop.matches);
      setSlotsPerBlock((prev) => (prev === next ? prev : next));
    };
    const schedule = () => {
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = null;
        measure();
      });
    };
    measure();
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', schedule, { passive: true });
      return () => {
        if (rafId !== null) window.cancelAnimationFrame(rafId);
        window.removeEventListener('resize', schedule);
      };
    }
    const ro = new ResizeObserver(schedule);
    ro.observe(el);
    desktop.addEventListener('change', schedule);
    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      ro.disconnect();
      desktop.removeEventListener('change', schedule);
    };
  }, [totalCount, isHourly]);

  const rows = useMemo(() => {
    if (isHourly) {
      return hourlyRows.map((h) => {
        const total = h.prod + h.fitness + h.sleep + h.waste;
        return {
          key: `h-${h.hour}`,
          label: `${String(h.hour).padStart(2, '0')}:00`,
          shortLabel: String(h.hour).padStart(2, '0'),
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
      const dayNum = d.dayLabel.split(' ')[0];
      return {
        key: d.date,
        label: d.dayLabel,
        shortLabel: dayNum.padStart(2, '0'),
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

  // One common Y-axis scale across ALL categories and ALL wrapped blocks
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

  // Balanced chronological blocks (purely derived from memoized integer slotsPerBlock)
  const blocks = useMemo(() => {
    const spb = Math.max(1, slotsPerBlock);
    const out: Array<{ start: number; items: typeof rows; rangeLabel: string }> = [];
    for (let start = 0; start < rows.length; start += spb) {
      const items = rows.slice(start, start + spb);
      if (items.length === 0) continue;
      const first = items[0].label;
      const last = items[items.length - 1].label;
      out.push({
        start,
        items,
        rangeLabel: first === last ? first : `${first} – ${last}`,
      });
    }
    return out;
  }, [rows, slotsPerBlock]);

  const updateIndexFromBlockPointer = (
    clientX: number,
    el: HTMLDivElement,
    blockStart: number,
    blockLen: number
  ) => {
    if (slotsPerBlock <= 0 || blockLen <= 0) return;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0) return;
    const frac = Math.max(0, Math.min(0.9999, (clientX - rect.left) / rect.width));
    const localIdx = Math.floor(frac * slotsPerBlock);
    if (localIdx < 0 || localIdx >= blockLen) return;
    const nextIdx = blockStart + localIdx;
    if (rafMoveRef.current !== null) window.cancelAnimationFrame(rafMoveRef.current);
    rafMoveRef.current = window.requestAnimationFrame(() => {
      rafMoveRef.current = null;
      setSelectedIdx((prev) => (prev === nextIdx ? prev : nextIdx));
    });
  };

  const trackLabelWidth = 'w-[38px] sm:w-[46px] xl:w-14';
  const gridTemplate = `repeat(${slotsPerBlock}, minmax(0, 1fr))`;

  return (
    <section className="paper-card w-full min-w-0 rounded-2xl p-2 sm:p-4 xl:py-2 xl:px-3.5 bg-paper-card border border-[var(--border-paper)] shadow-sm space-y-2.5 xl:space-y-1.5 text-ink-primary">
      {/* Compact Header Strip: Common Scale + Averages */}
      <div className="flex items-center justify-between flex-wrap gap-x-3 gap-y-1 text-[9.5px] sm:text-[10px] xl:text-[11px] font-mono text-ink-secondary">
        <span>Scale: 0 – {fmtScaleMax(sharedMax, isHourly)}</span>
        <div className="flex items-center flex-wrap gap-x-2.5 gap-y-0.5">
          {CAT_ORDER.map((catId) => (
            <span key={`avg-${catId}`} className="inline-flex items-center gap-1 whitespace-nowrap">
              <span
                className="w-1.5 h-1.5 rounded-full flex-shrink-0"
                style={{ backgroundColor: CATEGORY_META[catId].fill }}
              />
              <span className="font-sans text-ink-secondary">{CATEGORY_META[catId].short}</span>
              <span className="text-ink-primary font-semibold">
                {isHourly ? fmtHM(totals[catId]) : `${fmtHM(catMetaStats[catId].avg)}/d`}
              </span>
            </span>
          ))}
        </div>
      </div>

      {/* Wrapped Chronological Chart Blocks inside ONE unified card */}
      <div className="space-y-3 select-none">
        {blocks.map((block, bIdx) => {
          const activeLocalIdx =
            activeIdx >= block.start && activeIdx < block.start + block.items.length
              ? activeIdx - block.start
              : null;
          const indicatorLeftPct =
            activeLocalIdx !== null ? ((activeLocalIdx + 0.5) / slotsPerBlock) * 100 : null;
          const emptySlots = Math.max(0, slotsPerBlock - block.items.length);

          return (
            <div key={`blk-${block.start}`} className="space-y-1">
              {/* Compact Block Range Label (only when wrapped into multiple blocks) */}
              {blocks.length > 1 && (
                <div className="flex items-center gap-1.5 sm:gap-2">
                  <div className={`${trackLabelWidth} flex-shrink-0`} />
                  <div className="text-[9px] sm:text-[9.5px] xl:text-[11px] font-mono font-semibold text-ink-secondary leading-none">
                    {block.rangeLabel}
                  </div>
                </div>
              )}

              {/* Block Grid: Shared left label column + Exact equal-column track column */}
              <div className="flex items-stretch gap-1 sm:gap-2 min-w-0">
                {/* Left Compact Category Labels */}
                <div className={`${trackLabelWidth} flex-shrink-0 flex flex-col gap-1`}>
                  {CAT_ORDER.map((catId) => {
                    const meta = CATEGORY_META[catId];
                    return (
                      <div
                        key={`lbl-${bIdx}-${catId}`}
                        className="h-7 sm:h-8 xl:h-7 flex items-center gap-1 min-w-0"
                      >
                        <span
                          className="w-1.5 h-1.5 rounded-full flex-shrink-0"
                          style={{ backgroundColor: meta.fill }}
                        />
                        <span className="text-[9px] sm:text-[10.5px] xl:text-xs font-sans font-semibold text-ink-primary truncate">
                          {meta.short}
                        </span>
                      </div>
                    );
                  })}
                  {/* Spacer matching X-axis label row height */}
                  <div className="h-4" />
                </div>

                {/* Right Track Column (single shared coordinate space for all 4 rows, axis & indicator) */}
                <div
                  ref={bIdx === 0 ? trackMeasureRef : undefined}
                  className="relative flex-1 min-w-0 touch-pan-y cursor-crosshair"
                  onPointerDown={(e) => {
                    gestureRef.current = {
                      active: true,
                      pointerId: e.pointerId,
                      pointerType: e.pointerType,
                      startX: e.clientX,
                      startY: e.clientY,
                      axis: e.pointerType === 'mouse' ? 'x' : 'none',
                      moved: false,
                    };
                    if (e.pointerType === 'mouse') {
                      e.currentTarget.setPointerCapture(e.pointerId);
                      updateIndexFromBlockPointer(
                        e.clientX,
                        e.currentTarget,
                        block.start,
                        block.items.length
                      );
                    }
                  }}
                  onPointerMove={(e) => {
                    if (e.pointerType === 'mouse') {
                      updateIndexFromBlockPointer(
                        e.clientX,
                        e.currentTarget,
                        block.start,
                        block.items.length
                      );
                      return;
                    }
                    const g = gestureRef.current;
                    if (!g.active || g.pointerId !== e.pointerId || g.axis === 'y') return;

                    if (g.axis === 'none') {
                      const dx = e.clientX - g.startX;
                      const dy = e.clientY - g.startY;
                      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
                      if (Math.abs(dx) > Math.abs(dy)) {
                        g.axis = 'x';
                        g.moved = true;
                        try {
                          e.currentTarget.setPointerCapture(e.pointerId);
                        } catch {
                          // ignore if browser already released pointer
                        }
                      } else {
                        g.axis = 'y';
                        return;
                      }
                    }

                    updateIndexFromBlockPointer(
                      e.clientX,
                      e.currentTarget,
                      block.start,
                      block.items.length
                    );
                  }}
                  onPointerUp={(e) => {
                    const g = gestureRef.current;
                    if (
                      g.active &&
                      g.pointerId === e.pointerId &&
                      e.pointerType !== 'mouse' &&
                      g.axis === 'none' &&
                      !g.moved
                    ) {
                      updateIndexFromBlockPointer(
                        e.clientX,
                        e.currentTarget,
                        block.start,
                        block.items.length
                      );
                    }
                    if (g.pointerId === e.pointerId) {
                      g.active = false;
                      g.pointerId = null;
                      g.axis = 'none';
                      g.moved = false;
                    }
                  }}
                  onPointerCancel={(e) => {
                    const g = gestureRef.current;
                    if (g.pointerId === e.pointerId) {
                      g.active = false;
                      g.pointerId = null;
                      g.axis = 'none';
                      g.moved = false;
                    }
                  }}
                >
                  {/* Shared Thin Vertical Selection Indicator across all 4 tracks & axis */}
                  {indicatorLeftPct !== null && (
                    <div
                      className="absolute top-0 bottom-4 w-[1px] bg-[var(--border-paper-strong)] pointer-events-none z-20"
                      style={{
                        left: `${indicatorLeftPct}%`,
                        transform: 'translateX(-50%)',
                      }}
                    />
                  )}

                  {/* 4 Aligned Category Tracks */}
                  <div className="flex flex-col gap-1">
                    {CAT_ORDER.map((catId) => {
                      const meta = CATEGORY_META[catId];
                      const stat = catMetaStats[catId];
                      const targetPct =
                        stat.target !== null && sharedMax > 0
                          ? Math.min(96, Math.max(4, (stat.target / sharedMax) * 100))
                          : null;

                      return (
                        <div
                          key={`trk-${bIdx}-${catId}`}
                          className="relative h-7 sm:h-8 xl:h-7 w-full border-b border-[var(--chart-grid)] grid items-end z-10"
                          style={{ gridTemplateColumns: gridTemplate }}
                        >
                          {/* Optional Target Dashed Line */}
                          {targetPct !== null && (
                            <div
                              className="absolute inset-x-0 border-t border-dashed pointer-events-none z-10"
                              style={{
                                bottom: `${targetPct}%`,
                                borderColor: `color-mix(in srgb, ${meta.ink} 62%, transparent)`,
                              }}
                            />
                          )}

                          {block.items.map((r, li) => {
                            const val = r[catId];
                            const isActive = block.start + li === activeIdx;
                            const heightPct =
                              val > 0 ? Math.max(4, Math.min(100, (val / sharedMax) * 100)) : 0;
                            return (
                              <div
                                key={`${catId}-${r.key}`}
                                className="h-full flex flex-col justify-end items-center px-[1px] sm:px-[2px] min-w-0"
                              >
                                {val > 0 ? (
                                  <div
                                    className={`w-full rounded-t-[2px] ${
                                      isActive ? 'opacity-100' : 'opacity-90'
                                    }`}
                                    style={{
                                      height: `${heightPct}%`,
                                      backgroundColor: meta.fill,
                                    }}
                                  />
                                ) : r.hasData ? (
                                  /* Recorded zero only */
                                  <div className="w-full h-[1.5px] bg-[var(--border-paper-strong)]" />
                                ) : null /* Missing data: render nothing */}
                              </div>
                            );
                          })}

                          {/* Trailing empty grid slots to keep uniform bar width on final block */}
                          {emptySlots > 0 &&
                            Array.from({ length: emptySlots }).map((_, ei) => (
                              <div key={`pad-${ei}`} className="h-full" />
                            ))}
                        </div>
                      );
                    })}

                    {/* Single Shared Equal-Column X-Axis Label Row (every slot centered beneath its bar!) */}
                    <div
                      className="h-4 w-full grid items-center"
                      style={{ gridTemplateColumns: gridTemplate }}
                    >
                      {block.items.map((r, li) => {
                        const isActive = block.start + li === activeIdx;
                        return (
                          <span
                            key={`lblx-${r.key}`}
                            className={`text-center font-mono leading-none whitespace-nowrap overflow-hidden tracking-tighter text-[8px] sm:text-[9.5px] xl:text-[11px] ${
                              isActive
                                ? 'font-bold text-ink-primary'
                                : r.isToday
                                  ? 'font-semibold text-ink-primary'
                                  : 'text-ink-secondary'
                            }`}
                          >
                            {r.shortLabel}
                          </span>
                        );
                      })}
                      {emptySlots > 0 &&
                        Array.from({ length: emptySlots }).map((_, ei) => (
                          <span key={`padx-${ei}`} />
                        ))}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Selected Date / Hour Interactive Breakdown (4 compact tiles) */}
      {activeRow && (
        <div className="pt-2 xl:pt-1.5 border-t border-[var(--border-paper)] space-y-2 xl:space-y-1.5">
          <div className="flex items-baseline justify-between gap-2 flex-wrap">
            <div className="flex items-baseline gap-2 min-w-0">
              <span className="font-serif text-base sm:text-lg xl:text-base xl:tracking-normal font-bold text-ink-primary">
                {activeRow.label}
              </span>
              <span className="text-xs font-mono text-ink-secondary">
                {activeRow.hasData ? `${fmtHM(activeRow.total)} total` : 'No data recorded'}
              </span>
            </div>
            <span className="text-[10px] font-sans text-ink-secondary">
              {activeRow.hasData ? 'Recorded' : 'Missing'}
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 sm:gap-2">
            {CAT_ORDER.map((catId) => {
              const meta = CATEGORY_META[catId];
              const val = activeRow[catId];
              return (
                <div
                  key={`tile-${catId}`}
                  className="px-2.5 py-1.5 xl:py-1 rounded-xl border border-[var(--border-paper)] flex items-center justify-between gap-1.5 min-w-0"
                  style={{ backgroundColor: meta.tileBg }}
                >
                  <span className="text-[10.5px] sm:text-[11px] font-sans font-semibold truncate" style={{ color: meta.ink }}>
                    {meta.short}
                  </span>
                  <span
                    className={`text-[11px] sm:text-xs font-mono font-bold whitespace-nowrap ${
                      activeRow.hasData ? 'text-ink-primary' : 'text-ink-muted'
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
