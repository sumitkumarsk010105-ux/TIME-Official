import React from 'react';
import { createRoot } from 'react-dom/client';
import { CATEGORIES } from '../types';
import type { Activity } from '../types/timelog';
import { loadDayActivities } from './timelogStorage';
import { formatMonthKey, getDaysInMonth, loadMonthData } from './storage';
import { PrintableReport } from '../components/PrintableReport';
import type { ExportReportConfig } from '../components/PdfExportModal';
import clockLogo from '../assets/logo.png?inline';
import {
  evaluateCategoryStatus,
  getTargetUserScope,
  loadDailyTargets,
  targetLabel,
} from './dailyTargets';
import type { DailyTargets } from './dailyTargets';
import { isLocalDesktopRuntime } from './runtimeEnv';
import { formatHourlyAxisLabel, formatMultiDayAxisLabel } from './analyticsMath';

export const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

export interface TimeDiaryDaySummary {
  dateStr: string;
  dayNum: string;
  dayLabel?: string;
  prodMinutes: number;
  fitnessMinutes: number;
  sleepMinutes: number;
  wasteMinutes: number;
}

export interface TimeDiaryHourlyPoint {
  hour: number;
  label?: string;
  prod: number;
  fitness: number;
  sleep: number;
  waste: number;
}

export interface TimeDiaryPdfActivity extends Activity {
  dateLabel?: string; // Optional date badge prefix for monthly summaries (e.g. "12 Nov")
}

export interface TimeDiaryPdfInput {
  userName: string;
  periodLabel: string;
  ledgerTitle: string;
  emptyLedgerMessage: string;
  days: TimeDiaryDaySummary[];
  hourly24?: TimeDiaryHourlyPoint[];
  isHourlyMode?: boolean;
  timeFormat?: '12h' | '24h';
  totalProd: number;
  totalFitness: number;
  totalSleep: number;
  totalWaste: number;
  activities: TimeDiaryPdfActivity[];
  dayCount: number;
  generatedDateText?: string;
  targets?: DailyTargets;
}

export interface GeneratedPdfAttachment {
  filename: string;
  contentBase64: string;
}

function fmtHours(mins: number): string {
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return `${h}h ${m}m`;
}

function dataUriToBase64(dataUri: string): string {
  const commaIdx = dataUri.indexOf(',');
  return commaIdx >= 0 ? dataUri.slice(commaIdx + 1) : dataUri;
}

/**
 * Shared jsPDF generator for the 24-Hour Time Diary & Consistency Matrix (Landscape A4).
 * Reused by both ChronoAnalytics ("Export PDF") and the automated monthly email sender.
 */
function resolveActiveDailyTargets(): DailyTargets {
  try {
    const rawUser = localStorage.getItem('radial_auth_user');
    const savedUser = rawUser ? JSON.parse(rawUser) : null;
    const scope = getTargetUserScope(savedUser, isLocalDesktopRuntime());
    return loadDailyTargets(scope);
  } catch {
    return loadDailyTargets();
  }
}

