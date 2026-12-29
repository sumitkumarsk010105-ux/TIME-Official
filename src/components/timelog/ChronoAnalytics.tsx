import React, { useMemo, useState, useRef, useEffect } from 'react';
import {
  FileDown,
  TrendingUp,
  Calendar,
} from 'lucide-react';
import type { Activity } from '../../types/timelog';
import { getTodayDateString, loadDayActivities } from '../../utils/timelogStorage';
import type { CuratedQuote } from '../../data/quotes';
import { QuoteBanner } from '../QuoteBanner';
import { ConsistencyHeatmap } from './ConsistencyHeatmap';
import { PlanGoalsSummaryCard } from './PlanGoalsSummaryCard';
import type { DailyPlanTask, GoalItem } from '../../utils/dailyPlanStorage';
import {
  evaluateCategoryStatus,
  targetLabel,
  type DailyTargets,
  type EvaluatedTargetStatus,
  type TargetCategory,
} from '../../utils/dailyTargets';
import {
  buildSmoothCurvePaths,
  computeAxisLabelLayout,
  computeCustomRangeWindow,
  computeTodayBreakdown,
  formatHourlyAxisLabel,
  formatHourlyTooltipLabel,
  formatMultiDayAxisLabel,
} from '../../utils/analyticsMath';
import { useModalKeyboard } from '../../utils/useModalKeyboard';

function formatToDDMMYYYY(dateStr: string): string {
  if (!dateStr) return '';
  const parts = dateStr.split('-');
  if (parts.length === 3) {
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
  }
  return dateStr;
}

interface ChronoAnalyticsProps {
  currentDate: string; // 'YYYY-MM-DD'
  activities: Activity[];
  timeFormat?: '24h' | '12h';
  userName?: string;
  quote?: CuratedQuote;
  onNextQuote?: () => void;
  dailyPlans?: Record<string, DailyPlanTask[]>;
  goals?: GoalItem[];
  targets: DailyTargets;
}

interface CategoryVisualSpec {
  key: TargetCategory;
  minutesField: 'prodMinutes' | 'fitnessMinutes' | 'sleepMinutes' | 'wasteMinutes';
  label: string;
  hourlyTitle: string;
  colorHex: string;
  gradId: string;
  dotClass: string;
  cardClass: string;
  titleClass: string;
  valueClass: string;
  pctClass: string;
  pillClass: string;
}

const CATEGORY_SPECS: ReadonlyArray<CategoryVisualSpec> = [
  {
    key: 'prod',
    minutesField: 'prodMinutes',
    label: 'Productive',
    hourlyTitle: 'Productive Time by Hour (24h Timeline)',
    colorHex: '#10B981',
    gradId: 'prodGrad',
    dotClass: 'bg-emerald-600',
    cardClass: 'border-emerald-200 dark:border-emerald-900/40 bg-emerald-50/40 dark:bg-emerald-950/20',
    titleClass: 'text-emerald-800 dark:text-emerald-300',
    valueClass: 'text-emerald-700 dark:text-emerald-400',
    pctClass: 'text-emerald-600 dark:text-emerald-400',
    pillClass: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20',
  },
  {
    key: 'fitness',
    minutesField: 'fitnessMinutes',
    label: 'Fitness & Wellness',
    hourlyTitle: 'Fitness & Wellness by Hour (24h Timeline)',
    colorHex: '#8B5CF6',
    gradId: 'fitnessGrad',
    dotClass: 'bg-purple-500',
    cardClass: 'border-purple-200 dark:border-purple-900/40 bg-purple-50/40 dark:bg-purple-950/20',
    titleClass: 'text-purple-800 dark:text-purple-300',
    valueClass: 'text-purple-700 dark:text-purple-400',
    pctClass: 'text-purple-600 dark:text-purple-400',
    pillClass: 'bg-purple-500/10 text-purple-600 dark:text-purple-400 border-purple-500/20',
  },
  {
    key: 'sleep',
    minutesField: 'sleepMinutes',
    label: 'Sleep & Recovery',
    hourlyTitle: 'Sleep & Recovery by Hour (24h Timeline)',
    colorHex: '#0EA5E9',
    gradId: 'sleepGrad',
    dotClass: 'bg-sky-500',
    cardClass: 'border-sky-200 dark:border-sky-900/40 bg-sky-50/40 dark:bg-sky-950/20',
    titleClass: 'text-sky-800 dark:text-sky-300',
    valueClass: 'text-sky-700 dark:text-sky-400',
    pctClass: 'text-sky-600 dark:text-sky-400',
    pillClass: 'bg-sky-500/10 text-sky-600 dark:text-sky-400 border-sky-500/20',
  },
  {
    key: 'waste',
    minutesField: 'wasteMinutes',
    label: 'Procrastination',
    hourlyTitle: 'Procrastination by Hour (24h Timeline)',
    colorHex: '#E11D48',
    gradId: 'wasteGrad',
    dotClass: 'bg-rose-600',
    cardClass: 'border-red-200 dark:border-red-900/40 bg-red-50/40 dark:bg-red-950/20',
    titleClass: 'text-red-800 dark:text-red-300',
    valueClass: 'text-red-700 dark:text-red-400',
    pctClass: 'text-red-600 dark:text-red-400',
    pillClass: 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20',
  },
];

function badgeClassesForStatus(evaluated: EvaluatedTargetStatus): string {
  switch (evaluated.tone) {
    case 'beast':
      return 'bg-gradient-to-r from-purple-500/20 to-[#D2AF26]/20 text-purple-700 dark:text-purple-300 border border-purple-500/40 shadow-xs';
    case 'emeraldStrong':
      return 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30';
    case 'emerald':
      return 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30';
    case 'amber':
      return 'bg-[#D2AF26]/15 text-[#9A7408] dark:text-[#D2AF26] border border-[#D2AF26]/35';
    case 'orange':
      return 'bg-orange-500/15 text-orange-700 dark:text-orange-400 border border-orange-500/30';
    case 'rose':
      return `bg-rose-500/15 text-rose-700 dark:text-rose-400 border border-rose-500/40${evaluated.tier === 'zombie' ? ' animate-pulse' : ''}`;
    case 'neutral':
    default:
      return 'bg-stone-500/10 text-stone-700 dark:text-stone-300 border border-stone-400/25';
  }
}

