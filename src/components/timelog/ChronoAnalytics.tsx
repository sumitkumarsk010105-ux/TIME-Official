import React, { useMemo, useState, useRef, useEffect } from 'react';
import {
  FileDown,
  TrendingUp,
  Calendar,
  ArrowUpRight,
  ArrowDownRight,
} from 'lucide-react';
import type { Activity } from '../../types/timelog';
import type { CategoryId } from '../../types';
import { getTodayDateString, loadDayActivities } from '../../utils/timelogStorage';
import { buildTimeDiaryPdfDocument } from '../../utils/pdfGenerators';
import type { CuratedQuote } from '../../data/quotes';
import { QuoteBanner } from '../QuoteBanner';
import { targetLabel, targetStatus } from '../../utils/dailyTargets';
import type { DailyTargets } from '../../utils/dailyTargets';
import {
  buildSmoothCurvePaths,
  computeCustomRangeWindow,
  computeTodayBreakdown,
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
  targets: DailyTargets;
}

export const ChronoAnalytics: React.FC<ChronoAnalyticsProps> = ({
  currentDate,
  activities,
  userName = 'Traveler',
  quote,
  onNextQuote,
  targets,
}) => {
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
  } | null>(null);

  // Two-column layout for 7-day periods or custom ranges <= 7 days; single-column for 24h or >7 days
  const useTwoColumnGrid = useMemo(() => {
    if (selectedPreset === 7) return true;
    if (selectedPreset === 'custom') {
      return computeCustomRangeWindow(customStartDate, customEndDate).dayCount <= 7;
    }
    return false;
  }, [selectedPreset, customStartDate, customEndDate]);

  // Dynamic card content width observer to eliminate left/right blank space and span 100% full width
  const cardsContainerRef = useRef<HTMLDivElement>(null);
  const [chartWidth, setChartWidth] = useState<number>(1000);

  useEffect(() => {
    if (!cardsContainerRef.current) return;
    const updateWidth = () => {
      if (cardsContainerRef.current) {
        const rect = cardsContainerRef.current.getBoundingClientRect();
        if (rect.width > 100) {
          const cols = useTwoColumnGrid && window.innerWidth >= 1024 ? 2 : 1;
          const gapPx = cols === 2 ? 16 : 0;
          const cardW = (rect.width - gapPx) / cols;
          // Account for card padding (p-4 = 32px on mobile, sm:p-5 = 40px on desktop)
          const pad = window.innerWidth >= 640 ? 40 : 32;
          setChartWidth(Math.max(420, Math.round(cardW - pad)));
        }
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

  // 1. Calculations for Today
  const todayBreakdown = useMemo(() => computeTodayBreakdown(activities), [activities]);

  // 2. Multi-Day Trends & Net Shift Calculation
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

    const days: {
      dateStr: string;
      dayLabel: string;
      dayNum: string;
      isToday: boolean;
      prodMinutes: number;
      fitnessMinutes: number;
      sleepMinutes: number;
      wasteMinutes: number;
      totalMinutes: number;
    }[] = [];

    // Current trend window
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
        const cat = (act.category as any) === 'health' ? 'fitness' : act.category;
        if (cat === 'prod') prodMinutes += dur;
        else if (cat === 'fitness') fitnessMinutes += dur;
        else if (cat === 'sleep') sleepMinutes += dur;
        else if (cat === 'waste') wasteMinutes += dur;
      });

      days.push({
        dateStr,
        dayLabel: d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }),
        dayNum: String(d.getDate()),
        isToday,
        prodMinutes,
        fitnessMinutes,
        sleepMinutes,
        wasteMinutes,
        totalMinutes,
      });
    }

    // Previous window for Shift Calculation
    let prevProdTotal = 0;
    let prevFitnessTotal = 0;
    let prevSleepTotal = 0;
    let prevWasteTotal = 0;
    for (let i = dayCount * 2 - 1; i >= dayCount; i--) {
      const d = new Date(baseDate);
      d.setDate(d.getDate() - i);
      const yStr = d.getFullYear();
      const mStr = String(d.getMonth() + 1).padStart(2, '0');
      const dStr = String(d.getDate()).padStart(2, '0');
      const dateStr = `${yStr}-${mStr}-${dStr}`;
      const dayActs = loadDayActivities(dateStr);
      dayActs.forEach((act) => {
        const dur = Math.max(0, act.endMinute - act.startMinute);
        const cat = (act.category as any) === 'health' ? 'fitness' : act.category;
        if (cat === 'prod') prevProdTotal += dur;
        else if (cat === 'fitness') prevFitnessTotal += dur;
        else if (cat === 'sleep') prevSleepTotal += dur;
        else if (cat === 'waste') prevWasteTotal += dur;
      });
    }

    const totalProd = days.reduce((sum, d) => sum + d.prodMinutes, 0);
    const totalFitness = days.reduce((sum, d) => sum + d.fitnessMinutes, 0);
    const totalSleep = days.reduce((sum, d) => sum + d.sleepMinutes, 0);
    const totalWaste = days.reduce((sum, d) => sum + d.wasteMinutes, 0);

    const prodShiftMins = totalProd - prevProdTotal;
    const fitnessShiftMins = totalFitness - prevFitnessTotal;
    const sleepShiftMins = totalSleep - prevSleepTotal;
    const wasteShiftMins = totalWaste - prevWasteTotal;

    const maxProdMins = Math.max(60, ...days.map((d) => d.prodMinutes));
    const maxFitnessMins = Math.max(60, ...days.map((d) => d.fitnessMinutes));
    const maxSleepMins = Math.max(60, ...days.map((d) => d.sleepMinutes));
    const maxWasteMins = Math.max(60, ...days.map((d) => d.wasteMinutes));

    // Hourly buckets for Today 24h timeline (12 AM to 12 PM to 12 AM, 24 hours: 0..23)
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
          const cat = (act.category as any) === 'health' ? 'fitness' : act.category;
          if (cat === 'prod') prod += dur;
          else if (cat === 'fitness') fitness += dur;
          else if (cat === 'sleep') sleep += dur;
          else if (cat === 'waste') waste += dur;
        }
      });

      const label =
        hour === 0
          ? '12 AM'
          : hour < 12
          ? `${hour} AM`
          : hour === 12
          ? '12 PM'
          : `${hour - 12} PM`;

      return {
        hour,
        label,
        prod,
        fitness,
        sleep,
        waste,
      };
    });

    return {
      dayCount,
      days,
      hourly24,
      totalProd,
      totalFitness,
      totalSleep,
      totalWaste,
      prodShiftMins,
      fitnessShiftMins,
      sleepShiftMins,
      wasteShiftMins,
      maxProdMins,
      maxFitnessMins,
      maxSleepMins,
      maxWasteMins,
    };
  }, [currentDate, activities, selectedPreset, customStartDate, customEndDate]);

  // PDF Export matching exact User Layout (Landscape 24h & Consistency Matrix) - Reuses shared buildTimeDiaryPdfDocument
  const exportPdf = async () => {
    const dateFormatted = currentDate.split('-').reverse().join('/');
    const doc = await buildTimeDiaryPdfDocument({
      userName,
      periodLabel: `Period: ${trendData.days[0]?.dateStr ?? currentDate} to ${trendData.days.at(-1)?.dateStr ?? currentDate} (${trendData.dayCount} Days)`,
      ledgerTitle: `Active Day Timeline Ledger (${dateFormatted})`,
      emptyLedgerMessage: 'No activities logged for this day yet.',
      days: trendData.days,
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

  // Helper to draw clean responsive SVG line chart spanning 100% full card width
  const renderTrendSvg = (
    field: 'prodMinutes' | 'fitnessMinutes' | 'sleepMinutes' | 'wasteMinutes',
    maxMins: number,
    colorHex: string,
    gradId: string,
    targetZone?: { targetMin: number; targetMax: number; label: string }
  ) => {
    const w = Math.max(500, chartWidth);
    const xLeft = 45;
    const xRight = w - 15;
    const xPlotStart = 55;
    const xPlotEnd = w - 20;
    const plotSpan = xPlotEnd - xPlotStart;

    // If user selected "Current Day (24h)", render 24-hour timeline from 12 AM to 12 PM to 12 AM
    if (selectedPreset === 'today' && trendData.hourly24) {
      const hourlyField =
        field === 'prodMinutes'
          ? 'prod'
          : field === 'fitnessMinutes'
          ? 'fitness'
          : field === 'sleepMinutes'
          ? 'sleep'
          : 'waste';
      const pts = trendData.hourly24.map((h, i) => {
        const x = (i / 23) * plotSpan + xPlotStart; // 24 points (0 to 23), spans full width
        const ratio = Math.min(1, h[hourlyField] / 60); // max 60 mins per hour
        const y = 80 - ratio * 60; // 20 to 80
        return { x, y, val: h[hourlyField], label: h.label, hour: h.hour };
      });

      const { linePath: pathD, areaPath: areaD } = buildSmoothCurvePaths(pts, xPlotStart, xPlotEnd, 85);

      const active = activeTooltip?.cardKey === field ? activeTooltip : null;

      return (
        <div className="h-32 w-full pt-1 relative">
          <svg className="w-full h-full overflow-visible" viewBox={`0 0 ${w} 112`}>
            <defs>
              <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={colorHex} stopOpacity="0.32" />
                <stop offset="100%" stopColor={colorHex} stopOpacity="0.0" />
              </linearGradient>
            </defs>

            {/* Y-Axis Guidelines & Scale Readouts spanning full width */}
            <line x1={xLeft} y1="20" x2={xRight} y2="20" stroke="currentColor" className="text-stone-200/70 dark:text-zinc-800/80" strokeDasharray="3 3" strokeWidth="1" />
            <text x={xLeft - 5} y="23" textAnchor="end" className="text-[9px] font-mono fill-stone-400 dark:fill-stone-500 select-none pointer-events-none">
              60m
            </text>

            <line x1={xLeft} y1="50" x2={xRight} y2="50" stroke="currentColor" className="text-stone-200/70 dark:text-zinc-800/80" strokeDasharray="3 3" strokeWidth="1" />
            <text x={xLeft - 5} y="53" textAnchor="end" className="text-[9px] font-mono fill-stone-400 dark:fill-stone-500 select-none pointer-events-none">
              30m
            </text>

            <line x1={xLeft} y1="80" x2={xRight} y2="80" stroke="currentColor" className="text-stone-300 dark:text-zinc-700" strokeWidth="1" />
            <text x={xLeft - 5} y="83" textAnchor="end" className="text-[9px] font-mono fill-stone-400 dark:fill-stone-500 select-none pointer-events-none">
              0m
            </text>

            {/* Area under curve */}
            <path d={areaD} fill={`url(#${gradId})`} />

            {/* Main trend line */}
            <path d={pathD} fill="none" stroke={colorHex} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />

            {/* Vertical crosshair line if hovered */}
            {active && (
              <line
                x1={active.x}
                y1={16}
                x2={active.x}
                y2={82}
                stroke={colorHex}
                strokeWidth="1.2"
                strokeDasharray="2 2"
                opacity="0.8"
                className="pointer-events-none"
              />
            )}

            {/* Interactive Data Dots on each hour & Time Label directly below */}
            {pts.map((p, idx) => {
              const isHovered = active?.idx === idx;
              const compactHour =
                p.hour === 0
                  ? '12a'
                  : p.hour < 12
                  ? `${p.hour}a`
                  : p.hour === 12
                  ? '12p'
                  : `${p.hour - 12}p`;
              return (
                <g key={idx}>
                  <line
                    x1={p.x}
                    y1={82}
                    x2={p.x}
                    y2={86}
                    stroke="currentColor"
                    className="text-stone-300 dark:text-zinc-700 pointer-events-none"
                    strokeWidth="1"
                  />

                  <text
                    x={p.x}
                    y={98}
                    textAnchor="middle"
                    className="font-mono text-[8px] fill-stone-500 dark:fill-stone-400 select-none pointer-events-none"
                  >
                    {compactHour}
                  </text>

                  {/* Visual Circle Dot */}
                  <circle
                    cx={p.x}
                    cy={p.y}
                    r={isHovered ? 5.5 : p.val > 0 ? 4 : 2.5}
                    fill={isHovered || p.val > 0 ? colorHex : '#ffffff'}
                    stroke={colorHex}
                    strokeWidth={isHovered ? 3 : 1.5}
                    className="pointer-events-none transition-all duration-150"
                  />
                  {/* Generous Hit Target */}
                  <circle
                    cx={p.x}
                    cy={p.y}
                    r="14"
                    fill="transparent"
                    className="cursor-pointer"
                    onMouseEnter={() =>
                      setActiveTooltip({
                        cardKey: field,
                        idx,
                        label: p.label,
                        val: p.val,
                        colorHex,
                        x: p.x,
                        y: p.y,
                      })
                    }
                    onMouseLeave={() => setActiveTooltip(null)}
                  />
                </g>
              );
            })}

            {/* Floating Luxury Tooltip Badge */}
            {active && (
              <g
                transform={`translate(${Math.min(Math.max(active.x, 65), w - 65)}, ${Math.max(active.y - 28, 16)})`}
                className="pointer-events-none transition-all duration-75"
              >
                <rect
                  x="-52"
                  y="-16"
                  width="104"
                  height="24"
                  rx="6"
                  className="fill-stone-900/95 dark:fill-zinc-950/95 stroke-stone-700/80 dark:stroke-zinc-700 shadow-xl"
                  strokeWidth="1.2"
                />
                <text
                  x="0"
                  y="-1"
                  textAnchor="middle"
                  className="font-mono text-[10px] font-bold fill-white tracking-wide"
                >
                  <tspan className="fill-stone-300 font-medium">{active.label} · </tspan>
                  <tspan fill={colorHex}>{fmtHours(active.val)}</tspan>
                </text>
              </g>
            )}
          </svg>
        </div>
      );
    }

    const pts = trendData.days.map((d, i) => {
      const x = (i / (trendData.days.length - 1 || 1)) * plotSpan + xPlotStart;
      const ratio = maxMins > 0 ? d[field] / maxMins : 0;
      const y = 80 - ratio * 60; // range 20 to 80
      return { x, y, val: d[field], date: d.dayLabel, dayNum: d.dayNum, isToday: d.isToday };
    });

    const { linePath: pathD, areaPath: areaD } = buildSmoothCurvePaths(pts, xPlotStart, xPlotEnd, 85);

    const active = activeTooltip?.cardKey === field ? activeTooltip : null;

    return (
      <div className="h-32 w-full pt-1 relative">
        <svg className="w-full h-full overflow-visible" viewBox={`0 0 ${w} 112`}>
          <defs>
            <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={colorHex} stopOpacity="0.32" />
              <stop offset="100%" stopColor={colorHex} stopOpacity="0.0" />
            </linearGradient>
          </defs>

          {/* Y-Axis Guidelines & Scale Readouts spanning full width */}
          <line x1={xLeft} y1="20" x2={xRight} y2="20" stroke="currentColor" className="text-stone-200/70 dark:text-zinc-800/80" strokeDasharray="3 3" strokeWidth="1" />
          <text x={xLeft - 5} y="23" textAnchor="end" className="text-[9px] font-mono fill-stone-400 dark:fill-stone-500 select-none pointer-events-none">
            {fmtHours(maxMins)}
          </text>

          <line x1={xLeft} y1="50" x2={xRight} y2="50" stroke="currentColor" className="text-stone-200/70 dark:text-zinc-800/80" strokeDasharray="3 3" strokeWidth="1" />
          <text x={xLeft - 5} y="53" textAnchor="end" className="text-[9px] font-mono fill-stone-400 dark:fill-stone-500 select-none pointer-events-none">
            {fmtHours(Math.round(maxMins / 2))}
          </text>

          <line x1={xLeft} y1="80" x2={xRight} y2="80" stroke="currentColor" className="text-stone-300 dark:text-zinc-700" strokeWidth="1" />
          <text x={xLeft - 5} y="83" textAnchor="end" className="text-[9px] font-mono fill-stone-400 dark:fill-stone-500 select-none pointer-events-none">
            0h
          </text>

          {/* Optional Optimal Target Band & Dashed Target Line */}
          {targetZone && maxMins > 0 && (() => {
            const yTop = Math.max(16, Math.min(80, 80 - (Math.min(targetZone.targetMax, maxMins) / maxMins) * 60));
            const yBottom = Math.max(16, Math.min(80, 80 - (Math.min(targetZone.targetMin, maxMins) / maxMins) * 60));
            const bandHeight = Math.max(2, yBottom - yTop);
            return (
              <g className="pointer-events-none select-none">
                {/* Shaded Target Band */}
                <rect
                  x={xPlotStart}
                  y={yTop}
                  width={plotSpan}
                  height={bandHeight}
                  fill={colorHex}
                  fillOpacity="0.08"
                  rx="3"
                />
                {/* Upper / Target Boundary Line */}
                <line
                  x1={xPlotStart}
                  y1={yTop}
                  x2={xPlotEnd}
                  y2={yTop}
                  stroke={colorHex}
                  strokeWidth="1.2"
                  strokeDasharray="4 4"
                  strokeOpacity="0.45"
                />
                {/* Target Label Tag */}
                <text
                  x={xPlotEnd - 4}
                  y={yTop - 3}
                  textAnchor="end"
                  className="font-mono text-[8px] font-bold"
                  fill={colorHex}
                  fillOpacity="0.75"
                >
                  {targetZone.label}
                </text>
              </g>
            );
          })()}

          {/* Area under curve */}
          <path d={areaD} fill={`url(#${gradId})`} />

          {/* Main trend line */}
          <path d={pathD} fill="none" stroke={colorHex} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />

          {/* Vertical crosshair line if hovered */}
          {active && (
            <line
              x1={active.x}
              y1={16}
              x2={active.x}
              y2={82}
              stroke={colorHex}
              strokeWidth="1.2"
              strokeDasharray="2 2"
              opacity="0.8"
              className="pointer-events-none"
            />
          )}

          {/* Interactive Data Dots & Date Label directly beneath each dot (every date displayed) */}
          {pts.map((p, idx) => {
            const isHovered = active?.idx === idx;
            const isFirst = idx === 0;
            const isLast = idx === pts.length - 1;
            const axisText =
              pts.length <= 10
                ? p.date
                : pts.length <= 15
                ? p.date
                : isFirst || isLast || p.dayNum === '1'
                ? p.date
                : p.dayNum;

            return (
              <g key={idx}>
                <line
                  x1={p.x}
                  y1={82}
                  x2={p.x}
                  y2={86}
                  stroke="currentColor"
                  className={p.isToday ? 'text-emerald-500 dark:text-emerald-400' : 'text-stone-300 dark:text-zinc-700'}
                  strokeWidth={p.isToday ? '1.5' : '1'}
                />

                <text
                  x={p.x}
                  y={99}
                  textAnchor="middle"
                  className={`font-mono select-none pointer-events-none ${
                    pts.length > 15 ? 'text-[8px]' : 'text-[8.5px]'
                  } ${
                    p.isToday
                      ? 'font-bold fill-emerald-600 dark:fill-emerald-400'
                      : 'fill-stone-500 dark:fill-stone-400'
                  }`}
                >
                  {axisText}
                  {p.isToday && pts.length <= 14 ? ' •' : ''}
                </text>

                {/* Visual Circle Dot */}
                <circle
                  cx={p.x}
                  cy={p.y}
                  r={isHovered ? 6 : p.isToday ? 5 : 3.5}
                  fill={isHovered || p.isToday ? colorHex : '#ffffff'}
                  stroke={colorHex}
                  strokeWidth={isHovered ? 3 : 2}
                  className="pointer-events-none transition-all duration-150"
                />
                {/* Generous Hit Target (18px radius) */}
                <circle
                  cx={p.x}
                  cy={p.y}
                  r="18"
                  fill="transparent"
                  className="cursor-pointer"
                  onMouseEnter={() =>
                    setActiveTooltip({
                      cardKey: field,
                      idx,
                      label: p.date,
                      val: p.val,
                      colorHex,
                      x: p.x,
                      y: p.y,
                    })
                  }
                  onMouseLeave={() => setActiveTooltip(null)}
                />
              </g>
            );
          })}

          {/* Floating Luxury Tooltip Badge */}
          {active && (
            <g
              transform={`translate(${Math.min(Math.max(active.x, 65), w - 65)}, ${Math.max(active.y - 28, 16)})`}
              className="pointer-events-none transition-all duration-75"
            >
              <rect
                x="-58"
                y="-16"
                width="116"
                height="24"
                rx="6"
                className="fill-stone-900/95 dark:fill-zinc-950/95 stroke-stone-700/80 dark:stroke-zinc-700 shadow-xl"
                strokeWidth="1.2"
              />
              <text
                x="0"
                y="-1"
                textAnchor="middle"
                className="font-mono text-[10px] font-bold fill-white tracking-wide"
              >
                <tspan className="fill-stone-300 font-medium">{active.label}: </tspan>
                <tspan fill={colorHex}>{fmtHours(active.val)}</tspan>
              </text>
            </g>
          )}
        </svg>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {/* Top Header Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-3 border-b border-stone-200 dark:border-zinc-800">
        <div className="flex-shrink-0">
          <h2 className="font-serif text-xl sm:text-2xl font-bold text-ink-primary dark:text-ink-darkprimary flex items-center gap-2">
            <span>Executive Performance Dashboard</span>
          </h2>
          <p className="text-xs sm:text-sm text-stone-500 dark:text-stone-400 font-sans mt-0.5">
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

      {/* ================= SECTION 1: TODAY AT A GLANCE ================= */}
      <div className="paper-card rounded-2xl p-4 sm:p-5 bg-paper-card dark:bg-paper-darkcard border border-stone-200/90 dark:border-zinc-800/90 shadow-sm space-y-3.5">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <span className="font-sans text-xs sm:text-sm font-bold uppercase tracking-wider text-stone-600 dark:text-stone-300 flex items-center gap-2">
            <Calendar className="w-4 h-4" /> Today's Distribution ({formatToDDMMYYYY(currentDate)})
          </span>
          <div className="flex items-center flex-wrap gap-1.5">
            <span className="font-sans text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-stone-100 dark:bg-zinc-800/80 text-stone-600 dark:text-stone-300 border border-stone-200 dark:border-zinc-700/80">
              Logged: {fmtHours(todayBreakdown.totalLogged)}
            </span>
            <span className="font-sans text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-stone-100 dark:bg-zinc-800/80 text-stone-500 dark:text-stone-400 border border-stone-200 dark:border-zinc-700/80">
              Unlogged: {fmtHours(todayBreakdown.unlogged)}
            </span>
            <span className="font-sans text-xs font-bold px-2.5 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
              Efficiency: {todayBreakdown.productivityScore}%
            </span>
          </div>
        </div>

        {/* 4 Clean Metric Cards (Productive, Fitness, Sleep, Procrastination) */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
          {/* 1. Productive */}
          {(() => {
            const m = todayBreakdown.totals.prod;
            const isBaseline = targetStatus('prod', m, targets) === 'within';
            const isBeast = m > targets.prod.max + 180;
            const isElite = m > targets.prod.max && !isBeast;
            return (
              <div className="p-3 rounded-xl border border-emerald-200 dark:border-emerald-900/40 bg-emerald-50/40 dark:bg-emerald-950/20 flex flex-col justify-between gap-1.5">
                <div className="flex items-center justify-between">
                  <p className="font-sans text-xs font-bold text-emerald-800 dark:text-emerald-300">
                    Productive
                  </p>
                  <span className={`text-[10px] font-black px-2 py-0.2 rounded-full ${
                    isBeast
                      ? 'bg-gradient-to-r from-purple-500/20 to-[#D2AF26]/20 text-purple-700 dark:text-purple-300 border border-purple-500/40'
                      : isElite
                      ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30'
                      : isBaseline
                      ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20'
                      : 'bg-[#D2AF26]/10 text-[#D2AF26] dark:text-[#D2AF26] border border-[#D2AF26]/30'
                  }`}>
                    {isBeast ? '⚡ Beast' : isElite ? '★ Elite' : isBaseline ? '✓ Baseline' : '⚠ Under'}
                  </span>
                </div>
                <div className="flex items-end justify-between">
                  <p className="font-mono text-lg sm:text-xl font-black text-emerald-700 dark:text-emerald-400">
                    {fmtHours(m)}
                  </p>
                  <div className="text-right">
                    <span className="font-mono text-xs font-bold text-emerald-600 dark:text-emerald-400">
                      {Math.round((m / 1440) * 100)}%
                    </span>
                    <p className="text-[10px] text-stone-400">of 24h</p>
                  </div>
                </div>
              </div>
            );
          })()}

          {/* 2. Fitness & Wellness */}
          {(() => {
            const m = todayBreakdown.totals.fitness;
            const status = targetStatus('fitness', m, targets);
            const isOptimal = status === 'within';
            const isUnder = status === 'below';
            return (
              <div className="p-3 rounded-xl border border-purple-200 dark:border-purple-900/40 bg-purple-50/40 dark:bg-purple-950/20 flex flex-col justify-between gap-1.5">
                <div className="flex items-center justify-between">
                  <p className="font-sans text-xs font-bold text-purple-800 dark:text-purple-300">
                    Fitness & Wellness
                  </p>
                  <span className={`text-[10px] font-black px-2 py-0.2 rounded-full ${
                    isOptimal
                      ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30'
                      : isUnder
                      ? 'bg-stone-500/10 text-stone-600 dark:text-stone-400 border border-stone-400/20'
                      : 'bg-[#D2AF26]/15 text-[#D2AF26] dark:text-[#D2AF26] border border-[#D2AF26]/30'
                  }`}>
                    {isOptimal ? '✓ Optimal' : isUnder ? '• Light' : '⚡ High'}
                  </span>
                </div>
                <div className="flex items-end justify-between">
                  <p className="font-mono text-lg sm:text-xl font-black text-purple-700 dark:text-purple-400">
                    {fmtHours(m)}
                  </p>
                  <div className="text-right">
                    <span className="font-mono text-xs font-bold text-purple-600 dark:text-purple-400">
                      {Math.round((m / 1440) * 100)}%
                    </span>
                    <p className="text-[10px] text-stone-400">of 24h</p>
                  </div>
                </div>
              </div>
            );
          })()}

          {/* 3. Sleep & Recovery */}
          {(() => {
            const m = todayBreakdown.totals.sleep;
            const status = targetStatus('sleep', m, targets);
            const isOptimal = status === 'within';
            const isDeficit = status === 'below';
            return (
              <div className="p-3 rounded-xl border border-sky-200 dark:border-sky-900/40 bg-sky-50/40 dark:bg-sky-950/20 flex flex-col justify-between gap-1.5">
                <div className="flex items-center justify-between">
                  <p className="font-sans text-xs font-bold text-sky-800 dark:text-sky-300">
                    Sleep & Recovery
                  </p>
                  <span className={`text-[10px] font-black px-2 py-0.2 rounded-full ${
                    isOptimal
                      ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30'
                      : isDeficit
                      ? 'bg-[#D2AF26]/15 text-[#D2AF26] dark:text-[#D2AF26] border border-[#D2AF26]/30'
                      : 'bg-rose-500/15 text-rose-600 dark:text-rose-400 border border-rose-500/30'
                  }`}>
                    {isOptimal ? '✓ Optimal' : isDeficit ? '⚠ Debt' : '💤 Excess'}
                  </span>
                </div>
                <div className="flex items-end justify-between">
                  <p className="font-mono text-lg sm:text-xl font-black text-sky-700 dark:text-sky-400">
                    {fmtHours(m)}
                  </p>
                  <div className="text-right">
                    <span className="font-mono text-xs font-bold text-sky-600 dark:text-sky-400">
                      {Math.round((m / 1440) * 100)}%
                    </span>
                    <p className="text-[10px] text-stone-400">of 24h</p>
                  </div>
                </div>
              </div>
            );
          })()}

          {/* 4. Procrastination */}
          {(() => {
            const m = todayBreakdown.totals.waste;
            const isDisciplined = targetStatus('waste', m, targets) === 'below';
            const isDistracted = !isDisciplined && m <= targets.waste.max + 30;
            const isBrainRot = m > targets.waste.max + 30 && m <= targets.waste.max + 90;
            return (
              <div className="p-3 rounded-xl border border-red-200 dark:border-red-900/40 bg-red-50/40 dark:bg-red-950/20 flex flex-col justify-between gap-1.5">
                <div className="flex items-center justify-between">
                  <p className="font-sans text-xs font-bold text-red-800 dark:text-red-300">
                    Procrastination
                  </p>
                  <span className={`text-[10px] font-black px-2 py-0.2 rounded-full ${
                    isDisciplined
                      ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30'
                      : isDistracted
                      ? 'bg-[#D2AF26]/15 text-[#D2AF26] dark:text-[#D2AF26] border border-[#D2AF26]/30'
                      : isBrainRot
                      ? 'bg-orange-500/15 text-orange-600 dark:text-orange-400 border border-orange-500/30'
                      : 'bg-rose-500/20 text-rose-600 dark:text-rose-400 border border-rose-500/40 animate-pulse'
                  }`}>
                    {isDisciplined
                      ? '✓ Disciplined'
                      : isDistracted
                      ? '⚠ Distracted'
                      : isBrainRot
                      ? '☣ Brain Rot'
                      : '☠ Zombie'}
                  </span>
                </div>
                <div className="flex items-end justify-between">
                  <p className="font-mono text-lg sm:text-xl font-black text-red-700 dark:text-red-400">
                    {fmtHours(m)}
                  </p>
                  <div className="text-right">
                    <span className="font-mono text-xs font-bold text-red-600 dark:text-red-400">
                      {Math.round((m / 1440) * 100)}%
                    </span>
                    <p className="text-[10px] text-stone-400">of 24h</p>
                  </div>
                </div>
              </div>
            );
          })()}
        </div>
      </div>

      {/* ================= SECTION 2: CONSISTENCY TRENDS & SHIFTS ================= */}
      <div className="space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 pb-1">
          <h3 className="font-serif text-lg sm:text-xl font-bold text-ink-primary dark:text-ink-darkprimary flex items-center gap-2 flex-shrink-0">
            <TrendingUp className="w-4 h-4 text-emerald-500" />
            <span>
              {selectedPreset === 'today'
                ? 'Current Day 24-Hour Velocity Curves'
                : `Consistency & Trend Curves (${trendData.dayCount} Days)`}
            </span>
          </h3>

          {/* Preset Buttons & Export PDF positioned directly with the Curves */}
          <div className="flex items-center gap-2 py-0.5 flex-wrap sm:flex-nowrap">
            {/* Preset Buttons */}
            <div className="flex items-center p-0.5 rounded-full bg-stone-100 dark:bg-zinc-800/80 border border-stone-300 dark:border-zinc-700 flex-shrink-0">
              <button
                type="button"
                onClick={() => {
                  setSelectedPreset('today');
                  setShowCustomPicker(false);
                }}
                className={`px-2.5 sm:px-3 py-1 text-xs font-sans font-medium rounded-full whitespace-nowrap transition-all ${
                  selectedPreset === 'today'
                    ? 'bg-stone-900 text-white dark:bg-white dark:text-zinc-950 font-bold shadow-xs'
                    : 'text-stone-500 hover:text-stone-900 dark:hover:text-stone-200'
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
                      ? 'bg-stone-900 text-white dark:bg-white dark:text-zinc-950 font-bold shadow-xs'
                      : 'text-stone-500 hover:text-stone-900 dark:hover:text-stone-200'
                  }`}
                >
                  {d} Days
                </button>
              ))}
              {/* Custom Range Button */}
              <button
                type="button"
                onClick={() => {
                  setSelectedPreset('custom');
                  setShowCustomPicker((prev) => !prev);
                }}
                className={`flex items-center gap-1.5 px-3 py-1 text-xs font-sans rounded-full whitespace-nowrap transition-all ${
                  selectedPreset === 'custom'
                    ? 'bg-stone-900 text-white dark:bg-white dark:text-zinc-950 font-bold shadow-xs'
                    : 'text-stone-500 hover:text-stone-900 dark:hover:text-stone-200'
                }`}
              >
                <Calendar className="w-3.5 h-3.5 opacity-70" />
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
              className="flex items-center gap-1.5 px-3 py-1 text-xs font-sans font-bold rounded-full bg-stone-900 hover:bg-stone-800 text-white dark:bg-white dark:hover:bg-stone-100 dark:text-stone-900 shadow-xs transition-all active:scale-95 flex-shrink-0 whitespace-nowrap"
            >
              <FileDown className="w-3.5 h-3.5" />
              <span>Export PDF</span>
            </button>
          </div>
        </div>

        {/* Modal / Dialog for Custom Date Selection */}
        {showCustomPicker && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-150">
            <div
              className="fixed inset-0"
              onClick={() => setShowCustomPicker(false)}
            />
            <div className="relative z-10 w-full max-w-sm bg-white dark:bg-[#14161a] border border-stone-200 dark:border-stone-800 rounded-2xl shadow-2xl p-5 space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-stone-100 dark:border-stone-800">
                <div className="flex items-center gap-2">
                  <div className="p-1.5 rounded-lg bg-emerald-500/10 text-emerald-500">
                    <Calendar className="w-4 h-4" />
                  </div>
                  <div>
                    <h4 className="font-serif text-sm font-bold text-stone-900 dark:text-stone-100">
                      Select Custom Date Range
                    </h4>
                    <p className="text-[11px] text-stone-500 dark:text-stone-400 font-sans">
                      Choose start and end dates for analytics
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowCustomPicker(false)}
                  className="p-1 text-stone-400 hover:text-stone-700 dark:hover:text-stone-200 rounded-lg hover:bg-stone-100 dark:hover:bg-stone-800 text-sm transition-colors"
                >
                  ✕
                </button>
              </div>

              <div className="space-y-3.5">
                {/* Starting Date */}
                <div>
                  <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1.5">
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
                    onClick={(e) => {
                      try {
                        (e.target as HTMLInputElement).showPicker?.();
                      } catch {}
                    }}
                    className="w-full px-3 py-2 text-sm font-mono rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 text-stone-900 dark:text-stone-100 focus:outline-none focus:ring-2 focus:ring-emerald-500 cursor-pointer shadow-xs [color-scheme:light] dark:[color-scheme:dark]"
                  />
                </div>

                {/* Last / Ending Date */}
                <div>
                  <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1.5">
                    Last Date (End Date)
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
                    onClick={(e) => {
                      try {
                        (e.target as HTMLInputElement).showPicker?.();
                      } catch {}
                    }}
                    className="w-full px-3 py-2 text-sm font-mono rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 text-stone-900 dark:text-stone-100 focus:outline-none focus:ring-2 focus:ring-emerald-500 cursor-pointer shadow-xs [color-scheme:light] dark:[color-scheme:dark]"
                  />
                </div>
              </div>

              {/* Selected Range Preview & Actions */}
              <div className="pt-2 flex items-center justify-between border-t border-stone-100 dark:border-stone-800">
                <div className="text-[11px] font-mono text-stone-500 dark:text-stone-400">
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
                  className="px-4 py-1.5 bg-stone-900 hover:bg-stone-800 text-white dark:bg-emerald-600 dark:hover:bg-emerald-500 dark:text-white text-xs font-bold rounded-xl shadow-sm transition-all active:scale-95"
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
          className={useTwoColumnGrid ? 'grid grid-cols-1 lg:grid-cols-2 gap-4' : 'space-y-3.5'}
        >
          {/* 1. Productive Trend Card */}
          <div className="paper-card rounded-2xl p-4 sm:p-5 bg-paper-card dark:bg-paper-darkcard border border-stone-200/90 dark:border-zinc-800/90 shadow-sm space-y-2.5">
            <div className={`flex flex-col ${useTwoColumnGrid ? 'items-stretch gap-2' : 'sm:flex-row sm:items-center justify-between gap-2'}`}>
              <div className="flex items-center justify-between sm:justify-start gap-2 min-w-0">
                <div className="flex items-center gap-2 min-w-0">
                  <div className="w-3 h-3 rounded-full bg-emerald-600 flex-shrink-0" />
                  <span className="font-sans text-xs sm:text-sm font-bold text-stone-900 dark:text-stone-100 truncate">
                    {selectedPreset === 'today' ? 'Productive Time by Hour (24h Timeline)' : 'Productive'}
                  </span>
                </div>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 font-bold whitespace-nowrap flex-shrink-0">
                  Target: {targetLabel('prod', targets)}
                </span>
              </div>
              <div className={`flex items-center gap-x-2.5 gap-y-1 text-xs sm:text-sm font-mono flex-wrap ${useTwoColumnGrid ? 'justify-between' : ''}`}>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="whitespace-nowrap">Total: <strong className="font-bold text-stone-900 dark:text-stone-100">{fmtHours(trendData.totalProd)}</strong></span>
                  {selectedPreset !== 'today' && (
                    <>
                      <span className="text-stone-300 dark:text-stone-700">|</span>
                      <span className="whitespace-nowrap">Avg: <strong className="font-bold text-stone-900 dark:text-stone-100">{fmtHours(Math.round(trendData.totalProd / trendData.dayCount))}/d</strong></span>
                    </>
                  )}
                </div>
                {(() => {
                  const evalMins = selectedPreset === 'today' ? todayBreakdown.totals.prod : Math.round(trendData.totalProd / trendData.dayCount);
                  const isBaseline = targetStatus('prod', evalMins, targets) === 'within';
                  const isBeast = evalMins > targets.prod.max + 180;
                  const isElite = evalMins > targets.prod.max && !isBeast;

                  return (
                    <>
                      {!useTwoColumnGrid && <span className="text-stone-300 dark:text-stone-700">|</span>}
                      <span className={`inline-flex items-center whitespace-nowrap px-2.5 py-0.5 rounded-full text-[11px] font-black tracking-wide ${
                        isBeast
                          ? 'bg-gradient-to-r from-purple-500/20 to-[#D2AF26]/20 text-purple-700 dark:text-purple-300 border border-purple-500/40 shadow-xs'
                          : isElite
                          ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30'
                          : isBaseline
                          ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20'
                          : 'bg-[#D2AF26]/10 text-[#D2AF26] dark:text-[#D2AF26] border border-[#D2AF26]/30'
                      }`}>
                        {isBeast ? '⚡ Beast Mode' : isElite ? '★ Elite' : isBaseline ? '✓ Baseline' : '⚠ Under Target'}
                      </span>
                    </>
                  );
                })()}
              </div>
            </div>

            {/* Real SVG Curve */}
            {renderTrendSvg('prodMinutes', Math.max(trendData.maxProdMins, targets.prod.max), '#10B981', 'prodGrad', { targetMin: targets.prod.min, targetMax: targets.prod.max, label: targetLabel('prod', targets) })}
          </div>

          {/* 2. Fitness & Wellness Trend Card */}
          <div className="paper-card rounded-2xl p-4 sm:p-5 bg-paper-card dark:bg-paper-darkcard border border-stone-200/90 dark:border-zinc-800/90 shadow-sm space-y-2.5">
            <div className={`flex flex-col ${useTwoColumnGrid ? 'items-stretch gap-2' : 'sm:flex-row sm:items-center justify-between gap-2'}`}>
              <div className="flex items-center justify-between sm:justify-start gap-2 min-w-0">
                <div className="flex items-center gap-2 min-w-0">
                  <div className="w-3 h-3 rounded-full bg-purple-500 flex-shrink-0" />
                  <span className="font-sans text-xs sm:text-sm font-bold text-stone-900 dark:text-stone-100 truncate">
                    {selectedPreset === 'today' ? 'Fitness & Wellness by Hour (24h Timeline)' : 'Fitness & Wellness'}
                  </span>
                </div>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-purple-500/10 text-purple-600 dark:text-purple-400 border border-purple-500/20 font-bold whitespace-nowrap flex-shrink-0">
                  Target: {targetLabel('fitness', targets)}
                </span>
              </div>
              <div className={`flex items-center gap-x-2.5 gap-y-1 text-xs sm:text-sm font-mono flex-wrap ${useTwoColumnGrid ? 'justify-between' : ''}`}>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="whitespace-nowrap">Total: <strong className="font-bold text-stone-900 dark:text-stone-100">{fmtHours(trendData.totalFitness)}</strong></span>
                  {selectedPreset !== 'today' && (
                    <>
                      <span className="text-stone-300 dark:text-stone-700">|</span>
                      <span className="whitespace-nowrap">Avg: <strong className="font-bold text-stone-900 dark:text-stone-100">{fmtHours(Math.round(trendData.totalFitness / trendData.dayCount))}/d</strong></span>
                    </>
                  )}
                </div>
                {(() => {
                  const evalMins = selectedPreset === 'today' ? todayBreakdown.totals.fitness : Math.round(trendData.totalFitness / trendData.dayCount);
                  const status = targetStatus('fitness', evalMins, targets);
                  const isOptimal = status === 'within';
                  const isUnder = status === 'below';
                  return (
                    <>
                      {!useTwoColumnGrid && <span className="text-stone-300 dark:text-stone-700">|</span>}
                      <span className={`inline-flex items-center whitespace-nowrap px-2 py-0.5 rounded-full text-[11px] font-bold ${
                        isOptimal
                          ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30'
                          : isUnder
                          ? 'bg-stone-500/10 text-stone-600 dark:text-stone-400 border border-stone-400/20'
                          : 'bg-[#D2AF26]/10 text-[#D2AF26] dark:text-[#D2AF26] border border-[#D2AF26]/30'
                      }`}>
                        {isOptimal ? '✓ In Range' : isUnder ? '• Below Target' : '⚡ Above Target'}
                      </span>
                    </>
                  );
                })()}
              </div>
            </div>

            {/* Real SVG Curve */}
            {renderTrendSvg('fitnessMinutes', Math.max(trendData.maxFitnessMins, targets.fitness.max), '#8B5CF6', 'fitnessGrad', { targetMin: targets.fitness.min, targetMax: targets.fitness.max, label: targetLabel('fitness', targets) })}
          </div>

          {/* 3. Sleep & Recovery Trend Card */}
          <div className="paper-card rounded-2xl p-4 sm:p-5 bg-paper-card dark:bg-paper-darkcard border border-stone-200/90 dark:border-zinc-800/90 shadow-sm space-y-2.5">
            <div className={`flex flex-col ${useTwoColumnGrid ? 'items-stretch gap-2' : 'sm:flex-row sm:items-center justify-between gap-2'}`}>
              <div className="flex items-center justify-between sm:justify-start gap-2 min-w-0">
                <div className="flex items-center gap-2 min-w-0">
                  <div className="w-3 h-3 rounded-full bg-sky-500 flex-shrink-0" />
                  <span className="font-sans text-xs sm:text-sm font-bold text-stone-900 dark:text-stone-100 truncate">
                    {selectedPreset === 'today' ? 'Sleep & Recovery by Hour (24h Timeline)' : 'Sleep & Recovery'}
                  </span>
                </div>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-sky-500/10 text-sky-600 dark:text-sky-400 border border-sky-500/20 font-bold whitespace-nowrap flex-shrink-0">
                  Target: {targetLabel('sleep', targets)}
                </span>
              </div>
              <div className={`flex items-center gap-x-2.5 gap-y-1 text-xs sm:text-sm font-mono flex-wrap ${useTwoColumnGrid ? 'justify-between' : ''}`}>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="whitespace-nowrap">Total: <strong className="font-bold text-stone-900 dark:text-stone-100">{fmtHours(trendData.totalSleep)}</strong></span>
                  {selectedPreset !== 'today' && (
                    <>
                      <span className="text-stone-300 dark:text-stone-700">|</span>
                      <span className="whitespace-nowrap">Avg: <strong className="font-bold text-stone-900 dark:text-stone-100">{fmtHours(Math.round(trendData.totalSleep / trendData.dayCount))}/d</strong></span>
                    </>
                  )}
                </div>
                {(() => {
                  const evalMins = selectedPreset === 'today' ? todayBreakdown.totals.sleep : Math.round(trendData.totalSleep / trendData.dayCount);
                  const status = targetStatus('sleep', evalMins, targets);
                  const isOptimal = status === 'within';
                  const isDeficit = status === 'below';
                  return (
                    <>
                      {!useTwoColumnGrid && <span className="text-stone-300 dark:text-stone-700">|</span>}
                      <span className={`inline-flex items-center whitespace-nowrap px-2 py-0.5 rounded-full text-[11px] font-bold ${
                        isOptimal
                          ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30'
                          : isDeficit
                          ? 'bg-[#D2AF26]/10 text-[#D2AF26] dark:text-[#D2AF26] border border-[#D2AF26]/30'
                          : 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/30'
                      }`}>
                        {isOptimal ? '✓ In Range' : isDeficit ? '⚠ Below Target' : '💤 Above Target'}
                      </span>
                    </>
                  );
                })()}
              </div>
            </div>

            {/* Real SVG Curve */}
            {renderTrendSvg('sleepMinutes', Math.max(trendData.maxSleepMins, targets.sleep.max), '#0EA5E9', 'sleepGrad', { targetMin: targets.sleep.min, targetMax: targets.sleep.max, label: targetLabel('sleep', targets) })}
          </div>

          {/* 4. Procrastination Trend Card */}
          <div className="paper-card rounded-2xl p-4 sm:p-5 bg-paper-card dark:bg-paper-darkcard border border-stone-200/90 dark:border-zinc-800/90 shadow-sm space-y-2.5">
            <div className={`flex flex-col ${useTwoColumnGrid ? 'items-stretch gap-2' : 'sm:flex-row sm:items-center justify-between gap-2'}`}>
              <div className="flex items-center justify-between sm:justify-start gap-2 min-w-0">
                <div className="flex items-center gap-2 min-w-0">
                  <div className="w-3 h-3 rounded-full bg-rose-600 flex-shrink-0" />
                  <span className="font-sans text-xs sm:text-sm font-bold text-stone-900 dark:text-stone-100 truncate">
                    {selectedPreset === 'today' ? 'Procrastination by Hour (24h Timeline)' : 'Procrastination'}
                  </span>
                </div>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20 font-bold whitespace-nowrap flex-shrink-0">
                  Limit: {targetLabel('waste', targets)}
                </span>
              </div>
              <div className={`flex items-center gap-x-2.5 gap-y-1 text-xs sm:text-sm font-mono flex-wrap ${useTwoColumnGrid ? 'justify-between' : ''}`}>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="whitespace-nowrap">Total: <strong className="font-bold text-stone-900 dark:text-stone-100">{fmtHours(trendData.totalWaste)}</strong></span>
                  {selectedPreset !== 'today' && (
                    <>
                      <span className="text-stone-300 dark:text-stone-700">|</span>
                      <span className="whitespace-nowrap">Avg: <strong className="font-bold text-stone-900 dark:text-stone-100">{fmtHours(Math.round(trendData.totalWaste / trendData.dayCount))}/d</strong></span>
                    </>
                  )}
                </div>
                {(() => {
                  const evalMins = selectedPreset === 'today' ? todayBreakdown.totals.waste : Math.round(trendData.totalWaste / trendData.dayCount);
                  const isDisciplined = targetStatus('waste', evalMins, targets) === 'below';
                  const isDistracted = !isDisciplined && evalMins <= targets.waste.max + 30;
                  const isBrainRot = evalMins > targets.waste.max + 30 && evalMins <= targets.waste.max + 90;

                  return (
                    <>
                      {!useTwoColumnGrid && <span className="text-stone-300 dark:text-stone-700">|</span>}
                      <span className={`inline-flex items-center whitespace-nowrap px-2.5 py-0.5 rounded-full text-[11px] font-black tracking-wide ${
                        isDisciplined
                          ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30'
                          : isDistracted
                          ? 'bg-[#D2AF26]/10 text-[#D2AF26] dark:text-[#D2AF26] border border-[#D2AF26]/30'
                          : isBrainRot
                          ? 'bg-orange-500/15 text-orange-600 dark:text-orange-400 border border-orange-500/30'
                          : 'bg-rose-500/20 text-rose-600 dark:text-rose-400 border border-rose-500/40 animate-pulse'
                      }`}>
                        {isDisciplined
                          ? '✓ Disciplined'
                          : isDistracted
                          ? '⚠ Distracted'
                          : isBrainRot
                          ? '☣ Brain Rot'
                          : '☠ Zombie'}
                      </span>
                    </>
                  );
                })()}
              </div>
            </div>

            {/* Real SVG Curve */}
            {renderTrendSvg('wasteMinutes', Math.max(trendData.maxWasteMins, targets.waste.max), '#E11D48', 'wasteGrad', { targetMin: targets.waste.min, targetMax: targets.waste.max, label: targetLabel('waste', targets) })}
          </div>
        </div>
      </div>
    </div>
  );
};
