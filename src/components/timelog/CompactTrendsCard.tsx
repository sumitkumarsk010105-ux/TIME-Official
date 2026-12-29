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

function fmtShort(mins: number): string {
  const safe = Math.max(0, Math.round(mins));
  if (safe === 0) return '0h';
  const h = Math.floor(safe / 60);
  const m = safe % 60;
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}

function fmtAxisVal(mins: number, isHourly: boolean): string {
  if (mins <= 0) return isHourly ? '0m' : '0h';
  if (isHourly) return `${Math.round(mins)}m`;
  const hrs = mins / 60;
  return hrs >= 1 ? `${Number.isInteger(hrs) ? hrs : hrs.toFixed(1)}h` : `${Math.round(mins)}m`;
}

function shortDayTick(dayLabel: string, index: number, total: number, isHourly: boolean): string {
  if (isHourly) {
    if (index === 0 || index === 6 || index === 12 || index === 18 || index === total - 1) {
      return `${index}h`;
    }
    return '';
  }
  if (total <= 7) {
    // e.g. "29 Dec" -> "29"
    return dayLabel.split(' ')[0];
  }
  if (total <= 15) {
    if (index === 0 || index === total - 1 || index % 3 === 0) return dayLabel.split(' ')[0];
    return '';
  }
  // 30+ days: show ~5 clean ticks evenly
  const step = Math.max(1, Math.round((total - 1) / 4));
  if (index === 0 || index === total - 1 || index % step === 0) {
    return dayLabel;
  }
  return '';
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

  const bars = useMemo(() => {
    if (isHourly) {
      return hourlyRows.map((h) => ({
        label: `${String(h.hour).padStart(2, '0')}:00`,
        shortLabel: `${h.hour}h`,
        prod: h.prod,
        fitness: h.fitness,
        sleep: h.sleep,
        waste: h.waste,
        total: h.prod + h.fitness + h.sleep + h.waste,
      }));
    }
    return dailyRows.map((d) => ({
      label: d.dayLabel,
      shortLabel: d.dayLabel,
      prod: d.prod,
      fitness: d.fitness,
      sleep: d.sleep,
      waste: d.waste,
      total: d.prod + d.fitness + d.sleep + d.waste,
    }));
  }, [isHourly, dailyRows, hourlyRows]);

  const maxVal = useMemo(() => {
    if (isHourly) return 60;
    let max = 0;
    bars.forEach((b) => {
      const v = selectedCat === 'all' ? b.total : b[selectedCat];
      if (v > max) max = v;
    });
    if (selectedCat !== 'all' && targets && targets[selectedCat]) {
      const t = targets[selectedCat]!;
      const tMax = Math.max(t.min || 0, t.max || 0);
      if (tMax > max) max = tMax;
    }
    if (max <= 0) return 60;
    // Nice round hour ceiling
    const hrs = Math.ceil(max / 60);
    return Math.max(60, hrs * 60);
  }, [bars, isHourly, selectedCat, targets]);

  const targetLineMins = useMemo(() => {
    if (isHourly || selectedCat === 'all' || !targets || !targets[selectedCat]) return null;
    const t = targets[selectedCat]!;
    if (t.min && t.min > 0) return t.min;
    if (t.max && t.max > 0) return t.max;
    return null;
  }, [isHourly, selectedCat, targets]);

  const grandTotal = totals.prod + totals.fitness + totals.sleep + totals.waste;
  const activeBar = activeIdx !== null && bars[activeIdx] ? bars[activeIdx] : null;

  // Compact Donut Ring SVG segments for "All" view
  const donutRadius = 24;
  const donutCirc = 2 * Math.PI * donutRadius;
  const donutSegments = useMemo(() => {
    let offset = 0;
    return CAT_ORDER.map((catId) => {
      const val = totals[catId];
      const frac = grandTotal > 0 ? val / grandTotal : 0;
      const len = frac * donutCirc;
      const seg = { catId, val, pct: Math.round(frac * 100), len, offset };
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

  return (
    <section className="paper-card w-full min-w-0 overflow-hidden rounded-2xl p-4 sm:p-5 bg-paper-card border border-[var(--border-paper)] shadow-sm space-y-4 text-ink-primary">
      {/* Category Filter Pills */}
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
          const cat = CATEGORIES[catId];
          const isActive = selectedCat === catId;
          return (
            <button
              key={catId}
              type="button"
              onClick={() => {
                setSelectedCat(catId);
                setActiveIdx(null);
              }}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-sans font-medium border transition-all ${
                isActive
                  ? 'border-[var(--ink-primary)] bg-stone-100 dark:bg-zinc-800 text-ink-primary font-bold'
                  : 'border-[var(--border-paper)] text-ink-secondary hover:text-ink-primary'
              }`}
            >
              <span className="w-2 h-2 rounded-full flex-shrink-0" style={{ backgroundColor: cat.color }} />
              <span>{SHORT_NAMES[catId]}</span>
            </button>
          );
        })}
      </div>

      {/* Zero-Scroll Responsive Vertical Bar Chart (fits 24h, 7d, 30d, Custom on 1 phone screen!) */}
      <div className="flex gap-2 items-stretch">
        {/* Compact Y-Axis (only ~32px wide) */}
        <div className="flex flex-col justify-between text-right text-[10px] font-mono text-ink-secondary pb-5 w-8 flex-shrink-0 select-none">
          <span>{fmtAxisVal(maxVal, isHourly)}</span>
          <span>{fmtAxisVal(maxVal / 2, isHourly)}</span>
          <span>{fmtAxisVal(0, isHourly)}</span>
        </div>

        {/* Bars Plot */}
        <div className="flex-1 min-w-0 flex flex-col">
          <div className="relative h-44 w-full border-b border-[var(--border-paper)] flex items-end justify-between gap-[2px] sm:gap-1">
            {/* Horizontal grid lines */}
            <div className="absolute inset-x-0 top-0 border-t border-dashed border-[var(--border-paper)] pointer-events-none" />
            <div className="absolute inset-x-0 top-1/2 border-t border-dashed border-[var(--border-paper)] pointer-events-none" />

            {/* Optional Target Reference Line (single category mode) */}
            {targetLineMins !== null && maxVal > 0 && (
              <div
                className="absolute inset-x-0 border-t-2 border-dashed border-[#D2AF26]/80 pointer-events-none z-10"
                style={{ bottom: `${Math.min(100, (targetLineMins / maxVal) * 100)}%` }}
              >
                <span className="absolute right-0 -top-4 px-1 rounded text-[9px] font-mono font-bold bg-paper-card text-[#9A7B0C] dark:text-[#F4B144]">
                  Target {fmtShort(targetLineMins)}
                </span>
              </div>
            )}

            {bars.map((bar, idx) => {
              const totalPct = maxVal > 0 ? Math.min(100, ((selectedCat === 'all' ? bar.total : bar[selectedCat]) / maxVal) * 100) : 0;
              const isSelectedBar = activeIdx === idx;
              return (
                <button
                  key={`${bar.label}-${idx}`}
                  type="button"
                  onClick={() => setActiveIdx((prev) => (prev === idx ? null : idx))}
                  onMouseEnter={() => setActiveIdx(idx)}
                  aria-label={`${bar.label}: ${fmtShort(selectedCat === 'all' ? bar.total : bar[selectedCat])}`}
                  className={`flex-1 h-full flex flex-col justify-end items-stretch focus:outline-none group ${
                    isSelectedBar ? 'opacity-100' : 'hover:opacity-90'
                  }`}
                >
                  <div
                    className={`w-full rounded-t-[3px] overflow-hidden flex flex-col-reverse transition-all duration-200 ${
                      isSelectedBar ? 'ring-1 ring-[#D2AF26] ring-offset-1 ring-offset-transparent' : ''
                    }`}
                    style={{ height: `${Math.max(totalPct, (selectedCat === 'all' ? bar.total : bar[selectedCat]) > 0 ? 2 : 0)}%` }}
                  >
                    {selectedCat === 'all' ? (
                      CAT_ORDER.map((catId) => {
                        const v = bar[catId];
                        if (v <= 0 || bar.total <= 0) return null;
                        const sharePct = (v / bar.total) * 100;
                        return (
                          <div
                            key={catId}
                            style={{
                              height: `${sharePct}%`,
                              backgroundColor: CATEGORIES[catId].color,
                            }}
                          />
                        );
                      })
                    ) : (
                      <div
                        className="w-full h-full"
                        style={{ backgroundColor: CATEGORIES[selectedCat].color }}
                      />
                    )}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Non-Overlapping X-Axis Labels */}
          <div className="flex items-center justify-between h-5 pt-1 text-[9px] sm:text-[10px] font-mono text-ink-secondary select-none">
            {bars.map((bar, idx) => {
              const tick = shortDayTick(bar.shortLabel, idx, bars.length, isHourly);
              return (
                <div key={`x-${idx}`} className="flex-1 text-center overflow-visible whitespace-nowrap">
                  {tick}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Tap/Hover Readout Line */}
      {activeBar && (
        <div className="px-3 py-1.5 rounded-xl bg-stone-100/80 dark:bg-zinc-900 border border-[var(--border-paper)] text-[11px] font-mono flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-ink-secondary">
          <strong className="text-ink-primary">{activeBar.label}:</strong>
          {selectedCat === 'all' ? (
            <>
              <span>Total {fmtShort(activeBar.total)}</span>
              {CAT_ORDER.map((c) =>
                activeBar[c] > 0 ? (
                  <span key={c} className="inline-flex items-center gap-1">
                    <span className="w-2 h-2 rounded-full" style={{ backgroundColor: CATEGORIES[c].color }} />
                    {SHORT_NAMES[c]} {fmtShort(activeBar[c])}
                  </span>
                ) : null
              )}
            </>
          ) : (
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full" style={{ backgroundColor: CATEGORIES[selectedCat].color }} />
              {CATEGORIES[selectedCat].name}: <strong className="text-ink-primary">{fmtShort(activeBar[selectedCat])}</strong>
            </span>
          )}
        </div>
      )}

      {/* Compact Footer: Mini Donut Ring (% Split) in "All" mode OR Total/Avg/Badge in single category mode */}
      {selectedCat === 'all' ? (
        <div className="flex items-center gap-4 pt-2 border-t border-[var(--border-paper)]">
          <div className="relative w-14 h-14 flex-shrink-0">
            <svg className="w-full h-full -rotate-90" viewBox="0 0 60 60">
              <circle cx="30" cy="30" r={donutRadius} fill="none" stroke="var(--border-paper)" strokeWidth="7" />
              {grandTotal > 0 &&
                donutSegments.map((seg) =>
                  seg.len > 0 ? (
                    <circle
                      key={seg.catId}
                      cx="30"
                      cy="30"
                      r={donutRadius}
                      fill="none"
                      stroke={CATEGORIES[seg.catId].color}
                      strokeWidth="7"
                      strokeDasharray={`${seg.len} ${donutCirc}`}
                      strokeDashoffset={-seg.offset}
                    />
                  ) : null
                )}
            </svg>
            <div className="absolute inset-0 flex items-center justify-center text-[10px] font-mono font-bold text-ink-primary">
              {grandTotal > 0 ? fmtShort(grandTotal) : '0h'}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-x-4 gap-y-1 flex-1 min-w-0 text-xs font-mono">
            {donutSegments.map((seg) => (
              <div key={seg.catId} className="flex items-center justify-between gap-1 min-w-0">
                <span className="inline-flex items-center gap-1.5 text-ink-secondary truncate">
                  <span className="w-2 h-2 rounded-full flex-shrink-0" style={{ backgroundColor: CATEGORIES[seg.catId].color }} />
                  {SHORT_NAMES[seg.catId]}
                </span>
                <strong className="text-ink-primary whitespace-nowrap">{seg.pct}%</strong>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--border-paper)] text-xs sm:text-sm font-mono text-ink-secondary">
          <div className="flex items-center gap-3 flex-wrap">
            <span>
              Total: <strong className="text-ink-primary">{fmtShort(totals[selectedCat])}</strong>
            </span>
            {!isHourly && (
              <span>
                Avg: <strong className="text-ink-primary">{fmtShort(Math.round(totals[selectedCat] / Math.max(1, dayCount)))}/d</strong>
              </span>
            )}
          </div>
          {selectedEvaluated && (
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-black border border-[var(--border-paper)] text-ink-primary">
              {selectedEvaluated.trendBadge}
            </span>
          )}
        </div>
      )}
    </section>
  );
});