function estimateInitialChartWidth(twoCols: boolean): number {
  if (typeof window === 'undefined') return 320;
  const vw = window.innerWidth;
  const containerPad = vw >= 1024 ? 64 : vw >= 640 ? 48 : 32;
  const maxContainer = vw >= 1280 ? 1152 : 1024;
  const containerW = Math.min(vw - containerPad, maxContainer - containerPad);
  const cols = twoCols && vw >= 1024 ? 2 : 1;
  const gapPx = cols === 2 ? 16 : 0;
  const cardW = (containerW - gapPx) / cols;
  const cardPad = vw >= 640 ? 40 : 32;
  return Math.max(220, Math.floor(cardW - cardPad));
}

export const ChronoAnalytics: React.FC<ChronoAnalyticsProps> = React.memo(({
  currentDate,
  activities,
  timeFormat = '12h',
  userName = 'Traveler',
  quote,
  onNextQuote,
  targets,
  dailyPlans = {},
  goals = [],
}) => {
  const [analyticsSubTab, setAnalyticsSubTab] = useState<'overview' | 'trends' | 'plans'>('overview');
  const [selectedPreset, setSelectedPreset] = useState<'today' | 7 | 14 | 30 | 'custom'>(7);
  const [customStartDate, setCustomStartDate] = useState(() => {
    const d = new Date(`${currentDate}T12:00:00`);
    d.setDate(d.getDate() - 6);
    return getTodayDateString(d);
  });
  const [customEndDate, setCustomEndDate] = useState(currentDate);
  const [showCustomPicker, setShowCustomPicker] = useState(false);

  useModalKeyboard(
    showCustomPicker,
    () => setShowCustomPicker(false),
    () => {
      setSelectedPreset('custom');
      setShowCustomPicker(false);
    }
  );

  const [activeTooltip, setActiveTooltip] = useState<{
    cardKey: string;
    idx: number;
    label: string;
    val: number;
    colorHex: string;
    x: number;
    y: number;
    pinned?: boolean;
  } | null>(null);

  // Two-column layout for 7-day periods or custom ranges <= 7 days; single-column for 24h or >7 days
  const useTwoColumnGrid = useMemo(() => {
    if (selectedPreset === 7) return true;
    if (selectedPreset === 'custom') {
      return computeCustomRangeWindow(customStartDate, customEndDate).dayCount <= 7;
    }
    return false;
  }, [selectedPreset, customStartDate, customEndDate]);

  // Dynamic card content width observer
  const cardsContainerRef = useRef<HTMLDivElement>(null);
  const [chartWidth, setChartWidth] = useState<number>(() => estimateInitialChartWidth(useTwoColumnGrid));

  useEffect(() => {
    if (!cardsContainerRef.current) return;
    const updateWidth = () => {
      const el = cardsContainerRef.current;
      if (!el) return;
      const containerWidth = el.clientWidth;
      if (containerWidth > 100) {
        const cols = useTwoColumnGrid && window.innerWidth >= 1024 ? 2 : 1;
        const gapPx = cols === 2 ? 16 : 0;
        const cardW = (containerWidth - gapPx) / cols;
        const pad = window.innerWidth >= 640 ? 40 : 32;
        const next = Math.max(220, Math.floor(cardW - pad));
        setChartWidth((prev) => (Math.abs(next - prev) >= 4 ? next : prev));
      }
    };

    updateWidth();
    const ro = new ResizeObserver(updateWidth);
    ro.observe(cardsContainerRef.current);
    window.addEventListener('resize', updateWidth);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', updateWidth);
    };
  }, [useTwoColumnGrid]);

  const todayBreakdown = useMemo(() => computeTodayBreakdown(activities), [activities]);

  const trendData = useMemo(() => {
    let dayCount = 7;
    let targetEndDate = currentDate;

    if (selectedPreset === 'today') {
      dayCount = 1;
    } else if (typeof selectedPreset === 'number') {
      dayCount = selectedPreset;
    } else if (selectedPreset === 'custom') {
      const customRange = computeCustomRangeWindow(customStartDate, customEndDate);
      dayCount = customRange.dayCount;
      targetEndDate = customRange.endDate;
    }

    const [year, month, day] = targetEndDate.split('-').map(Number);
    const baseDate = new Date(year, (month || 1) - 1, day || 1);

    const rawDays: {
      dateStr: string;
      year: number;
      dayNum: string;
      isToday: boolean;
      prodMinutes: number;
      fitnessMinutes: number;
      sleepMinutes: number;
      wasteMinutes: number;
      totalMinutes: number;
    }[] = [];

    for (let i = dayCount - 1; i >= 0; i--) {
      const d = new Date(baseDate);
      d.setDate(d.getDate() - i);
      const yStr = d.getFullYear();
      const mStr = String(d.getMonth() + 1).padStart(2, '0');
      const dStr = String(d.getDate()).padStart(2, '0');
      const dateStr = `${yStr}-${mStr}-${dStr}`;
      const isToday = dateStr === currentDate;

      const dayActs = isToday ? activities : loadDayActivities(dateStr);
      let prodMinutes = 0;
      let fitnessMinutes = 0;
      let sleepMinutes = 0;
      let wasteMinutes = 0;
      let totalMinutes = 0;

      dayActs.forEach((act) => {
        const dur = Math.max(0, act.endMinute - act.startMinute);
        totalMinutes += dur;
        const cat = (act.category as string) === 'health' ? 'fitness' : act.category;
        if (cat === 'prod') prodMinutes += dur;
        else if (cat === 'fitness') fitnessMinutes += dur;
        else if (cat === 'sleep') sleepMinutes += dur;
        else if (cat === 'waste') wasteMinutes += dur;
      });

      rawDays.push({
        dateStr,
        year: yStr,
        dayNum: String(d.getDate()),
        isToday,
        prodMinutes,
        fitnessMinutes,
        sleepMinutes,
        wasteMinutes,
        totalMinutes,
      });
    }

    const spansMultipleYears =
      rawDays.length > 1 && rawDays[0].year !== rawDays[rawDays.length - 1].year;

    const days = rawDays.map((d) => ({
      ...d,
      dayLabel: formatMultiDayAxisLabel(d.dateStr, spansMultipleYears),
    }));

    const totalProd = days.reduce((sum, d) => sum + d.prodMinutes, 0);
    const totalFitness = days.reduce((sum, d) => sum + d.fitnessMinutes, 0);
    const totalSleep = days.reduce((sum, d) => sum + d.sleepMinutes, 0);
    const totalWaste = days.reduce((sum, d) => sum + d.wasteMinutes, 0);

    const maxProdMins = Math.max(60, ...days.map((d) => d.prodMinutes));
    const maxFitnessMins = Math.max(60, ...days.map((d) => d.fitnessMinutes));
    const maxSleepMins = Math.max(60, ...days.map((d) => d.sleepMinutes));
    const maxWasteMins = Math.max(60, ...days.map((d) => d.wasteMinutes));

    // Hourly buckets for Today 24h timeline (00:00..23:00 in 24h mode, 12 AM..11 PM in 12h mode)
    const hourly24 = Array.from({ length: 24 }, (_, hour) => {
      const hStart = hour * 60;
      const hEnd = (hour + 1) * 60;
      let prod = 0;
      let fitness = 0;
      let sleep = 0;
      let waste = 0;

      activities.forEach((act) => {
        const overlapStart = Math.max(hStart, act.startMinute);
        const overlapEnd = Math.min(hEnd, act.endMinute);
        if (overlapEnd > overlapStart) {
          const dur = overlapEnd - overlapStart;
          const cat = (act.category as string) === 'health' ? 'fitness' : act.category;
          if (cat === 'prod') prod += dur;
          else if (cat === 'fitness') fitness += dur;
          else if (cat === 'sleep') sleep += dur;
          else if (cat === 'waste') waste += dur;
        }
      });

      return {
        hour,
        label: formatHourlyAxisLabel(hour, timeFormat),
        tooltipLabel: formatHourlyTooltipLabel(hour, timeFormat),
        prod,
        fitness,
        sleep,
        waste,
      };
    });

    return {
      dayCount,
      spansMultipleYears,
      days,
      hourly24,
      totalProd,
      totalFitness,
      totalSleep,
      totalWaste,
      maxProdMins,
      maxFitnessMins,
      maxSleepMins,
      maxWasteMins,
    };
  }, [currentDate, activities, selectedPreset, customStartDate, customEndDate, timeFormat]);

  const exportPdf = async () => {
    const { buildTimeDiaryPdfDocument } = await import('../../utils/pdfGenerators');
    const dateFormatted = currentDate.split('-').reverse().join('/');
    const doc = await buildTimeDiaryPdfDocument({
      userName,
      periodLabel: `Period: ${trendData.days[0]?.dateStr ?? currentDate} to ${trendData.days.at(-1)?.dateStr ?? currentDate} (${trendData.dayCount} Days)`,
      ledgerTitle: `Active Day Timeline Ledger (${dateFormatted})`,
      emptyLedgerMessage: 'No activities logged for this day yet.',
      days: trendData.days,
      hourly24: selectedPreset === 'today' ? trendData.hourly24 : undefined,
      isHourlyMode: selectedPreset === 'today',
      timeFormat,
      totalProd: trendData.totalProd,
      totalFitness: trendData.totalFitness,
      totalSleep: trendData.totalSleep,
      totalWaste: trendData.totalWaste,
      activities,
      dayCount: trendData.dayCount,
      targets,
    });

    doc.save(`TIME_24h_Diary_Matrix_${currentDate}.pdf`);
  };

  const fmtHours = (mins: number) => {
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    return `${h}h ${m}m`;
  };

  const renderTrendSvg = (
    spec: CategoryVisualSpec,
    maxDataMins: number
  ) => {
    const isHourly = selectedPreset === 'today';
    const configuredRange = !isHourly ? targets[spec.key] : null;
    const configuredLabel = configuredRange ? targetLabel(spec.key, targets) : null;
    const maxMins = configuredRange ? Math.max(maxDataMins, configuredRange.max) : maxDataMins;

    const labelsList = isHourly
      ? trendData.hourly24.map((h) => h.label)
      : trendData.days.map((d) => d.dayLabel);
    const maxLabelChars = Math.max(5, ...labelsList.map((s) => s.length));

    const yTopPlot = 24;
    const yBasePlot = 114;
    const plotH = yBasePlot - yTopPlot; // 90px plotting height
    const yMidPlot = yTopPlot + plotH / 2; // 69
    const xLeft = 64;
    const rightMargin = 28;
    const estAvailPlot = Math.max(220, chartWidth - 76 - rightMargin);
    const axisLayout = computeAxisLabelLayout(estAvailPlot, labelsList.length, maxLabelChars, 12.5);

    const xPlotStart = Math.max(
      76,
      axisLayout.angleDeg !== 0 ? Math.ceil(axisLayout.leftOverflowReach + 24) : 76
    );
    const svgHeight = yBasePlot + axisLayout.bottomPadding;

    const pointCount = labelsList.length;
    const requiredMinWidth = xPlotStart + Math.max(1, pointCount - 1) * axisLayout.minPointSpacing + rightMargin;
    const w = Math.max(chartWidth, requiredMinWidth);
    const xRight = w - 16;
    const xPlotEnd = w - rightMargin;
    const plotSpan = Math.max(1, xPlotEnd - xPlotStart);
    const isAngled = axisLayout.angleDeg !== 0;
    const labelY = isAngled ? yBasePlot + 17 : yBasePlot + 26;

    const active = activeTooltip?.cardKey === spec.minutesField ? activeTooltip : null;

    const handlePointClick = (
      idx: number,
      label: string,
      val: number,
      x: number,
      y: number
    ) => {
      setActiveTooltip((curr) => {
        if (curr && curr.cardKey === spec.minutesField && curr.idx === idx && curr.pinned) {
          return null;
        }
        return {
          cardKey: spec.minutesField,
          idx,
          label,
          val,
          colorHex: spec.colorHex,
          x,
          y,
          pinned: true,
        };
      });
    };

    if (isHourly) {
      const hourlyField = spec.key;
      const pts = trendData.hourly24.map((h, i) => {
        const x = (i / 23) * plotSpan + xPlotStart;
        const ratio = Math.min(1, h[hourlyField] / 60);
        const y = yBasePlot - ratio * plotH;
        return { x, y, val: h[hourlyField], axisLabel: h.label, tooltipLabel: h.tooltipLabel };
      });

      const { linePath: pathD, areaPath: areaD } = buildSmoothCurvePaths(
        pts,
        xPlotStart,
        xPlotEnd,
        yBasePlot,
        yTopPlot
      );

      return (
        <div className="w-full max-w-full overflow-x-auto overscroll-x-contain pt-1 pb-1">
          <div className="relative overflow-hidden" style={{ width: `${w}px`, minWidth: '100%', height: `${svgHeight + 6}px` }}>
            <svg
              className="analytics-trend-svg w-full h-full"
              data-axis-angle={String(axisLayout.angleDeg)}
              viewBox={`0 0 ${w} ${svgHeight}`}
              onClick={() => setActiveTooltip(null)}
            >
              <defs>
                <linearGradient id={spec.gradId} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={spec.colorHex} stopOpacity="0.28" />
                  <stop offset="100%" stopColor={spec.colorHex} stopOpacity="0.0" />
                </linearGradient>
              </defs>

              <line x1={xLeft} y1={yTopPlot} x2={xRight} y2={yTopPlot} stroke="var(--border-paper)" strokeDasharray="3 3" strokeWidth="1" />
              <text x={xLeft - 10} y={yTopPlot + 4} textAnchor="end" className="text-[12px] sm:text-[13px] font-mono font-semibold select-none pointer-events-none" fill="var(--ink-primary)" fillOpacity="0.82">
                60m
              </text>

              <line x1={xLeft} y1={yMidPlot} x2={xRight} y2={yMidPlot} stroke="var(--border-paper)" strokeDasharray="3 3" strokeWidth="1" />
              <text x={xLeft - 10} y={yMidPlot + 4} textAnchor="end" className="text-[12px] sm:text-[13px] font-mono font-semibold select-none pointer-events-none" fill="var(--ink-primary)" fillOpacity="0.82">
                30m
              </text>

              <line x1={xLeft} y1={yBasePlot} x2={xRight} y2={yBasePlot} stroke="var(--border-paper)" strokeWidth="1.25" />
              <text x={xLeft - 10} y={yBasePlot + 4} textAnchor="end" className="text-[12px] sm:text-[13px] font-mono font-semibold select-none pointer-events-none" fill="var(--ink-primary)" fillOpacity="0.82">
                0m
              </text>

              <path d={areaD} fill={`url(#${spec.gradId})`} />
              <path d={pathD} fill="none" stroke={spec.colorHex} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />

              {active && (
                <line
                  x1={active.x}
                  y1={yTopPlot - 4}
                  x2={active.x}
                  y2={yBasePlot + 2}
                  stroke={spec.colorHex}
                  strokeWidth="1.2"
                  strokeDasharray="2 2"
                  opacity="0.85"
                  className="pointer-events-none"
                />
              )}

              {pts.map((p, idx) => {
                const isHovered = active?.idx === idx;
                return (
                  <g key={`hr-${idx}`}>
                    <line
                      x1={p.x}
                      y1={yBasePlot + 2}
                      x2={p.x}
                      y2={yBasePlot + 7}
                      stroke="var(--border-paper)"
                      strokeWidth="1"
                      className="pointer-events-none"
                    />
                    <text
                      x={p.x}
                      y={labelY}
                      textAnchor={axisLayout.textAnchor}
                      transform={isAngled ? `rotate(${axisLayout.angleDeg} ${p.x} ${labelY})` : undefined}
                      className="font-mono text-[12px] sm:text-[12.5px] font-medium select-none pointer-events-none"
                      fill="var(--ink-primary)"
                      fillOpacity="0.86"
                    >
                      {p.axisLabel}
                    </text>

                    <circle
                      cx={p.x}
                      cy={p.y}
                      r={isHovered ? 6 : p.val > 0 ? 4 : 2.5}
                      fill={isHovered || p.val > 0 ? spec.colorHex : 'var(--card-paper)'}
                      stroke={spec.colorHex}
                      strokeWidth={isHovered ? 3 : 1.75}
                      className="pointer-events-none transition-[fill,stroke-width] duration-150"
                    />
                    <circle
                      cx={p.x}
                      cy={p.y}
                      r="16"
                      fill="transparent"
                      className="cursor-pointer"
                      onPointerEnter={(e) => {
                        if (e.pointerType !== 'touch') {
                          setActiveTooltip({
                            cardKey: spec.minutesField,
                            idx,
                            label: p.tooltipLabel,
                            val: p.val,
                            colorHex: spec.colorHex,
                            x: p.x,
                            y: p.y,
                            pinned: false,
                          });
                        }
                      }}
                      onPointerLeave={(e) => {
                        if (e.pointerType !== 'touch') {
                          setActiveTooltip((curr) => (curr?.pinned ? curr : null));
                        }
                      }}
                      onClick={(e) => {
                        e.stopPropagation();
                        handlePointClick(idx, p.tooltipLabel, p.val, p.x, p.y);
                      }}
                    />
                  </g>
                );
              })}

              {active && (
                <g
                  transform={`translate(${Math.min(Math.max(active.x, 84), w - 84)}, ${Math.max(active.y - 32, 20)})`}
                  className="pointer-events-none transition-all duration-75"
                >
                  <rect
                    x="-76"
                    y="-17"
                    width="152"
                    height="27"
                    rx="6"
                    className="fill-stone-900/95 dark:fill-zinc-950/95 stroke-stone-700/80 dark:stroke-zinc-700 shadow-xl"
                    strokeWidth="1.2"
                  />
                  <text
                    x="0"
                    y="1"
                    textAnchor="middle"
                    className="font-mono text-[12px] font-bold fill-white tracking-wide"
                  >
                    <tspan className="fill-stone-300 font-medium">{active.label} · </tspan>
                    <tspan fill={spec.colorHex}>{fmtHours(active.val)}</tspan>
                  </text>
                </g>
              )}
            </svg>
          </div>
        </div>
      );
    }

    const pts = trendData.days.map((d, i) => {
      const val = d[spec.minutesField];
      const x = (i / (trendData.days.length - 1 || 1)) * plotSpan + xPlotStart;
      const ratio = maxMins > 0 ? val / maxMins : 0;
      const y = yBasePlot - ratio * plotH;
      return { x, y, val, date: d.dayLabel, isToday: d.isToday };
    });

    const { linePath: pathD, areaPath: areaD } = buildSmoothCurvePaths(
      pts,
      xPlotStart,
      xPlotEnd,
      yBasePlot,
      yTopPlot
    );

    return (
      <div className="w-full max-w-full overflow-x-auto overscroll-x-contain pt-1 pb-1">
        <div className="relative overflow-hidden" style={{ width: `${w}px`, minWidth: '100%', height: `${svgHeight + 6}px` }}>
          <svg
            className="analytics-trend-svg w-full h-full"
            data-axis-angle={String(axisLayout.angleDeg)}
            viewBox={`0 0 ${w} ${svgHeight}`}
            onClick={() => setActiveTooltip(null)}
          >
            <defs>
              <linearGradient id={spec.gradId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={spec.colorHex} stopOpacity="0.28" />
                <stop offset="100%" stopColor={spec.colorHex} stopOpacity="0.0" />
              </linearGradient>
            </defs>

            <line x1={xLeft} y1={yTopPlot} x2={xRight} y2={yTopPlot} stroke="var(--border-paper)" strokeDasharray="3 3" strokeWidth="1" />
            <text x={xLeft - 10} y={yTopPlot + 4} textAnchor="end" className="text-[12px] sm:text-[13px] font-mono font-semibold select-none pointer-events-none" fill="var(--ink-primary)" fillOpacity="0.82">
              {fmtHours(maxMins)}
            </text>

            <line x1={xLeft} y1={yMidPlot} x2={xRight} y2={yMidPlot} stroke="var(--border-paper)" strokeDasharray="3 3" strokeWidth="1" />
            <text x={xLeft - 10} y={yMidPlot + 4} textAnchor="end" className="text-[12px] sm:text-[13px] font-mono font-semibold select-none pointer-events-none" fill="var(--ink-primary)" fillOpacity="0.82">
              {fmtHours(Math.round(maxMins / 2))}
            </text>

            <line x1={xLeft} y1={yBasePlot} x2={xRight} y2={yBasePlot} stroke="var(--border-paper)" strokeWidth="1.25" />
            <text x={xLeft - 10} y={yBasePlot + 4} textAnchor="end" className="text-[12px] sm:text-[13px] font-mono font-semibold select-none pointer-events-none" fill="var(--ink-primary)" fillOpacity="0.82">
              0h
            </text>

            {/* Target Reference Lines & Shading — ONLY rendered when user configured a target for this category */}
            {configuredRange && configuredLabel && maxMins > 0 && (() => {
              const yMaxTarget = Math.max(
                yTopPlot,
                Math.min(yBasePlot, yBasePlot - (Math.min(configuredRange.max, maxMins) / maxMins) * plotH)
              );
              const yMinTarget = Math.max(
                yTopPlot,
                Math.min(yBasePlot, yBasePlot - (Math.min(configuredRange.min, maxMins) / maxMins) * plotH)
              );
              const showBand = configuredRange.max > configuredRange.min || spec.key === 'waste';
              const bandHeight =
                spec.key === 'waste'
                  ? Math.max(0, yBasePlot - yMaxTarget)
                  : Math.max(2, yMinTarget - yMaxTarget);

              return (
                <g className="pointer-events-none select-none">
                  {showBand && bandHeight > 0 && (
                    <rect
                      x={xPlotStart}
                      y={yMaxTarget}
                      width={plotSpan}
                      height={bandHeight}
                      fill={spec.colorHex}
                      fillOpacity="0.09"
                      rx="3"
                    />
                  )}
                  <line
                    x1={xPlotStart}
                    y1={yMaxTarget}
                    x2={xPlotEnd}
                    y2={yMaxTarget}
                    stroke={spec.colorHex}
                    strokeWidth="1.3"
                    strokeDasharray="4 4"
                    strokeOpacity="0.6"
                  />
                  {spec.key !== 'waste' && configuredRange.min > 0 && configuredRange.min !== configuredRange.max && (
                    <line
                      x1={xPlotStart}
                      y1={yMinTarget}
                      x2={xPlotEnd}
                      y2={yMinTarget}
                      stroke={spec.colorHex}
                      strokeWidth="1.2"
                      strokeDasharray="4 4"
                      strokeOpacity="0.45"
                    />
                  )}
                  <text
                    x={xPlotEnd - 4}
                    y={Math.max(16, yMaxTarget - 5)}
                    textAnchor="end"
                    className="font-mono text-[11px] sm:text-[12px] font-bold"
                    fill={spec.colorHex}
                    fillOpacity="0.92"
                  >
                    {spec.key === 'waste' ? `Limit: ${configuredLabel}` : `Target: ${configuredLabel}`}
                  </text>
                </g>
              );
            })()}

            <path d={areaD} fill={`url(#${spec.gradId})`} />
            <path d={pathD} fill="none" stroke={spec.colorHex} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />

            {active && (
              <line
                x1={active.x}
                y1={yTopPlot - 4}
                x2={active.x}
                y2={yBasePlot + 2}
                stroke={spec.colorHex}
                strokeWidth="1.2"
                strokeDasharray="2 2"
                opacity="0.85"
                className="pointer-events-none"
              />
            )}

            {pts.map((p, idx) => {
              const isHovered = active?.idx === idx;
              return (
                <g key={`day-${pointCount}-${idx}`}>
                  <line
                    x1={p.x}
                    y1={yBasePlot + 2}
                    x2={p.x}
                    y2={yBasePlot + 7}
                    stroke={p.isToday ? '#10B981' : 'var(--border-paper)'}
                    strokeWidth={p.isToday ? '1.6' : '1'}
                    className="pointer-events-none"
                  />

                  <text
                    x={p.x}
                    y={labelY}
                    textAnchor={axisLayout.textAnchor}
                    transform={isAngled ? `rotate(${axisLayout.angleDeg} ${p.x} ${labelY})` : undefined}
                    className={`font-mono text-[12px] sm:text-[12.5px] select-none pointer-events-none ${
                      p.isToday ? 'font-bold fill-emerald-600 dark:fill-emerald-400' : 'font-medium'
                    }`}
                    fill={p.isToday ? undefined : 'var(--ink-primary)'}
                    fillOpacity={p.isToday ? 1 : 0.86}
                  >
                    {p.date}
                  </text>

                  <circle
                    cx={p.x}
                    cy={p.y}
                    r={isHovered ? 6.5 : p.isToday ? 5 : 3.75}
                    fill={isHovered || p.isToday ? spec.colorHex : 'var(--card-paper)'}
                    stroke={spec.colorHex}
                    strokeWidth={isHovered ? 3 : 2}
                    className="pointer-events-none transition-[fill,stroke-width] duration-150"
                  />
                  <circle
                    cx={p.x}
                    cy={p.y}
                    r="18"
                    fill="transparent"
                    className="cursor-pointer"
                    onPointerEnter={(e) => {
                      if (e.pointerType !== 'touch') {
                        setActiveTooltip({
                          cardKey: spec.minutesField,
                          idx,
                          label: p.date,
                          val: p.val,
                          colorHex: spec.colorHex,
                          x: p.x,
                          y: p.y,
                          pinned: false,
                        });
                      }
                    }}
                    onPointerLeave={(e) => {
                      if (e.pointerType !== 'touch') {
                        setActiveTooltip((curr) => (curr?.pinned ? curr : null));
                      }
                    }}
                    onClick={(e) => {
                      e.stopPropagation();
                      handlePointClick(idx, p.date, p.val, p.x, p.y);
                    }}
                  />
                </g>
              );
            })}

            {active && (
              <g
                transform={`translate(${Math.min(Math.max(active.x, 84), w - 84)}, ${Math.max(active.y - 32, 20)})`}
                className="pointer-events-none transition-all duration-75"
              >
                <rect
                  x="-76"
                  y="-17"
                  width="152"
                  height="27"
                  rx="6"
                  className="fill-stone-900/95 dark:fill-zinc-950/95 stroke-stone-700/80 dark:stroke-zinc-700 shadow-xl"
                  strokeWidth="1.2"
                />
                <text
                  x="0"
                  y="1"
                  textAnchor="middle"
                  className="font-mono text-[12px] font-bold fill-white tracking-wide"
                >
                  <tspan className="fill-stone-300 font-medium">{active.label}: </tspan>
                  <tspan fill={spec.colorHex}>{fmtHours(active.val)}</tspan>
                </text>
              </g>
            )}
          </svg>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6 w-full min-w-0 overflow-x-hidden">
      {/* Top Header Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-3 border-b border-[var(--border-paper)]">
        <div className="flex-shrink-0">
          <h2 className="font-serif text-xl sm:text-2xl font-bold text-ink-primary flex items-center gap-2">
            <span>Executive Performance Dashboard</span>
          </h2>
          <p className="text-xs sm:text-sm text-ink-secondary font-sans mt-0.5">
            Unified Single-View · Daily Breakdown & Multi-Day Momentum
          </p>
        </div>

        {quote && onNextQuote && (
          <QuoteBanner
            quote={quote}
            onNext={onNextQuote}
            className="flex-1 min-w-0 max-w-xl"
          />
        )}
      </div>

      {/* Clean 3-Way Analytics Sub-Tab Switcher */}
      <div className="inline-flex p-1 rounded-xl bg-stone-200/70 dark:bg-zinc-900 border border-[var(--border-paper)] max-w-full overflow-x-auto">
        {(
          [
            ['overview', 'Overview'],
            ['trends', 'Trends'],
            ['plans', 'Plans & Goals'],
          ] as const
        ).map(([tabKey, label]) => (
          <button
            key={tabKey}
            type="button"
            onClick={() => setAnalyticsSubTab(tabKey)}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-sans whitespace-nowrap transition-all ${
              analyticsSubTab === tabKey
                ? 'bg-paper-card text-ink-primary shadow-sm font-bold border border-[#D2AF26]/50'
                : 'text-ink-secondary hover:text-ink-primary font-medium'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* ================= TAB 1: OVERVIEW (Distribution + Heatmap) ================= */}
      {analyticsSubTab === 'overview' && (
      <div className="space-y-5">
      {/* ================= SECTION 1: TODAY AT A GLANCE ================= */}
      <div className="paper-card rounded-2xl p-4 sm:p-5 bg-paper-card border border-[var(--border-paper)] shadow-sm space-y-3.5">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <span className="font-sans text-xs sm:text-sm font-bold uppercase tracking-wider text-ink-secondary flex items-center gap-2">
            <Calendar className="w-4 h-4" /> Today's Distribution ({formatToDDMMYYYY(currentDate)})
          </span>
          <div className="flex items-center flex-wrap gap-1.5">
            <span className="font-sans text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-paper-light text-ink-secondary border border-[var(--border-paper)]">
              Logged: {fmtHours(todayBreakdown.totalLogged)}
            </span>
            <span className="font-sans text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-paper-light text-ink-muted border border-[var(--border-paper)]">
              Unlogged: {fmtHours(todayBreakdown.unlogged)}
            </span>
            <span className="font-sans text-xs font-bold px-2.5 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
              Efficiency: {todayBreakdown.productivityScore}%
            </span>
          </div>
        </div>

        {/* 4 Clean Metric Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
          {CATEGORY_SPECS.map((spec) => {
            const m = todayBreakdown.totals[spec.key];
            const evaluated = evaluateCategoryStatus(spec.key, m, targets);
            return (
              <div
                key={spec.key}
                className={`p-3 rounded-xl border ${spec.cardClass} flex flex-col justify-between gap-1.5`}
              >
                <div className="flex items-center justify-between gap-1.5">
                  <p className={`font-sans text-xs font-bold ${spec.titleClass}`}>
                    {spec.label}
                  </p>
                  {evaluated && (
                    <span className={`text-[10px] font-black px-2 py-0.5 rounded-full whitespace-nowrap ${badgeClassesForStatus(evaluated)}`}>
                      {evaluated.cardBadge}
                    </span>
                  )}
                </div>
                <div className="flex items-end justify-between">
                  <p className={`font-mono text-lg sm:text-xl font-black ${spec.valueClass}`}>
                    {fmtHours(m)}
                  </p>
                  <div className="text-right">
                    <span className={`font-mono text-xs font-bold ${spec.pctClass}`}>
                      {Math.round((m / 1440) * 100)}%
                    </span>
                    <p className="text-[10px] text-ink-muted">of 24h</p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Standalone Consistency Heatmap (easy 2-line remove if ever unwanted) */}
      <ConsistencyHeatmap currentDate={currentDate} activities={activities} />
      </div>
      )}

      {/* ================= TAB 3: PLANS & GOALS SUMMARY ================= */}
      {analyticsSubTab === 'plans' && (
        <PlanGoalsSummaryCard dailyPlans={dailyPlans} goals={goals} />
      )}

      {/* ================= TAB 2: TRENDS (4 Trend Curves) ================= */}
      {analyticsSubTab === 'trends' && (
      <div className="space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 pb-1">
          <h3 className="font-serif text-lg sm:text-xl font-bold text-ink-primary flex items-center gap-2 flex-shrink-0">
            <TrendingUp className="w-4 h-4 text-emerald-500" />
            <span>
              {selectedPreset === 'today'
                ? 'Current Day 24-Hour Velocity Curves'
                : `Consistency & Trend Curves (${trendData.dayCount} Days)`}
            </span>
          </h3>

          {/* Preset Buttons & Export PDF */}
          <div className="flex items-center gap-2 py-0.5 flex-wrap sm:flex-nowrap">
            <div className="flex items-center p-0.5 rounded-full bg-paper-light border border-[var(--border-paper)] flex-shrink-0">
              <button
                type="button"
                onClick={() => {
                  setSelectedPreset('today');
                  setShowCustomPicker(false);
                }}
                className={`px-2.5 sm:px-3 py-1 text-xs font-sans font-medium rounded-full whitespace-nowrap transition-all ${
                  selectedPreset === 'today'
                    ? 'bg-[var(--ink-primary)] text-[var(--card-paper)] font-bold shadow-xs'
                    : 'text-ink-secondary hover:text-ink-primary'
                }`}
              >
                Current Day (24h)
              </button>
              {([7, 14, 30] as const).map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => {
                    setSelectedPreset(d);
                    setShowCustomPicker(false);
                  }}
                  className={`px-2.5 sm:px-3 py-1 text-xs font-sans font-medium rounded-full whitespace-nowrap transition-all ${
                    selectedPreset === d
                      ? 'bg-[var(--ink-primary)] text-[var(--card-paper)] font-bold shadow-xs'
                      : 'text-ink-secondary hover:text-ink-primary'
                  }`}
                >
                  {d} Days
                </button>
              ))}
              <button
                type="button"
                onClick={() => {
                  setSelectedPreset('custom');
                  setShowCustomPicker((prev) => !prev);
                }}
                className={`px-2.5 sm:px-3 py-1 text-xs font-sans font-medium rounded-full whitespace-nowrap transition-all flex items-center gap-1 ${
                  selectedPreset === 'custom'
                    ? 'bg-[var(--ink-primary)] text-[var(--card-paper)] font-bold shadow-xs'
                    : 'text-ink-secondary hover:text-ink-primary'
                }`}
              >
                <Calendar className="w-3 h-3" />
                <span>
                  {selectedPreset === 'custom'
                    ? `${formatToDDMMYYYY(customStartDate)} - ${formatToDDMMYYYY(customEndDate)}`
                    : 'Custom Range'}
                </span>
              </button>
            </div>

            <button
              type="button"
              onClick={exportPdf}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-sans font-semibold rounded-full bg-[var(--ink-primary)] hover:opacity-90 text-[var(--card-paper)] transition-all shadow-sm active:scale-95 whitespace-nowrap flex-shrink-0"
              title="Export 24h Diary & Analytics Matrix PDF"
            >
              <FileDown className="w-3.5 h-3.5" />
              <span>Export PDF</span>
            </button>
          </div>
        </div>

        {/* Custom Date Range Pop-out Modal */}
        {showCustomPicker && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-150">
            <div
              className="fixed inset-0"
              onClick={() => setShowCustomPicker(false)}
            />
            <div className="relative z-10 w-full max-w-sm bg-paper-card border border-[var(--border-paper)] rounded-2xl shadow-2xl p-5 space-y-4 text-ink-primary">
              <div className="flex items-center justify-between pb-3 border-b border-[var(--border-paper)]">
                <div className="flex items-center gap-2">
                  <div className="p-2 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                    <Calendar className="w-4 h-4" />
                  </div>
                  <div>
                    <h4 className="font-serif font-bold text-base">
                      Select Custom Date Range
                    </h4>
                    <p className="text-[11px] font-sans text-ink-secondary">
                      Analyze curves for any timeline up to 60 days
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowCustomPicker(false)}
                  className="p-1 text-ink-muted hover:text-ink-primary rounded-lg hover:bg-paper-light text-sm transition-colors"
                >
                  ✕
                </button>
              </div>

              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-ink-secondary mb-1.5">
                    Starting Date
                  </label>
                  <input
                    type="date"
                    value={customStartDate}
                    max={customEndDate}
                    onChange={(e) => {
                      if (e.target.value) {
                        setCustomStartDate(e.target.value);
                        setSelectedPreset('custom');
                      }
                    }}
                    className="w-full px-3 py-2 text-sm font-mono rounded-xl border border-[var(--border-paper)] bg-paper-light text-ink-primary focus:outline-none focus:ring-2 focus:ring-emerald-500 [color-scheme:light] dark:[color-scheme:dark]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-ink-secondary mb-1.5">
                    Ending Date
                  </label>
                  <input
                    type="date"
                    value={customEndDate}
                    min={customStartDate}
                    onChange={(e) => {
                      if (e.target.value) {
                        setCustomEndDate(e.target.value);
                        setSelectedPreset('custom');
                      }
                    }}
                    className="w-full px-3 py-2 text-sm font-mono rounded-xl border border-[var(--border-paper)] bg-paper-light text-ink-primary focus:outline-none focus:ring-2 focus:ring-emerald-500 [color-scheme:light] dark:[color-scheme:dark]"
                  />
                </div>
              </div>

              <div className="pt-2 flex items-center justify-between gap-2 border-t border-[var(--border-paper)]">
                <div className="text-[11px] font-mono text-ink-secondary">
                  <span className="text-emerald-500 font-bold">{formatToDDMMYYYY(customStartDate)}</span>
                  {' → '}
                  <span className="text-emerald-500 font-bold">{formatToDDMMYYYY(customEndDate)}</span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedPreset('custom');
                    setShowCustomPicker(false);
                  }}
                  className="px-4 py-1.5 bg-[var(--ink-primary)] hover:opacity-90 text-[var(--card-paper)] text-xs font-bold rounded-xl shadow-sm transition-all active:scale-95"
                >
                  Apply Range
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Consistency & Trend Curve Cards (2-col for <=7 days, 1-col for 24h or >7 days) */}
        <div
          ref={cardsContainerRef}
          className={useTwoColumnGrid ? 'grid grid-cols-1 lg:grid-cols-2 gap-4 w-full min-w-0' : 'space-y-3.5 w-full min-w-0'}
        >
          {CATEGORY_SPECS.map((spec) => {
            const totalMins =
              spec.key === 'prod'
                ? trendData.totalProd
                : spec.key === 'fitness'
                ? trendData.totalFitness
                : spec.key === 'sleep'
                ? trendData.totalSleep
                : trendData.totalWaste;
            const maxDataMins =
              spec.key === 'prod'
                ? trendData.maxProdMins
                : spec.key === 'fitness'
                ? trendData.maxFitnessMins
                : spec.key === 'sleep'
                ? trendData.maxSleepMins
                : trendData.maxWasteMins;
            const avgMins = Math.round(totalMins / trendData.dayCount);
            const evalMins = selectedPreset === 'today' ? todayBreakdown.totals[spec.key] : avgMins;
            const configuredTargetText = targetLabel(spec.key, targets);
            const evaluated = evaluateCategoryStatus(spec.key, evalMins, targets);

            return (
              <div
                key={spec.key}
                className="paper-card w-full min-w-0 overflow-hidden rounded-2xl p-4 sm:p-5 bg-paper-card border border-[var(--border-paper)] shadow-sm space-y-2.5 text-ink-primary"
              >
                <div className={`flex flex-col ${useTwoColumnGrid ? 'items-stretch gap-2' : 'sm:flex-row sm:items-center justify-between gap-2'}`}>
                  <div className="flex items-center justify-between sm:justify-start gap-2 min-w-0">
                    <div className="flex items-center gap-2 min-w-0">
                      <div className={`w-3 h-3 rounded-full ${spec.dotClass} flex-shrink-0`} />
                      <span className="font-sans text-xs sm:text-sm font-bold text-ink-primary truncate">
                        {selectedPreset === 'today' ? spec.hourlyTitle : spec.label}
                      </span>
                    </div>
                    {configuredTargetText && (
                      <span className={`text-[10px] font-mono px-2 py-0.5 rounded-full border font-bold whitespace-nowrap flex-shrink-0 ${spec.pillClass}`}>
                        {spec.key === 'waste' ? 'Limit' : 'Target'}: {configuredTargetText}
                      </span>
                    )}
                  </div>

                  <div className={`flex items-center gap-x-2.5 gap-y-1 text-xs sm:text-sm font-mono flex-wrap text-ink-secondary ${useTwoColumnGrid ? 'justify-between' : ''}`}>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="whitespace-nowrap">
                        Total: <strong className="font-bold text-ink-primary">{fmtHours(totalMins)}</strong>
                      </span>
                      {selectedPreset !== 'today' && (
                        <>
                          <span className="opacity-40">|</span>
                          <span className="whitespace-nowrap">
                            Avg: <strong className="font-bold text-ink-primary">{fmtHours(avgMins)}/d</strong>
                          </span>
                        </>
                      )}
                    </div>
                    {evaluated && (
                      <span className={`inline-flex items-center whitespace-nowrap px-2.5 py-0.5 rounded-full text-[11px] font-black tracking-wide ${badgeClassesForStatus(evaluated)}`}>
                        {evaluated.trendBadge}
                      </span>
                    )}
                  </div>
                </div>

                {/* Real SVG Curve */}
                {renderTrendSvg(spec, maxDataMins)}
              </div>
            );
          })}
        </div>
      </div>
      )}
    </div>
  );
});
