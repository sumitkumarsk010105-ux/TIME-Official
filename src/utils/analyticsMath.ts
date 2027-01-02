import type { CategoryId } from '../types';
import type { Activity } from '../types/timelog';

const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const;

export interface TodayBreakdown {
  totals: Record<CategoryId, number>;
  totalLogged: number;
  unlogged: number;
  awakeMinutes: number;
  productivityScore: number;
}

/**
 * Format 0..23 hour index for X-axis labels cleanly in 12-hour AM/PM ("12 AM".."11 PM", default) or 24-hour ("00:00".."23:00") mode.
 */
export function formatHourlyAxisLabel(hour: number, timeFormat: '24h' | '12h' = '12h'): string {
  const safeHour = ((Math.floor(hour) % 24) + 24) % 24;
  if (timeFormat === '24h') {
    return `${String(safeHour).padStart(2, '0')}:00`;
  }
  if (safeHour === 0) return '12 AM';
  if (safeHour < 12) return `${safeHour} AM`;
  if (safeHour === 12) return '12 PM';
  return `${safeHour - 12} PM`;
}

/**
 * Format 0..23 hour index for interactive tooltips.
 */
export function formatHourlyTooltipLabel(hour: number, timeFormat: '24h' | '12h' = '12h'): string {
  const safeHour = ((Math.floor(hour) % 24) + 24) % 24;
  if (timeFormat === '24h') {
    return `${String(safeHour).padStart(2, '0')}:00`;
  }
  const h12 = safeHour % 12 === 0 ? 12 : safeHour % 12;
  const period = safeHour < 12 ? 'AM' : 'PM';
  return `${h12}:00 ${period}`;
}

/**
 * Deterministic "D MMM" (e.g. "15 Nov", "1 Dec") or cross-year "D MMM YYYY" formatting for analytics graphs.
 */
export function formatMultiDayAxisLabel(dateStr: string, includeYear = false): string {
  const parts = dateStr.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return dateStr;
  const [year, month, day] = parts;
  const shortMonth = MONTH_SHORT[Math.max(0, Math.min(11, month - 1))];
  return includeYear ? `${day} ${shortMonth} ${year}` : `${day} ${shortMonth}`;
}

export interface AxisLabelLayout {
  angleDeg: number;
  textAnchor: 'middle' | 'end';
  minPointSpacing: number;
  bottomPadding: number;
  leftOverflowReach: number;
}

/**
 * Computes readable X-axis rotation (-32deg..-44deg only when horizontal spacing gets tight),
 * minimum horizontal point spacing, left overhang reach, and generous bottom padding so rotated labels never clip.
 */
export function computeAxisLabelLayout(
  availablePlotWidth: number,
  pointCount: number,
  maxLabelChars: number,
  fontPx = 12.5
): AxisLabelLayout {
  const charW = fontPx * 0.62;
  const estLabelWidth = Math.max(30, maxLabelChars * charW + 4);
  const neededHorizontalSlot = estLabelWidth + 14;
  const minRotatedSpacing = Math.max(40, Math.round(fontPx * 3.35 + Math.max(0, maxLabelChars - 6) * 2.1));
  const intervals = Math.max(1, pointCount - 1);
  const effectivePlotWidth = Math.max(availablePlotWidth, intervals * minRotatedSpacing);
  const actualSlot = effectivePlotWidth / intervals;

  if (actualSlot >= neededHorizontalSlot || pointCount <= 2) {
    return {
      angleDeg: 0,
      textAnchor: 'middle',
      minPointSpacing: neededHorizontalSlot,
      bottomPadding: 44,
      leftOverflowReach: Math.ceil(estLabelWidth / 2),
    };
  }

  const tightness = Math.min(1, Math.max(0, 1 - actualSlot / neededHorizontalSlot));
  const angleDeg = -Math.round(32 + tightness * 12);
  const rad = (Math.abs(angleDeg) * Math.PI) / 180;
  const bottomPadding = Math.ceil(estLabelWidth * Math.sin(rad)) + 34;

  return {
    angleDeg,
    textAnchor: 'end',
    minPointSpacing: minRotatedSpacing,
    bottomPadding,
    leftOverflowReach: Math.ceil(estLabelWidth * Math.cos(rad)),
  };
}

/**
 * Merge overlapping minute intervals clamped to [0, 1440] and return total unique elapsed minutes.
 */
export function computeUniqueActivityMinutes(
  activities: ReadonlyArray<{ startMinute: number; endMinute: number }>
): number {
  const intervals = activities
    .map((a) => ({
      start: Math.max(0, a.startMinute || 0),
      end: Math.min(1440, a.endMinute || 0),
    }))
    .filter((a) => a.end > a.start)
    .sort((a, b) => a.start - b.start);

  let total = 0;
  let lastEnd = 0;
  for (const { start, end } of intervals) {
    total += Math.max(0, end - Math.max(start, lastEnd));
    lastEnd = Math.max(lastEnd, end);
  }
  return total;
}

/**
 * Compute unique non-overlapping minutes per category and overall unique logged minutes.
 * Prevents overlapping activities (e.g. Coding 10-11 + DSA 10:30-11:30 = 90m, not 120m)
 * from inflating Analytics, Reports, Targets, Focus summaries, or Heatmaps.
 */