export async function buildTimeDiaryPdfDocument(input: TimeDiaryPdfInput) {
  const targets = input.targets ?? resolveActiveDailyTargets();
  const { default: jsPDF } = await import('jspdf');
  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4',
  });

  // 1. Top Obsidian Black Header Banner
  doc.setFillColor(15, 15, 18);
  doc.rect(0, 0, 297, 28, 'F');
  doc.addImage(clockLogo, 'PNG', 14, 6.7, 9, 9);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.setTextColor(245, 196, 120); // Luxury Gold
  doc.text('TIME', 26, 13);

  doc.setTextColor(255, 255, 255);
  doc.text('— 24-HOUR TIME DIARY & CONSISTENCY MATRIX', 44, 13);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(180, 180, 185);
  const genDate = input.generatedDateText || new Date().toLocaleDateString('en-GB');
  doc.text(
    `User Profile: ${input.userName} | ${input.periodLabel} | Generated: ${genDate}`,
    14,
    21
  );

  // 2. Four Top Summary Cards
  const cardY = 34;
  const cardH = 22;
  const cardW = 62;
  const cardGap = 8;
  const startX = 14;

  const cardsData = [
    {
      label: 'TOTAL PRODUCTIVE',
      val: fmtHours(input.totalProd),
      bg: [240, 253, 244],
      border: [187, 247, 208],
      textCol: [21, 128, 61],
    },
    {
      label: 'TOTAL FITNESS',
      val: fmtHours(input.totalFitness),
      bg: [243, 232, 255],
      border: [216, 180, 254],
      textCol: [126, 34, 206],
    },
    {
      label: 'TOTAL SLEEP',
      val: fmtHours(input.totalSleep),
      bg: [240, 249, 255],
      border: [186, 230, 253],
      textCol: [3, 105, 161],
    },
    {
      label: 'TOTAL PROCRASTINATION',
      val: fmtHours(input.totalWaste),
      bg: [255, 241, 242],
      border: [254, 205, 211],
      textCol: [190, 18, 60],
    },
  ];

  cardsData.forEach((c, idx) => {
    const cx = startX + idx * (cardW + cardGap);
    doc.setFillColor(c.bg[0], c.bg[1], c.bg[2]);
    doc.setDrawColor(c.border[0], c.border[1], c.border[2]);
    doc.roundedRect(cx, cardY, cardW, cardH, 2.5, 2.5, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(c.textCol[0], c.textCol[1], c.textCol[2]);
    doc.text(c.label, cx + 4, cardY + 7);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13);
    doc.setTextColor(c.textCol[0], c.textCol[1], c.textCol[2]);
    doc.text(c.val, cx + 4, cardY + 16.5);

    const category = (['prod', 'fitness', 'sleep', 'waste'] as const)[idx];
    const total = [input.totalProd, input.totalFitness, input.totalSleep, input.totalWaste][idx];
    const minutesPerDay = Math.round(total / Math.max(1, input.dayCount));
    const configuredLabel = targetLabel(category, targets);
    const evaluated = evaluateCategoryStatus(category, minutesPerDay, targets);
    doc.setFontSize(7);
    if (configuredLabel && evaluated) {
      doc.text(`${configuredLabel} / day · ${evaluated.pdfLabel}`, cx + 4, cardY + 20.5);
    } else {
      const pctOfDay = Math.round((minutesPerDay / 1440) * 100);
      doc.text(
        input.dayCount === 1 ? `${pctOfDay}% of 24h` : `${fmtHours(minutesPerDay)} / day avg · ${pctOfDay}% of 24h`,
        cx + 4,
        cardY + 20.5
      );
    }
  });

  // 3. Multi-Day Ledger Matrix Table
  const rowH = 7.5;
  const daysPerPage = 31;
  let tableY = 64;
  for (let offset = 0; offset < Math.max(1, input.days.length); offset += daysPerPage) {
    const days = input.days.slice(offset, offset + daysPerPage);
    if (offset) {
      doc.addPage();
      tableY = 18;
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(24, 24, 27);
    const period = input.days.length > daysPerPage
      ? `${days[0].dateStr} to ${days[days.length - 1].dateStr}`
      : `${input.dayCount} Days`;
    doc.text(`Multi-Day Ledger Matrix (${period})`, 14, tableY);

    tableY += 4;
    const tableW = 269;
    const colCategoryW = 55;
    const colTotalW = 24;
    const remainingW = tableW - colCategoryW - colTotalW;
    const dayColW = remainingW / Math.max(1, days.length);

    // Table Header Row (use complete "1 Dec" date labels; tilt cleanly when crowded)
    const tableSpansYears =
      days.length > 1 && days[0].dateStr.slice(0, 4) !== days[days.length - 1].dateStr.slice(0, 4);
    const headerRowH = days.length > 10 ? 12.5 : rowH;
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(226, 232, 240);
    doc.rect(14, tableY, tableW, headerRowH, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(60, 72, 88);
    doc.text('Category', 18, tableY + headerRowH / 2 + 1.5);

    days.forEach((d, i) => {
      const dx = 14 + colCategoryW + i * dayColW;
      const fullDateLbl = d.dayLabel ?? formatMultiDayAxisLabel(d.dateStr, tableSpansYears);
      if (days.length > 10) {
        doc.setFontSize(6.5);
        doc.text(fullDateLbl, dx + dayColW * 0.45, tableY + headerRowH - 2, { angle: 40 });
      } else {
        doc.setFontSize(7.5);
        doc.text(fullDateLbl, dx + dayColW / 2, tableY + headerRowH / 2 + 1.5, { align: 'center' });
      }
    });
    doc.setFontSize(8);
    doc.text('Total', 14 + colCategoryW + remainingW + colTotalW / 2, tableY + headerRowH / 2 + 1.5, { align: 'center' });

    const headerDelta = headerRowH - rowH;

    const rows = [
      {
        name: 'Productive',
        field: 'prodMinutes' as const,
        textCol: [21, 128, 61],
      },
      {
        name: 'Fitness',
        field: 'fitnessMinutes' as const,
        textCol: [126, 34, 206],
      },
      {
        name: 'Sleep',
        field: 'sleepMinutes' as const,
        textCol: [3, 105, 161],
      },
      {
        name: 'Procrastination',
        field: 'wasteMinutes' as const,
        textCol: [190, 18, 60],
      },
    ];

    rows.forEach((r, rIdx) => {
      const ry = tableY + headerDelta + (rIdx + 1) * rowH;
      doc.setFillColor(255, 255, 255);
      doc.setDrawColor(241, 245, 249);
      doc.rect(14, ry, tableW, rowH, 'FD');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(r.textCol[0], r.textCol[1], r.textCol[2]);
      doc.text(r.name, 18, ry + 5);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.2);
      doc.setTextColor(100, 116, 139);

      days.forEach((d, i) => {
        const dx = 14 + colCategoryW + i * dayColW;
        const mins = d[r.field];
        const valStr = mins >= 60 ? fmtHours(mins) : `${mins}m`;
        doc.setFontSize(7.2);
        const textWidth = doc.getTextWidth(valStr);
        if (textWidth > dayColW - 0.5) doc.setFontSize(7.2 * (dayColW - 0.5) / textWidth);
        doc.text(valStr, dx + dayColW / 2, ry + 5, { align: 'center' });
      });

      doc.setFont('helvetica', 'bold');
      doc.setTextColor(r.textCol[0], r.textCol[1], r.textCol[2]);
      doc.setFontSize(7.2);
      const totalStr = fmtHours(days.reduce((total, day) => total + day[r.field], 0));
      doc.text(totalStr, 14 + colCategoryW + remainingW + colTotalW / 2, ry + 5, { align: 'center' });
    });
  }

  // 4. Vector Analytics Trend Graphs Page (Complete Readable Axes & Target Bands)
  const pdfTimeFormat = input.timeFormat ?? '12h';
  const useHourlyChart = Boolean(input.isHourlyMode && input.hourly24 && input.hourly24.length === 24);
  const graphSpansYears =
    input.days.length > 1 && input.days[0].dateStr.slice(0, 4) !== input.days[input.days.length - 1].dateStr.slice(0, 4);

  if (useHourlyChart || input.days.length >= 1) {
    doc.addPage();
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11.5);
    doc.setTextColor(24, 24, 27);
    doc.text(
      useHourlyChart
        ? `Category 24-Hour Velocity Curves (${pdfTimeFormat === '12h' ? 'AM / PM' : '24-Hour'})`
        : `Category Consistency & Trend Curves (${input.dayCount} Days)`,
      14,
      16
    );

    const chartSpecs = [
      { key: 'prod' as const, title: 'Productive', col: [16, 185, 129] as const, field: 'prodMinutes' as const },
      { key: 'fitness' as const, title: 'Fitness & Wellness', col: [139, 92, 246] as const, field: 'fitnessMinutes' as const },
      { key: 'sleep' as const, title: 'Sleep & Recovery', col: [14, 165, 233] as const, field: 'sleepMinutes' as const },
      { key: 'waste' as const, title: 'Procrastination', col: [244, 63, 94] as const, field: 'wasteMinutes' as const },
    ];

    const panelW = 131;
    const panelH = 82;
    const colGap = 7;
    const rowGap = 6;

    chartSpecs.forEach((spec, idx) => {
      const colIdx = idx % 2;
      const rowIdx = Math.floor(idx / 2);
      const px = 14 + colIdx * (panelW + colGap);
      const py = 22 + rowIdx * (panelH + rowGap);

      doc.setFillColor(255, 255, 255);
      doc.setDrawColor(226, 232, 240);
      doc.roundedRect(px, py, panelW, panelH, 2.5, 2.5, 'FD');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.5);
      doc.setTextColor(24, 24, 27);
      doc.text(spec.title, px + 4, py + 7);

      const configured = !useHourlyChart ? targets[spec.key] : null;
      const lbl = configured ? targetLabel(spec.key, targets) : null;
      if (lbl) {
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(7.5);
        doc.setTextColor(spec.col[0], spec.col[1], spec.col[2]);
        doc.text(`${spec.key === 'waste' ? 'Limit' : 'Target'}: ${lbl}`, px + panelW - 4, py + 7, { align: 'right' });
      }

      const pointsData = useHourlyChart
        ? (input.hourly24 ?? []).map((h) => ({
            label: formatHourlyAxisLabel(h.hour, pdfTimeFormat),
            val: h[spec.key],
          }))
        : input.days.map((d) => ({
            label: d.dayLabel ?? formatMultiDayAxisLabel(d.dateStr, graphSpansYears),
            val: d[spec.field],
          }));

      const rawMax = Math.max(60, ...pointsData.map((p) => p.val));
      const yMaxVal = configured ? Math.max(rawMax, configured.max) : rawMax;

      const xPlot0 = px + 18;
      const xPlot1 = px + panelW - 6;
      const plotW = Math.max(10, xPlot1 - xPlot0);
      const yPlotTop = py + 14;
      const yPlotBot = py + panelH - 18;
      const plotH = yPlotBot - yPlotTop;
      const yPlotMid = yPlotTop + plotH / 2;

      // Y-axis grid & high-contrast 8pt labels
      doc.setDrawColor(228, 228, 231);
      doc.setLineWidth(0.25);
      doc.line(xPlot0, yPlotTop, xPlot1, yPlotTop);
      doc.line(xPlot0, yPlotMid, xPlot1, yPlotMid);
      doc.setDrawColor(161, 161, 170);
      doc.line(xPlot0, yPlotBot, xPlot1, yPlotBot);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(39, 39, 42);
      doc.text(useHourlyChart ? '60m' : fmtHours(yMaxVal), xPlot0 - 2, yPlotTop + 2.2, { align: 'right' });
      doc.text(useHourlyChart ? '30m' : fmtHours(Math.round(yMaxVal / 2)), xPlot0 - 2, yPlotMid + 2.2, { align: 'right' });
      doc.text(useHourlyChart ? '0m' : '0h', xPlot0 - 2, yPlotBot + 2.2, { align: 'right' });

      // Dynamic target dashed reference band/line on multi-day graphs
      if (configured && yMaxVal > 0) {
        const yMaxT = yPlotBot - (Math.min(configured.max, yMaxVal) / yMaxVal) * plotH;
        const yMinT = yPlotBot - (Math.min(configured.min, yMaxVal) / yMaxVal) * plotH;
        doc.setDrawColor(spec.col[0], spec.col[1], spec.col[2]);
        doc.setLineWidth(0.35);
        doc.line(xPlot0, yMaxT, xPlot1, yMaxT);
        if (spec.key !== 'waste' && configured.min > 0 && configured.min !== configured.max) {
          doc.line(xPlot0, yMinT, xPlot1, yMinT);
        }
      }

      // Curve line & points + readable X-axis labels (tilted 38deg when needed)
      const ptCoords = pointsData.map((p, pIdx) => {
        const x = xPlot0 + (pointsData.length > 1 ? (pIdx / (pointsData.length - 1)) * plotW : plotW / 2);
        const y = yPlotBot - (yMaxVal > 0 ? Math.min(1, p.val / yMaxVal) * plotH : 0);
        return { x, y, label: p.label };
      });

      doc.setDrawColor(spec.col[0], spec.col[1], spec.col[2]);
      doc.setLineWidth(0.75);
      for (let i = 0; i < ptCoords.length - 1; i++) {
        doc.line(ptCoords[i].x, ptCoords[i].y, ptCoords[i + 1].x, ptCoords[i + 1].y);
      }

      const slotW = plotW / Math.max(1, ptCoords.length - 1);
      const tiltPdfLabels = slotW < 15 || ptCoords.length > 7;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(ptCoords.length > 16 ? 5.8 : 7.2);
      doc.setTextColor(39, 39, 42);
      ptCoords.forEach((pt) => {
        doc.setFillColor(spec.col[0], spec.col[1], spec.col[2]);
        doc.circle(pt.x, pt.y, ptCoords.length > 16 ? 0.55 : 0.85, 'F');
        if (tiltPdfLabels) {
          doc.text(pt.label, pt.x - 0.5, yPlotBot + 3.2, { angle: 38, align: 'right' });
        } else {
          doc.text(pt.label, pt.x, yPlotBot + 5.2, { align: 'center' });
        }
      });
    });

    doc.addPage();
  }

  // 5. Timeline Ledger
  let ledgerY = (useHourlyChart || input.days.length >= 1) ? 18 : tableY + 4 * rowH + 12;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(24, 24, 27);
  doc.text(input.ledgerTitle, 14, ledgerY);

  ledgerY += 5;

  if (input.activities.length === 0) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(148, 163, 184);
    doc.text(input.emptyLedgerMessage, 14, ledgerY + 4);
  } else {
    const itemW = 130;
    input.activities.forEach((act, idx) => {
      if (ledgerY > 195) {
        doc.addPage();
        ledgerY = 20;
      }
      const colIdx = idx % 2;
      const itemX = 14 + colIdx * (itemW + 9);
      const itemY = ledgerY;

      const dur = Math.max(0, act.endMinute - act.startMinute);
      const startStr = `${String(Math.floor(act.startMinute / 60)).padStart(2, '0')}:${String(act.startMinute % 60).padStart(2, '0')}`;
      const endStr = `${String(Math.floor(act.endMinute / 60)).padStart(2, '0')}:${String(act.endMinute % 60).padStart(2, '0')}`;

      doc.setFillColor(250, 250, 250);
      doc.setDrawColor(228, 228, 231);
      doc.roundedRect(itemX, itemY, itemW, 8.5, 1.5, 1.5, 'FD');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      const normCat = (act.category as string) === 'health' ? 'fitness' : act.category;
      const catCol =
        normCat === 'prod'
          ? [21, 128, 61]
          : normCat === 'fitness'
          ? [126, 34, 206]
          : normCat === 'sleep'
          ? [3, 105, 161]
          : [190, 18, 60];
      doc.setTextColor(catCol[0], catCol[1], catCol[2]);
      const badgeText = `[${CATEGORIES[normCat as keyof typeof CATEGORIES]?.badge || 'LOG'}]`;
      const badgeEndX = itemX + 3 + doc.getTextWidth(badgeText);
      doc.text(badgeText, itemX + 3, itemY + 5.5);

      doc.setFont('helvetica', 'normal');
      doc.setTextColor(39, 39, 42);
      const fullTitle = act.dateLabel ? `${act.dateLabel} · ${act.title}` : act.title;
      const titleTrimmed = fullTitle.length > 32 ? `${fullTitle.slice(0, 32)}...` : fullTitle;
      doc.text(titleTrimmed, Math.max(itemX + 29, badgeEndX + 2.5), itemY + 5.5);

      doc.setFont('helvetica', 'bold');
      doc.setTextColor(113, 113, 122);
      doc.text(`${startStr} - ${endStr} (${dur}m)`, itemX + itemW - 3, itemY + 5.5, { align: 'right' });

      if (colIdx === 1 || idx === input.activities.length - 1) {
        ledgerY += 10.5;
      }
    });
  }

  return doc;
}

