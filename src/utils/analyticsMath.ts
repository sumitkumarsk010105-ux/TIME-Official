import type { CategoryId } from '../types';
import type { Activity } from '../types/timelog';

export interface TodayBreakdown {
  totals: Record<CategoryId, number>;
  totalLogged: number;
  unlogged: number;
  awakeMinutes: number;
  productivityScore: number;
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
  baselineY = 85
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

  const segments: string[] = [`M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`];
  for (let i = 0; i < n - 1; i++) {
    const p0 = pts[i];
    const p1 = pts[i + 1];
    const dx3 = (p1.x - p0.x) / 3;
    const cx1 = p0.x + dx3;
    const cy1 = p0.y + m[i] * dx3;
    const cx2 = p1.x - dx3;
    const cy2 = p1.y - m[i + 1] * dx3;
    segments.push(
      `C ${cx1.toFixed(1)} ${cy1.toFixed(1)}, ${cx2.toFixed(1)} ${cy2.toFixed(1)}, ${p1.x.toFixed(1)} ${p1.y.toFixed(1)}`
    );
  }

  const linePath = segments.join(' ');
  const areaPath = `M ${xStart},${baselineY} L ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)} ${segments.slice(1).join(' ')} L ${xEnd},${baselineY} Z`;
  return { linePath, areaPath };
}