export function computeNonOverlappingCategoryMinutes(
  activities: ReadonlyArray<Pick<Activity, 'category' | 'startMinute' | 'endMinute'>>
): { totals: Record<CategoryId, number>; totalLogged: number } {
  const byCategory: Record<CategoryId, Array<{ startMinute: number; endMinute: number }>> = {
    prod: [],
    fitness: [],
    sleep: [],
    waste: [],
  };

  for (const act of activities) {
    const cat = ((act.category as string) === 'health' ? 'fitness' : act.category) as CategoryId;
    if (cat in byCategory) {
      byCategory[cat].push(act);
    }
  }

  const totals: Record<CategoryId, number> = {
    prod: computeUniqueActivityMinutes(byCategory.prod),
    fitness: computeUniqueActivityMinutes(byCategory.fitness),
    sleep: computeUniqueActivityMinutes(byCategory.sleep),
    waste: computeUniqueActivityMinutes(byCategory.waste),
  };

  return {
    totals,
    totalLogged: computeUniqueActivityMinutes(activities),
  };
}

/**
 * Compute daily category totals, unlogged remainder, awake minutes, and efficiency score (0..100).
 */
export function computeTodayBreakdown(activities: ReadonlyArray<Activity>): TodayBreakdown {
  const { totals, totalLogged } = computeNonOverlappingCategoryMinutes(activities);
  const prodAndFitness = activities.filter((act) => {
    const cat = (act.category as string) === 'health' ? 'fitness' : act.category;
    return cat === 'prod' || cat === 'fitness';
  });
  const uniqueProductiveAndFitness = computeUniqueActivityMinutes(prodAndFitness);

  const unlogged = Math.max(0, 1440 - totalLogged);
  const awakeMinutes = Math.max(60, 1440 - totals.sleep);
  const productivityScore = Math.min(
    100,
    Math.round((uniqueProductiveAndFitness / awakeMinutes) * 100)
  );

  return {
    totals,
    totalLogged,
    unlogged,
    awakeMinutes,
    productivityScore,
  };
}

/**
 * Compute inclusive day count (capped at 60) and sorted end date using local midday anchors
 * so UTC offsets or DST shifts never produce off-by-one counts.
 */
export function computeCustomRangeWindow(
  startStr: string,
  endStr: string
): { startDate: string; endDate: string; dayCount: number } {
  const [startDate, endDate] = [startStr, endStr].sort();
  const s = new Date(`${startDate}T12:00:00`);
  const e = new Date(`${endDate}T12:00:00`);
  const diffDays = Math.max(1, Math.round((e.getTime() - s.getTime()) / (1000 * 3600 * 24)) + 1);
  return {
    startDate,
    endDate,
    dayCount: Math.min(60, diffDays),
  };
}

/**
 * Monotone cubic Hermite spline generator for smooth analytics curves without vertical overshoot.
 */
export function buildSmoothCurvePaths(
  pts: ReadonlyArray<{ x: number; y: number }>,
  xStart: number,
  xEnd: number,
  baselineY = 114,
  topY = 24
): { linePath: string; areaPath: string } {
  if (pts.length === 0) return { linePath: '', areaPath: '' };
  if (pts.length === 1) {
    const p = pts[0];
    return {
      linePath: `M ${p.x.toFixed(1)} ${p.y.toFixed(1)}`,
      areaPath: `M ${xStart},${baselineY} L ${p.x.toFixed(1)} ${p.y.toFixed(1)} L ${xEnd},${baselineY} Z`,
    };
  }
  if (pts.length === 2) {
    const [p0, p1] = pts;
    const linePath = `M ${p0.x.toFixed(1)} ${p0.y.toFixed(1)} L ${p1.x.toFixed(1)} ${p1.y.toFixed(1)}`;
    const areaPath = `M ${xStart},${baselineY} L ${p0.x.toFixed(1)} ${p0.y.toFixed(1)} L ${p1.x.toFixed(1)} ${p1.y.toFixed(1)} L ${xEnd},${baselineY} Z`;
    return { linePath, areaPath };
  }

  const n = pts.length;
  const delta: number[] = new Array(n - 1);
  for (let i = 0; i < n - 1; i++) {
    const dx = pts[i + 1].x - pts[i].x || 1;
    delta[i] = (pts[i + 1].y - pts[i].y) / dx;
  }

  const m: number[] = new Array(n);
  m[0] = delta[0];
  m[n - 1] = delta[n - 2];
  for (let i = 1; i < n - 1; i++) {
    m[i] = delta[i - 1] * delta[i] <= 0 ? 0 : (delta[i - 1] + delta[i]) / 2;
  }

  for (let i = 0; i < n - 1; i++) {
    if (delta[i] === 0) {
      m[i] = 0;
      m[i + 1] = 0;
    } else {
      const a = m[i] / delta[i];
      const b = m[i + 1] / delta[i];
      const mag = Math.hypot(a, b);
      if (mag > 3) {
        const t = 3 / mag;
        m[i] = t * a * delta[i];
        m[i + 1] = t * b * delta[i];
      }
    }
  }

  const clampY = (y: number, low: number, high: number) =>
    Math.min(baselineY, Math.max(topY, Math.min(high, Math.max(low, y))));

  const segments: string[] = [`M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`];
  for (let i = 0; i < n - 1; i++) {
    const p0 = pts[i];
    const p1 = pts[i + 1];
    const dx3 = (p1.x - p0.x) / 3;
    const low = Math.min(p0.y, p1.y);
    const high = Math.max(p0.y, p1.y);
    const cx1 = p0.x + dx3;
    const cy1 = clampY(p0.y + m[i] * dx3, low, high);
    const cx2 = p1.x - dx3;
    const cy2 = clampY(p1.y - m[i + 1] * dx3, low, high);
    segments.push(
      `C ${cx1.toFixed(1)} ${cy1.toFixed(1)}, ${cx2.toFixed(1)} ${cy2.toFixed(1)}, ${p1.x.toFixed(1)} ${p1.y.toFixed(1)}`
    );
  }

  const linePath = segments.join(' ');
  const areaPath = `M ${xStart},${baselineY} L ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)} ${segments.slice(1).join(' ')} L ${xEnd},${baselineY} Z`;
  return { linePath, areaPath };
}
