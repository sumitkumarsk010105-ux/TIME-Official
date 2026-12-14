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
 * Format 0..23 hour index for X-axis labels cleanly in 24-hour ("00:00".."23:00") or 12-hour ("12 AM".."11 PM") mode.
 */
export function formatHourlyAxisLabel(hour: number, timeFormat: '24h' | '12h' = '24h'): string {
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
export function formatHourlyTooltipLabel(hour: number, timeFormat: '24h' | '12h' = '24h'): string {
  const safeHour = ((Math.floor(hour) % 24) + 24) % 24;
  if (timeFormat === '24h') {
    return `${String(safeHour).padStart(2, '0')}:00`;
  }
  const h12 = safeHour % 12 === 0 ? 12 : safeHour % 12;
  const period = safeHour < 12 ? 'AM' : 'PM';
  return `${h12}:00 ${period}`;
}

/**
 * Deterministic DD MMM (or DD MMM YYYY across multi-year windows) date formatting for analytics graphs.
 */
export function formatMultiDayAxisLabel(dateStr: string, includeYear = false): string {
  const parts = dateStr.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return dateStr;
  const [year, month, day] = parts;
  const shortMonth = MONTH_SHORT[Math.max(0, Math.min(11, month - 1))];
  const dd = String(day).padStart(2, '0');
  return includeYear ? `${dd} ${shortMonth} ${year}` : `${dd} ${shortMonth}`;
}

/**
 * Compute daily category totals, unlogged remainder, awake minutes, and efficiency score (0..100).
 */
export function computeTodayBreakdown(activities: ReadonlyArray<Activity>): TodayBreakdown {
  const totals: Record<CategoryId, number> = {
    prod: 0,
    fitness: 0,
    sleep: 0,
    waste: 0,
  };

  let totalLogged = 0;
  for (const act of activities) {
    const dur = Math.max(0, act.endMinute - act.startMinute);
    const cat = (act.category as string) === 'health' ? 'fitness' : act.category;
    totals[cat] = (totals[cat] || 0) + dur;
    totalLogged += dur;
  }

  const unlogged = Math.max(0, 1440 - totalLogged);
  const awakeMinutes = Math.max(60, 1440 - totals.sleep);
  const productivityScore = Math.min(
    100,
    Math.round(((totals.prod + totals.fitness) / awakeMinutes) * 100)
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
  baselineY = 106,
  topY = 22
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