/**
 * Generates Attachment 2: 24h Time Diary Monthly Report PDF in memory as base64.
 * Uses the exact same loadDayActivities storage and buildTimeDiaryPdfDocument engine.
 */
export async function generateTimeDiaryMonthlyPdfBase64(params: {
  year: number;
  monthIndex: number;
  userName: string;
  targets?: DailyTargets;
}): Promise<GeneratedPdfAttachment> {
  const { year, monthIndex, userName } = params;
  const daysInMonth = getDaysInMonth(year, monthIndex);
  const monthName = MONTH_NAMES[monthIndex];

  const days: TimeDiaryDaySummary[] = [];
  const allMonthActivities: TimeDiaryPdfActivity[] = [];
  let totalProd = 0;
  let totalFitness = 0;
  let totalSleep = 0;
  let totalWaste = 0;

  for (let d = 1; d <= daysInMonth; d++) {
    const dateStr = `${year}-${String(monthIndex + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    const dayActs = loadDayActivities(dateStr);

    let prodMinutes = 0;
    let fitnessMinutes = 0;
    let sleepMinutes = 0;
    let wasteMinutes = 0;

    dayActs.forEach((act) => {
      const dur = Math.max(0, act.endMinute - act.startMinute);
      const cat = (act.category as string) === 'health' ? 'fitness' : act.category;
      if (cat === 'prod') prodMinutes += dur;
      else if (cat === 'fitness') fitnessMinutes += dur;
      else if (cat === 'sleep') sleepMinutes += dur;
      else if (cat === 'waste') wasteMinutes += dur;

      allMonthActivities.push({
        ...act,
        dateLabel: formatMultiDayAxisLabel(dateStr),
      });
    });

    totalProd += prodMinutes;
    totalFitness += fitnessMinutes;
    totalSleep += sleepMinutes;
    totalWaste += wasteMinutes;

    days.push({
      dateStr,
      dayNum: String(d),
      dayLabel: formatMultiDayAxisLabel(dateStr),
      prodMinutes,
      fitnessMinutes,
      sleepMinutes,
      wasteMinutes,
    });
  }

  const doc = await buildTimeDiaryPdfDocument({
    userName,
    periodLabel: `Period: ${monthName} ${year} (${daysInMonth} Days)`,
    ledgerTitle: `Monthly Activity Ledger (${monthName} ${year} · ${allMonthActivities.length} Entries)`,
    emptyLedgerMessage: `No 24h Time Diary activities logged for ${monthName} ${year}.`,
    days,
    totalProd,
    totalFitness,
    totalSleep,
    totalWaste,
    activities: allMonthActivities,
    dayCount: daysInMonth,
    targets: params.targets ?? resolveActiveDailyTargets(),
  });

  const dataUri = doc.output('datauristring');
  return {
    filename: `TIME_24h_Diary_${monthName}_${year}.pdf`,
    contentBase64: dataUriToBase64(dataUri),
  };
}

/**
 * Generates Attachment 1: Habit Tracker Circular Chart & Monthly Habit Report PDF in memory.
 * Renders the exact PrintableReport React component offscreen and captures it via html2canvas -> jsPDF
 * so all circular dial SVGs, tabular status cells, and percentages match the UI 100%.
 */
export async function generateHabitReportPdfBase64(params: {
  year: number;
  monthIndex: number;
  username: string;
}): Promise<GeneratedPdfAttachment> {
  const { year, monthIndex, username } = params;
  const monthKey = formatMonthKey(year, monthIndex);
  const monthName = MONTH_NAMES[monthIndex];
  const daysInMonth = getDaysInMonth(year, monthIndex);
  const monthData = loadMonthData(monthKey, false);

  const exportConfig: ExportReportConfig = {
    scope: 'month',
    presentation: 'mixed', // Includes both Circular Dials AND Tabular Completion Matrix
    selectionType: 'specific',
    selectedMonth: monthIndex,
    selectedYear: year,
    multipleMonths: [monthIndex],
    monthRangeStart: 0,
    monthRangeEnd: monthIndex,
  };

  // Mount PrintableReport offscreen in pure white light-paper mode
  const container = document.createElement('div');
  container.style.position = 'fixed';
  container.style.left = '-10000px';
  container.style.top = '0';
  container.style.width = '920px';
  container.style.background = '#ffffff';
  container.style.color = '#000000';
  container.style.zIndex = '-1';
  container.style.pointerEvents = 'none';
  document.body.appendChild(container);

  const root = createRoot(container);

  try {
    root.render(
      React.createElement(PrintableReport, {
        config: exportConfig,
        currentMonthName: monthName,
        currentYear: year,
        currentMonthIndex: monthIndex,
        monthKey,
        habits: monthData.habits,
        logs: monthData.logs,
        deadlines: monthData.deadlines,
        weeklyTasks: monthData.weeklyTasks,
        daysInMonth,
        username,
        forceVisible: true,
      })
    );

    // Wait for React commit and SVG layout settle
    await new Promise<void>((resolve) => {
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          setTimeout(resolve, 120);
        });
      });
    });

    const targetEl = (container.firstElementChild as HTMLElement) || container;
    const [{ default: html2canvas }, { default: jsPDF }] = await Promise.all([
      import('html2canvas'),
      import('jspdf'),
    ]);

    const canvasPromise = html2canvas(targetEl, {
      scale: 2,
      backgroundColor: '#ffffff',
      useCORS: false,
      logging: false,
      windowWidth: 920,
      onclone: (clonedDoc) => {
        // Prevent html2canvas from stalling on external Google Fonts stylesheets
        clonedDoc.querySelectorAll('link[href*="fonts.googleapis.com"]').forEach((el) => el.remove());
      },
    });

    const canvas = await Promise.race([
      canvasPromise,
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error('PDF canvas capture timed out after 12s.')), 12000)
      ),
    ]);

    const doc = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: 'a4',
    });

    const pageW = 210;
    const pageH = 297;
    const margin = 10;
    const printableW = pageW - margin * 2; // 190mm
    const printableH = pageH - margin * 2; // 277mm

    const imgW = canvas.width;
    const imgH = canvas.height;
    const mmPerPx = printableW / imgW;
    const totalPdfHeightMm = imgH * mmPerPx;

    if (totalPdfHeightMm <= printableH) {
      const imgData = canvas.toDataURL('image/png');
      doc.addImage(imgData, 'PNG', margin, margin, printableW, totalPdfHeightMm);
    } else {
      // Slice canvas cleanly across A4 portrait pages
      const pageSliceHeightPx = Math.floor(printableH / mmPerPx);
      let offsetY = 0;
      let pageIndex = 0;

      while (offsetY < imgH) {
        const sliceH = Math.min(pageSliceHeightPx, imgH - offsetY);
        const pageCanvas = document.createElement('canvas');
        pageCanvas.width = imgW;
        pageCanvas.height = sliceH;
        const ctx = pageCanvas.getContext('2d');
        if (ctx) {
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, imgW, sliceH);
          ctx.drawImage(canvas, 0, offsetY, imgW, sliceH, 0, 0, imgW, sliceH);
        }
        const sliceData = pageCanvas.toDataURL('image/png');
        const sliceHeightMm = sliceH * mmPerPx;
        if (pageIndex > 0) doc.addPage();
        doc.addImage(sliceData, 'PNG', margin, margin, printableW, sliceHeightMm);

        offsetY += sliceH;
        pageIndex++;
      }
    }

    const dataUri = doc.output('datauristring');
    return {
      filename: `TIME_Habit_Report_${monthName}_${year}.pdf`,
      contentBase64: dataUriToBase64(dataUri),
    };
  } finally {
    root.unmount();
    if (container.parentNode) {
      container.parentNode.removeChild(container);
    }
  }
}
